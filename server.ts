import "dotenv/config";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";
import { createRemoteJWKSet, jwtVerify } from "jose";
import {
  NAMED_FIRESTORE_DATABASE_ID,
  classifyAdminFirestoreError,
  getAdminFirestoreSingleton,
  getWorkspaceFirestoreScope,
} from "./src/server/firebaseAdmin";
import {
  approveAndSendFollowUpJob,
  cancelFollowUpJobByOwner,
  createManualAppointmentForLead,
  getAutopilotSystemStatus,
  handleResendWebhook,
  handleTwilioInboundWebhook,
  handleTwilioStatusWebhook,
  processLeadAutomatically,
  runGlobalAutopilotSweep,
  runWorkspaceAutopilotTick,
  saveWorkspaceAutopilotConfig,
  sendDirectProviderMessage,
  startAutopilotScheduler,
  stopAutopilotScheduler,
  updateWorkspaceAppointmentStatus,
} from "./src/server/autopilotEngine";
import type { WorkspaceAuthContext } from "./src/server/autopilotStore";
import {
  verifyCronSecretHeader,
  verifyResendWebhookSignature,
  verifyTwilioSignature,
} from "./src/server/webhookSecurity";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const IS_COMPILED_SERVER = path.extname(__filename) === ".js";

if (!process.env.NODE_ENV && IS_COMPILED_SERVER) {
  process.env.NODE_ENV = "production";
}

const firebaseConfig = JSON.parse(
  fs.readFileSync(
    path.resolve(__dirname, "firebase-applet-config.json"),
    "utf-8"
  )
) as { projectId: string };

const MODEL_NAME = "gemini-3.1-flash-lite";
const AI_REQUEST_TIMEOUT_MS = 20000;
const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
const STUDIO_DAILY_AI_LIMIT = 10;

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
  )
);

interface VerifiedAuthUser {
  uid: string;
  emailVerified: true;
}

interface RawBodyRequest extends Request {
  rawBody?: string;
}

const DEFAULT_WORKSPACE_COUNTRY = "United States";

function getVerifiedAuthUser(res: Response): VerifiedAuthUser {
  const authUser = res.locals.authUser as VerifiedAuthUser | undefined;

  if (
    !authUser ||
    typeof authUser.uid !== "string" ||
    !authUser.uid.trim()
  ) {
    throw new Error("UNVERIFIED_UID: Missing verified request user context.");
  }

  return authUser;
}

function getWorkspaceAuthContext(res: Response): WorkspaceAuthContext {
  const authUser = getVerifiedAuthUser(res);

  const idToken =
    typeof res.locals.idToken === "string" && res.locals.idToken.trim()
      ? res.locals.idToken.trim()
      : undefined;

  return { uid: authUser.uid, idToken };
}

/**
 * Reserves one AI request for the authenticated Firebase UID.
 *
 * Each UTC date has its own quota document:
 * workspaces/{uid}/studioAiQuotas/{YYYY-MM-DD}
 *
 * Firestore transaction ensures simultaneous requests cannot exceed the limit.
 * A reserved request is not refunded if Gemini later fails.
 */
async function reserveDailyAiQuota(
  uid: string
): Promise<{ allowed: boolean; used: number; remaining: number; date: string }> {
  const db = getAdminFirestoreSingleton();
  const date = new Date().toISOString().slice(0, 10);

  const quotaRef = db
    .collection("workspaces")
    .doc(uid)
    .collection("studioAiQuotas")
    .doc(date);

  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(quotaRef);

    const currentData = snapshot.exists
      ? (snapshot.data() as { requestCount?: unknown } | undefined)
      : undefined;

    const currentCount =
      typeof currentData?.requestCount === "number" &&
      Number.isFinite(currentData.requestCount) &&
      currentData.requestCount >= 0
        ? Math.floor(currentData.requestCount)
        : 0;

    if (currentCount >= STUDIO_DAILY_AI_LIMIT) {
      return {
        allowed: false,
        used: currentCount,
        remaining: 0,
        date,
      };
    }

    const nextCount = currentCount + 1;

    transaction.set(
      quotaRef,
      {
        uid,
        date,
        requestCount: nextCount,
        dailyLimit: STUDIO_DAILY_AI_LIMIT,
        updatedAt: new Date().toISOString(),
        ...(snapshot.exists
          ? {}
          : { createdAt: new Date().toISOString() }),
      },
      { merge: true }
    );

    return {
      allowed: true,
      used: nextCount,
      remaining: Math.max(0, STUDIO_DAILY_AI_LIMIT - nextCount),
      date,
    };
  });
}

async function requireDailyAiQuota(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authUser = getVerifiedAuthUser(res);
    const quota = await reserveDailyAiQuota(authUser.uid);

    res.locals.aiQuota = quota;

    if (!quota.allowed) {
      res.status(429).json({
        error: "Daily AI request limit reached. Try again after 00:00 UTC.",
        code: "DAILY_AI_LIMIT_REACHED",
        limit: STUDIO_DAILY_AI_LIMIT,
        used: quota.used,
        remaining: 0,
        resetsAt: `${quota.date}T00:00:00.000Z`,
      });
      return;
    }

    res.setHeader("X-AI-Daily-Limit", String(STUDIO_DAILY_AI_LIMIT));
    res.setHeader("X-AI-Daily-Used", String(quota.used));
    res.setHeader("X-AI-Daily-Remaining", String(quota.remaining));

    next();
  } catch (err) {
    const classified = classifyAdminFirestoreError(err);

    console.error(
      "[RevenuePilot AI Daily Quota Error]:",
      classified.code,
      err instanceof Error ? err.message : String(err)
    );

    res.status(503).json({
      error:
        "AI usage limit could not be verified right now. Please try again shortly.",
      code: "AI_QUOTA_CHECK_FAILED",
    });
  }
}

function buildWebhookCandidateUrls(req: Request): string[] {
  const candidates: string[] = [];

  const configuredBase = (process.env.PUBLIC_WEBHOOK_BASE_URL || "")
    .trim()
    .replace(/\/+$/, "");

  if (
    configuredBase &&
    !configuredBase.startsWith("MY_") &&
    !configuredBase.startsWith("YOUR_")
  ) {
    candidates.push(`${configuredBase}${req.originalUrl}`);
  }

  const forwardedHost = String(
    req.headers["x-forwarded-host"] || req.headers.host || ""
  )
    .split(",")[0]
    .trim();

  const forwardedProto = String(
    req.headers["x-forwarded-proto"] || req.protocol || "https"
  )
    .split(",")[0]
    .trim();

  if (forwardedHost) {
    candidates.push(`https://${forwardedHost}${req.originalUrl}`);
    candidates.push(`${forwardedProto}://${forwardedHost}${req.originalUrl}`);
  }

  return Array.from(new Set(candidates));
}

function hasForbiddenClientUidOverride(req: Request): boolean {
  if (
    req.query.uid !== undefined ||
    req.query.workspaceId !== undefined ||
    req.headers["x-workspace-id"] !== undefined ||
    req.headers["x-user-id"] !== undefined
  ) {
    return true;
  }

  if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) {
    const bodyObj = req.body as Record<string, unknown>;

    if (
      bodyObj.uid !== undefined ||
      bodyObj.workspaceId !== undefined ||
      bodyObj.ownerId !== undefined
    ) {
      return true;
    }
  }

  return false;
}

function formatAutopilotApiError(err: unknown): {
  status: number;
  code: string;
  message: string;
} {
  const raw = err instanceof Error ? err.message : String(err);

  console.error("[RevenuePilot Autopilot API Error]:", raw);

  if (
    raw.includes("LEAD_NOT_FOUND") ||
    raw.includes("JOB_NOT_FOUND") ||
    raw.includes("APPOINTMENT_NOT_FOUND")
  ) {
    return {
      status: 404,
      code: "NOT_FOUND",
      message: raw.replace(/^[A-Z_]+:\s*/, ""),
    };
  }

  if (raw.includes("LEAD_OPTED_OUT")) {
    return {
      status: 409,
      code: "LEAD_OPTED_OUT",
      message:
        "Cannot message this customer because they are marked Do Not Contact.",
    };
  }

  if (raw.includes("CONSENT_REQUIRED")) {
    return {
      status: 409,
      code: "CONSENT_REQUIRED",
      message:
        "Workspace settings require explicit SMS/WhatsApp consent checked on this lead before sending.",
    };
  }

  if (
    raw.includes("JOB_ALREADY_FINALIZED") ||
    raw.includes("JOB_CLAIM_CONFLICT")
  ) {
    return {
      status: 409,
      code: "JOB_STATE_CONFLICT",
      message: raw.replace(/^[A-Z_]+:\s*/, ""),
    };
  }

  if (raw.includes("EMPTY_MESSAGE_BODY") || raw.includes("INVALID_")) {
    return {
      status: 400,
      code: "INVALID_REQUEST",
      message: raw.replace(/^[A-Z_]+:\s*/, ""),
    };
  }

  if (raw.includes("UNVERIFIED_UID") || raw.includes("PERMISSION_DENIED")) {
    return {
      status: 401,
      code: "UNAUTHORIZED",
      message: "Verified workspace authentication is required.",
    };
  }

  return {
    status: 500,
    code: "AUTOPILOT_SERVER_ERROR",
    message:
      "Autopilot encountered a server error while processing your request. Please try again.",
  };
}

async function resolveWorkspaceCountry(
  res: Response,
  clientCountry: unknown
): Promise<string> {
  try {
    const authUser = getVerifiedAuthUser(res);

    const profile = await getWorkspaceFirestoreScope(
      authUser.uid
    ).getWorkspaceProfile();

    const verifiedCountry =
      typeof profile?.country === "string" ? profile.country.trim() : "";

    if (verifiedCountry) {
      return verifiedCountry.slice(0, 80);
    }
  } catch {
    // Fall back safely when workspace profile is not yet created or Admin credentials are absent in local tests.
  }

  const fallbackClientCountry =
    typeof clientCountry === "string" ? clientCountry.trim() : "";

  if (fallbackClientCountry) {
    return fallbackClientCountry.slice(0, 80);
  }

  return DEFAULT_WORKSPACE_COUNTRY;
}

async function requireFirebaseAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || "";

  if (!authHeader.startsWith("Bearer ")) {
    res.status(401).json({
      error: "Authentication required. Please sign in to use RevenuePilot AI.",
    });
    return;
  }

  const idToken = authHeader.slice("Bearer ".length).trim();

  if (!idToken) {
    res.status(401).json({
      error: "Authentication required. Please sign in to use RevenuePilot AI.",
    });
    return;
  }

  try {
    const { payload } = await jwtVerify(idToken, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      audience: FIREBASE_PROJECT_ID,
      algorithms: ["RS256"],
    });

    if (typeof payload.sub !== "string" || !payload.sub.trim()) {
      res.status(401).json({
        error: "Invalid authentication token subject. Please sign in again.",
      });
      return;
    }

    if (payload.email_verified !== true) {
      res.status(401).json({
        error:
          "Please verify your email address before using RevenuePilot AI.",
      });
      return;
    }

    res.locals.authUser = {
      uid: payload.sub.trim(),
      emailVerified: true,
    } satisfies VerifiedAuthUser;

    res.locals.idToken = idToken;

    next();
  } catch {
    res.status(401).json({
      error: "Invalid or expired session token. Please sign in again.",
    });
  }
}

function getAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "API_KEY_MISSING: GEMINI_API_KEY is not configured. Add it in the Settings > Secrets panel."
    );
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function parseJsonResponse<T>(rawText: string | undefined): T {
  const trimmed = (rawText || "").trim();

  if (!trimmed) {
    throw new Error("EMPTY_AI_RESPONSE: AI returned an empty response.");
  }

  const cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");

    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
    }

    throw new Error("INVALID_AI_JSON: AI returned malformed JSON.");
  }
}

async function callWithRetry<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  retries = 1
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const signal = AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS);
      return await fn(signal);
    } catch (err: unknown) {
      lastError = err;

      const errName = err instanceof Error ? err.name : "";
      const msg = err instanceof Error ? err.message : String(err);

      const isTransient =
        errName === "TimeoutError" ||
        errName === "AbortError" ||
        msg.includes("500") ||
        msg.includes("503") ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("INTERNAL") ||
        msg.includes("AbortError") ||
        msg.includes("TimeoutError") ||
        msg.includes("aborted") ||
        msg.includes("DEADLINE_EXCEEDED") ||
        msg.includes("fetch failed") ||
        msg.includes("ECONNRESET") ||
        msg.includes("EMPTY_AI_RESPONSE") ||
        msg.includes("INVALID_AI_JSON") ||
        msg.includes("INVALID_AI_SHAPE");

      if (!isTransient || attempt === retries) {
        break;
      }

      await new Promise((resolve) =>
        setTimeout(resolve, 400 * (attempt + 1))
      );
    }
  }

  throw lastError;
}

// Note: Avoid HTTP 403, 502, 503, and 504 because the container Nginx proxy
// has `proxy_intercept_errors on` for those codes and replaces JSON bodies with HTML.
function formatApiError(err: unknown): { status: number; message: string } {
  const errName = err instanceof Error ? err.name : "";
  const raw = err instanceof Error ? err.message : String(err);

  console.error("[RevenuePilot AI API Error]:", errName, raw);

  if (
    raw.includes("API_KEY_MISSING") ||
    raw.includes("API_KEY_INVALID") ||
    raw.includes("PERMISSION_DENIED") ||
    raw.includes("403")
  ) {
    return {
      status: 401,
      message:
        "Please check your GEMINI_API_KEY (or select one if not set) in the Settings > Secrets panel.",
    };
  }

  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message:
        "API quota reached. Upgrading to a paid tier increases quota—you can select a billing-enabled key in Settings > Secrets.",
    };
  }

  if (raw.includes("INVALID_ARGUMENT") || raw.includes("400")) {
    return {
      status: 400,
      message:
        "Invalid request parameters sent to the AI service. Please verify the pipeline details and try again.",
    };
  }

  if (raw.includes("NOT_FOUND") || raw.includes("404")) {
    return {
      status: 500,
      message:
        "The configured AI model is temporarily unavailable. Please try again shortly.",
    };
  }

  if (raw.includes("LANGUAGE_VERIFICATION_FAILED")) {
    return {
      status: 500,
      message:
        "Generated draft did not match the selected language or customer details. Please click Generate AI Message again.",
    };
  }

  if (
    errName === "TimeoutError" ||
    errName === "AbortError" ||
    raw.includes("AbortError") ||
    raw.includes("TimeoutError") ||
    raw.includes("aborted") ||
    raw.includes("DEADLINE_EXCEEDED")
  ) {
    return {
      status: 408,
      message:
        "The AI service took too long to respond. Please click Generate Live AI Briefing again.",
    };
  }

  if (
    raw.includes("EMPTY_AI_RESPONSE") ||
    raw.includes("INVALID_AI_JSON") ||
    raw.includes("INVALID_AI_SHAPE")
  ) {
    return {
      status: 500,
      message:
        "The AI service returned an incomplete response. Please click Generate Live AI Briefing again.",
    };
  }

  return {
    status: 500,
    message:
      "Unable to complete AI generation right now. Please try again in a moment.",
  };
}

interface DailyBriefingPayload {
  headline: string;
  priorityAction: string;
  insights: Array<{
    title: string;
    detail: string;
    impactLabel: string;
  }>;
}

function validateDailyBriefing(
  raw: Partial<DailyBriefingPayload> | null | undefined
): DailyBriefingPayload {
  const headline =
    typeof raw?.headline === "string" ? raw.headline.trim() : "";

  const priorityAction =
    typeof raw?.priorityAction === "string"
      ? raw.priorityAction.trim()
      : "";

  const rawInsights = Array.isArray(raw?.insights) ? raw.insights : [];

  const insights = rawInsights
    .map((item) => ({
      title: typeof item?.title === "string" ? item.title.trim() : "",
      detail: typeof item?.detail === "string" ? item.detail.trim() : "",
      impactLabel:
        typeof item?.impactLabel === "string"
          ? item.impactLabel.trim()
          : "",
    }))
    .filter((item) => item.title && item.detail);

  if (!headline || !priorityAction || insights.length === 0) {
    throw new Error(
      "INVALID_AI_SHAPE: Daily briefing response is missing required headline, priorityAction, or insights."
    );
  }

  return {
    headline,
    priorityAction,
    insights: insights.map((item) => ({
      ...item,
      impactLabel: item.impactLabel || "Pipeline impact",
    })),
  };
}

async function startServer() {
  const app = express();

  app.use(
    express.json({
      limit: "1mb",
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = buf.toString("utf8");
      },
    })
  );

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ status: "ok" });
  });

  // Public read-only Paddle client checkout config.
  app.get("/api/billing/config", (_req: Request, res: Response) => {
    const rawToken = (
      process.env.VITE_PADDLE_CLIENT_TOKEN ||
      process.env.PADDLE_CLIENT_TOKEN ||
      process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN ||
      ""
    ).trim();

    const safeClientToken =
      rawToken &&
      !rawToken.startsWith("pdl_") &&
      !rawToken.startsWith("MY_")
        ? rawToken
        : "";

    const rawSellerId = (
      process.env.VITE_PADDLE_SELLER_ID ||
      process.env.PADDLE_SELLER_ID ||
      process.env.NEXT_PUBLIC_PADDLE_SELLER_ID ||
      ""
    ).trim();

    const numericSeller = Number(rawSellerId);

    const sellerId =
      rawSellerId && Number.isInteger(numericSeller) && numericSeller > 0
        ? numericSeller
        : null;

    const rawEnv = (
      process.env.VITE_PADDLE_ENVIRONMENT ||
      process.env.PADDLE_ENVIRONMENT ||
      process.env.NEXT_PUBLIC_PADDLE_ENV ||
      ""
    )
      .trim()
      .toLowerCase();

    const environment =
      rawEnv === "sandbox" || safeClientToken.startsWith("test_")
        ? "sandbox"
        : "production";

    const monthlyPriceId = (
      process.env.VITE_PADDLE_MONTHLY_PRICE_ID ||
      process.env.PADDLE_MONTHLY_PRICE_ID ||
      process.env.PADDLE_PRICE_ID_MONTHLY ||
      process.env.NEXT_PUBLIC_PADDLE_MONTHLY_PRICE_ID ||
      ""
    ).trim();

    const annualPriceId = (
      process.env.VITE_PADDLE_ANNUAL_PRICE_ID ||
      process.env.PADDLE_ANNUAL_PRICE_ID ||
      process.env.VITE_PADDLE_YEARLY_PRICE_ID ||
      process.env.PADDLE_YEARLY_PRICE_ID ||
      process.env.PADDLE_PRICE_ID_ANNUAL ||
      process.env.PADDLE_PRICE_ID_YEARLY ||
      process.env.NEXT_PUBLIC_PADDLE_ANNUAL_PRICE_ID ||
      ""
    ).trim();

    res.json({
      clientToken: safeClientToken,
      ...(sellerId ? { sellerId } : {}),
      environment,
      monthlyPriceId: monthlyPriceId.startsWith("MY_")
        ? ""
        : monthlyPriceId,
      annualPriceId: annualPriceId.startsWith("MY_") ? "" : annualPriceId,
    });
  });

  // Require verified Firebase authentication for workspace routes.
  app.use("/api/workspace", requireFirebaseAuth);

  app.get(
    "/api/workspace/firestore-status",
    async (req: Request, res: Response) => {
      if (
        req.query.uid !== undefined ||
        req.query.workspaceId !== undefined ||
        req.headers["x-workspace-id"] !== undefined ||
        req.headers["x-user-id"] !== undefined
      ) {
        res.status(400).json({
          ok: false,
          code: "CLIENT_UID_NOT_ACCEPTED",
          error:
            "Client-supplied UID or workspaceId parameters are forbidden; workspace scope is derived strictly from your verified authentication token.",
        });
        return;
      }

      try {
        const authUser = getVerifiedAuthUser(res);
        const workspaceScope = getWorkspaceFirestoreScope(authUser.uid);
        const check = await workspaceScope.checkWorkspaceAccess();

        res.json({
          ok: true,
          databaseId: check.databaseId,
          workspaceScoped: check.workspaceScoped,
          workspaceExists: check.workspaceExists,
        });
      } catch (err) {
        const classified = classifyAdminFirestoreError(err);

        console.error(
          "[RevenuePilot AI Admin Firestore Diagnostic]:",
          classified.code
        );

        res.status(classified.status).json({
          ok: false,
          code: classified.code,
          databaseId: NAMED_FIRESTORE_DATABASE_ID,
          workspaceScoped: true,
          error: classified.userMessage,
        });
      }
    }
  );

  // Every AI request reserves one daily quota slot before any Gemini call.
  app.use("/api/ai", requireFirebaseAuth, requireDailyAiQuota);

  // 1. Daily Executive Business Briefing
  app.post(
    "/api/ai/daily-briefing",
    async (req: Request, res: Response) => {
      try {
        const { business, metrics, topOpportunities } = req.body ?? {};
        const ai = getAIClient();

        const resolvedCountry = await resolveWorkspaceCountry(
          res,
          business?.country
        );

        const totalLeadsCount = Number(metrics?.totalLeads ?? 0);
        const isEmptyWorkspace = totalLeadsCount === 0;

        const prompt = `Analyze today's live business pipeline for "${business?.businessName || "My Business"}" (${business?.industry || "Small Service Business"} in ${resolvedCountry}, currency ${business?.currencyCode || "USD"} ${business?.currencySymbol || "$"}).

Current Pipeline Snapshot:
- Total Leads: ${totalLeadsCount}
- Pending Follow-Ups: ${metrics?.pendingFollowUps ?? 0}
- Potential Open & Recoverable Revenue: ${business?.currencySymbol || "$"}${metrics?.potentialRevenue ?? 0}
- Won Customers: ${metrics?.wonCustomers ?? 0}
- Won Revenue: ${business?.currencySymbol || "$"}${metrics?.wonRevenue ?? 0}
- Conversion Rate: ${metrics?.conversionRate ?? 0}%

Top Urgent Customer Opportunities:
${JSON.stringify(topOpportunities ?? [], null, 2)}

${
  isEmptyWorkspace
    ? `IMPORTANT EMPTY WORKSPACE RULE: This workspace currently has 0 customer leads and ${business?.currencySymbol || "$"}0 in pipeline revenue. Do NOT invent or fabricate any customer names, quotes, or revenue figures. Write a welcoming, practical day-one briefing in ${business?.language || "English"} explaining that the pipeline currently has 0 leads and giving 3 concrete steps to set up their profile, log incoming inquiries, and capture fast quote follow-ups.`
    : `Write a concise, practical daily business briefing in ${business?.language || "English"} tailored to a busy small service business owner. Provide a non-empty headline, a concrete next-30-minute priorityAction, and 3 actionable insights citing real customer names and exact currency figures from the snapshot. Avoid generic buzzwords.`
}`;

        const validated = await callWithRetry(async (abortSignal) => {
          const response = await ai.models.generateContent({
            model: MODEL_NAME,
            contents: prompt,
            config: {
              abortSignal,
              systemInstruction:
                "You are RevenuePilot AI, an operations and revenue recovery assistant for small service businesses. Provide grounded, specific, plain-spoken business insights.",
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  headline: {
                    type: Type.STRING,
                    description:
                      "One crisp sentence summarizing today's highest-leverage revenue focus.",
                  },
                  priorityAction: {
                    type: Type.STRING,
                    description:
                      "Specific action to take in the next 30 minutes, naming a real lead if available.",
                  },
                  insights: {
                    type: Type.ARRAY,
                    description:
                      "3 concise, concrete pipeline insights grounded in the business snapshot.",
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        detail: { type: Type.STRING },
                        impactLabel: {
                          type: Type.STRING,
                          description:
                            "Concrete metric or currency impact, e.g. '$640 in open quotes'",
                        },
                      },
                      required: ["title", "detail", "impactLabel"],
                    },
                  },
                },
                required: ["headline", "priorityAction", "insights"],
              },
            },
          });

          const parsed = parseJsonResponse<Partial<DailyBriefingPayload>>(
            response.text
          );

          return validateDailyBriefing(parsed);
        });

        res.json(validated);
      } catch (err) {
        const formatted = formatApiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  const LANGUAGE_SPECS: Record<
    string,
    { name: string; nativeName: string; instructions: string }
  > = {
    english: {
      name: "English",
      nativeName: "English",
      instructions:
        "Write entirely in natural, idiomatic English. Preserve the customer's exact stored name (including exact spelling and accents), business name, sender name, and exact price verbatim.",
    },
    spanish: {
      name: "Spanish",
      nativeName: "Español",
      instructions:
        "Write 100% of the prose in natural Spanish (Español). Translate service descriptions and notes naturally into Spanish, while keeping the customer's exact stored name (exact spelling and accents—never translate, transliterate, or autocorrect it), business name, sender name, and exact price verbatim.",
    },
    french: {
      name: "French",
      nativeName: "Français",
      instructions:
        "Write 100% of the prose in natural French (Français) with zero English sentences. Translate English service descriptions and notes naturally into French, while keeping the customer's exact stored name (exact spelling and accents), business name, sender name, and exact price verbatim.",
    },
    german: {
      name: "German",
      nativeName: "Deutsch",
      instructions:
        "Write 100% of the prose in natural German (Deutsch). Translate service descriptions and notes naturally into German, while keeping the customer's exact stored name (exact spelling and accents), business name, sender name, and exact price verbatim.",
    },
    portuguese: {
      name: "Portuguese",
      nativeName: "Português",
      instructions:
        "Write 100% of the prose in natural Portuguese (Português). Translate service descriptions and notes naturally into Portuguese, while keeping the customer's exact stored name (exact spelling and accents), business name, sender name, and exact price verbatim.",
    },
    arabic: {
      name: "Arabic",
      nativeName: "العربية",
      instructions:
        "Write 100% of the prose in natural Arabic using Arabic script (العربية). Translate service descriptions and notes into Arabic, EXCEPT you MUST keep the customer's exact stored name, business name, and sender name verbatim in their exact original characters, spelling, and accents (NEVER transliterate, translate, or rewrite names into Arabic script), and keep exact currency/price figures unchanged.",
    },
    hindi: {
      name: "Hindi",
      nativeName: "हिन्दी",
      instructions:
        "Write 100% of the prose in natural Hindi using Devanagari script (हिन्दी)—do NOT use Hinglish for sentences. CRITICAL NAME RULE: Keep the customer's exact stored name, business name, and sender name verbatim in their exact original characters, spelling, and accents (NEVER transliterate names into Devanagari, anglicize, or replace them), and keep exact currency/price figures unchanged.",
    },
    italian: {
      name: "Italian",
      nativeName: "Italiano",
      instructions:
        "Write 100% of the prose in natural Italian (Italiano). Translate service descriptions and notes naturally into Italian, while keeping the customer's exact stored name (exact spelling and accents), business name, sender name, and exact price verbatim.",
    },
    japanese: {
      name: "Japanese",
      nativeName: "日本語",
      instructions:
        "Write 100% of the prose in polite, natural Japanese (日本語, Desu/Masu form) using Japanese script (Kanji, Hiragana, Katakana). CRITICAL NAME RULE: Keep the customer's exact stored name, business name, and sender name verbatim in their exact original characters, spelling, and accents (NEVER transliterate names into Katakana or alter them), and keep exact currency/price figures unchanged.",
    },
    tagalog: {
      name: "Tagalog",
      nativeName: "Tagalog",
      instructions:
        "Write 100% of the prose in natural, polite Tagalog / Filipino (using respectful 'po/opo' phrasing) with no English sentences. Keep the customer's exact stored name (exact spelling and accents), business name, sender name, and exact price verbatim.",
    },
  };

  function restoreCurlyApostropheInExactName(
    text: string,
    exactName: string
  ): string {
    if (!text || (!exactName.includes("’") && !exactName.includes("‘"))) {
      return text;
    }

    const asciiVariant = exactName.replace(/[’‘]/g, "'");

    if (asciiVariant !== exactName && text.includes(asciiVariant)) {
      return text.split(asciiVariant).join(exactName);
    }

    return text;
  }

  function findAccentStrippedToken(
    text: string,
    exactName: string
  ): string | null {
    const tokens = exactName.split(/\s+/).filter((t) => t.length >= 2);

    for (const token of tokens) {
      const cleanToken = token.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");

      if (cleanToken.length < 2) continue;

      const stripped = cleanToken
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");

      if (
        stripped !== cleanToken &&
        /^\p{Script=Latin}+$/u.test(stripped)
      ) {
        const escaped = stripped.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

        const unaccentedRegex = new RegExp(
          `(?:^|[^\\p{Script=Latin}])${escaped}(?:$|[^\\p{Script=Latin}])`,
          "iu"
        );

        if (unaccentedRegex.test(text)) {
          return cleanToken;
        }
      }
    }

    return null;
  }

  function verifyFollowUpLanguage(
    parsed: {
      subject?: string;
      message?: string;
      englishTranslation?: string;
    },
    langKey: string,
    facts: {
      customerName: string;
      businessName: string;
      ownerName: string;
      currencySymbol: string;
    }
  ): { valid: boolean; reason?: string } {
    const msg = (parsed.message || "").trim();

    if (!msg) {
      return { valid: false, reason: "Message body is empty." };
    }

    if (/english\s*(verification\s*)?translation\s*:/i.test(msg)) {
      return {
        valid: false,
        reason: "Message body contains an embedded English translation label.",
      };
    }

    const { customerName, businessName, ownerName, currencySymbol } = facts;
    const isEnglish = langKey === "english";

    const combinedOutput = `${parsed.subject || ""} ${msg} ${
      isEnglish ? "" : parsed.englishTranslation || ""
    }`;

    if (customerName && customerName !== "Valued Customer") {
      if (!msg.includes(customerName)) {
        return {
          valid: false,
          reason: `"message" must include the exact stored customer name "${customerName}" verbatim (exact spelling and accents—never translated, transliterated, shortened, or replaced).`,
        };
      }

      if (
        !isEnglish &&
        !(parsed.englishTranslation || "").includes(customerName)
      ) {
        return {
          valid: false,
          reason: `"englishTranslation" must preserve the exact stored customer name "${customerName}" verbatim (exact spelling and accents—never anglicized or replaced).`,
        };
      }

      const strippedToken = findAccentStrippedToken(
        combinedOutput,
        customerName
      );

      if (strippedToken) {
        return {
          valid: false,
          reason: `Customer name accent must be preserved exactly ("${strippedToken}" in "${customerName}").`,
        };
      }
    }

    if (businessName && businessName !== "Our Team") {
      if (!msg.includes(businessName)) {
        return {
          valid: false,
          reason: `"message" must include the exact business name "${businessName}" verbatim without translating or transliterating it.`,
        };
      }

      if (
        !isEnglish &&
        !(parsed.englishTranslation || "").includes(businessName)
      ) {
        return {
          valid: false,
          reason: `"englishTranslation" must preserve the exact business name "${businessName}" verbatim.`,
        };
      }
    }

    if (currencySymbol) {
      const foreignSymbols = ["$", "€", "£", "₹", "¥"].filter(
        (sym) => !currencySymbol.includes(sym)
      );

      for (const sym of foreignSymbols) {
        if (msg.includes(sym)) {
          return {
            valid: false,
            reason: `Preserve the exact business currency symbol "${currencySymbol}"—do not substitute "${sym}".`,
          };
        }
      }
    }

    const ignoredNames = [businessName, ownerName, customerName];
    let textToCheck = `${parsed.subject || ""} ${msg}`;

    for (const rawName of ignoredNames) {
      const trimmed = rawName?.trim();

      if (trimmed && trimmed.length > 1) {
        const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        textToCheck = textToCheck.replace(new RegExp(escaped, "gi"), " ");
      }
    }

    if (isEnglish) {
      if (/[\u0600-\u06FF\u0900-\u097F\u3040-\u30FF]/.test(textToCheck)) {
        return { valid: false, reason: "Expected English script." };
      }

      const enMatches =
        textToCheck.match(
          /\b(hi|hello|dear|the|and|for|your|with|from|to|of|in|on|we|you|is|are)\b/gi
        ) || [];

      return enMatches.length >= 2
        ? { valid: true }
        : { valid: false, reason: "Draft does not appear to be in English." };
    }

    if (!(parsed.englishTranslation || "").trim()) {
      return {
        valid: false,
        reason: "Missing separate englishTranslation for non-English message.",
      };
    }

    const englishLeakWords =
      textToCheck.match(
        /\b(the|your|would|have|from|this|that|with|about|wanted|checking|whether|please|let\s+me\s+know|looking\s+forward|we\s+have|you\s+have|if\s+you)\b/gi
      ) || [];

    if (langKey === "arabic") {
      const arabicChars =
        textToCheck.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g) ||
        [];

      if (arabicChars.length < 15 || englishLeakWords.length >= 3) {
        return {
          valid: false,
          reason: "Message is not written in Arabic script.",
        };
      }

      return { valid: true };
    }

    if (langKey === "hindi") {
      const hindiChars = textToCheck.match(/[\u0900-\u097F]/g) || [];

      if (hindiChars.length < 15 || englishLeakWords.length >= 3) {
        return {
          valid: false,
          reason: "Message is not written in Hindi Devanagari script.",
        };
      }

      return { valid: true };
    }

    if (langKey === "japanese") {
      const jpChars =
        textToCheck.match(/[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/g) ||
        [];

      if (jpChars.length < 10 || englishLeakWords.length >= 3) {
        return { valid: false, reason: "Message is not written in Japanese." };
      }

      return { valid: true };
    }

    if (englishLeakWords.length >= 2) {
      return {
        valid: false,
        reason: `Detected English prose (${englishLeakWords
          .slice(0, 3)
          .join(", ")}) instead of ${langKey}.`,
      };
    }

    const latinMarkers: Record<string, RegExp> = {
      french:
        /(?:^|[^\p{L}])(bonjour|salut|bonsoir|madame|monsieur|cher|chère|je|nous|vous|votre|vos|pour|avec|dans|sur|est|sont|une|des|les|aux|du|que|qui|plus|mais|ou|si|bien|très|merci|devis|semaine|journée|cordialement|disponibilit)/giu,
      spanish:
        /(?:^|[^\p{L}])(hola|buenos|buenas|estimado|estimada|yo|nosotros|usted|ustedes|tu|tus|su|sus|para|con|por|en|una|unos|unas|los|las|del|al|que|como|más|pero|si|muy|gracias|presupuesto|cotización|semana|saludos|día|quedo)/giu,
      german:
        /(?:^|[^\p{L}])(hallo|guten|liebe|lieber|ich|wir|sie|ihr|ihre|ihren|ihrem|für|mit|und|oder|auf|bei|von|zu|zur|zum|das|die|der|den|dem|ein|eine|einen|angebot|fragen|gerne|danke|viele|grüße|woche|termin)/giu,
      portuguese:
        /(?:^|[^\p{L}])(olá|oi|bom|boa|prezado|prezada|eu|nós|você|vocês|seu|sua|seus|suas|para|com|por|em|uma|uns|unas|os|as|do|da|dos|das|no|na|que|mais|mas|se|muito|obrigado|obrigada|orçamento|semana|abraço|atenciosamente)/giu,
      italian:
        /(?:^|[^\p{L}])(ciao|buongiorno|buonasera|gentile|caro|cara|io|noi|lei|voi|suo|sua|suoi|sue|tuo|tua|per|con|in|su|una|uno|gli|le|del|della|dei|che|più|ma|se|molto|grazie|preventivo|settimana|saluti|disponibilit)/giu,
      tagalog:
        /(?:^|[^\p{L}])(kumusta|kamusta|magandang|po|opo|ang|ng|sa|mga|ko|mo|namin|natin|ninyo|nila|inyo|inyong|akin|amin|para|kung|kapag|dahil|kasi|kami|tayo|ikaw|kayo|ito|iyan|iyon|araw|linggo|salamat|maaari|pwede|gusto)/giu,
    };

    const markerRegex = latinMarkers[langKey];

    if (markerRegex) {
      const matches = textToCheck.match(markerRegex) || [];

      if (matches.length < 2) {
        return {
          valid: false,
          reason: `Insufficient ${langKey} vocabulary markers found in message.`,
        };
      }
    }

    return { valid: true };
  }

  // 2. Personalized Multi-Language Customer Follow-Up Generator
  app.post("/api/ai/followup", async (req: Request, res: Response) => {
    try {
      const { business, lead, language, channel, goal, customNote } =
        req.body ?? {};

      const ai = getAIClient();

      const resolvedCountry = await resolveWorkspaceCountry(
        res,
        business?.country
      );

      const requestedLanguage = String(
        language || business?.language || "English"
      ).trim();

      const langKey = requestedLanguage.toLowerCase();

      const langSpec = LANGUAGE_SPECS[langKey] || {
        name: requestedLanguage,
        nativeName: requestedLanguage,
        instructions: `Write 100% of the prose in ${requestedLanguage} while keeping the customer name, business name, and exact price verbatim.`,
      };

      const isEnglish = langKey === "english";

      const businessName =
        String(business?.businessName || "Our Team").trim() || "Our Team";

      const ownerName =
        String(business?.ownerName || "Manager").trim() || "Manager";

      const customerName =
        String(lead?.name || "Valued Customer").trim() || "Valued Customer";

      const currencySymbol = String(business?.currencySymbol || "$");
      const priceLabel = `${currencySymbol}${lead?.estimatedValue ?? 0}`;

      const followUpSchema = {
        type: Type.OBJECT,
        properties: {
          subject: {
            type: Type.STRING,
            description: `Email subject line or short message preview header written ENTIRELY in ${langSpec.name} (${langSpec.nativeName}). If mentioning the customer or business name, keep "${customerName}" and "${businessName}" verbatim as stored.`,
          },
          message: {
            type: Type.STRING,
            description: `Complete ready-to-copy customer message written in ${langSpec.name} (${langSpec.nativeName}). MUST include the exact customer name "${customerName}" and business name "${businessName}" verbatim (exact spelling and accents, never translated or transliterated). Never include any English verification translation inside this field.`,
          },
          englishTranslation: {
            type: Type.STRING,
            description: isEnglish
              ? "Must be an empty string because the target language is English."
              : `Accurate English verification translation of the ${langSpec.name} message for the business owner. MUST also preserve "${customerName}" and "${businessName}" verbatim with exact spelling and accents. Keep strictly in this field only.`,
          },
          whyThisWorks: {
            type: Type.STRING,
            description:
              "One brief sentence in English explaining why this phrasing encourages a reply.",
          },
        },
        required: ["subject", "message", "englishTranslation", "whyThisWorks"],
      };

      const buildFollowUpPrompt = (retryReason?: string) => `MANDATORY OUTPUT LANGUAGE: ${langSpec.name} (${langSpec.nativeName}).
${langSpec.instructions}
${
  retryReason
    ? `\nCRITICAL CORRECTION REQUIRED: Your previous output failed verification (${retryReason}). Fix this immediately: write all prose 100% in ${langSpec.name} (${langSpec.nativeName}) AND include the exact verbatim strings "${customerName}" and "${businessName}" with their exact original spelling, characters, and accents.\n`
    : ""
}
Exact Factual Strings (NEVER translate, transliterate, anglicize, autocorrect, or alter these):
- Exact Customer Name (copy character-for-character): "${customerName}"
- Exact Business Name (copy character-for-character): "${businessName}"
- Exact Sender / Owner Name: "${ownerName}"
- Exact Quoted / Service Price: "${priceLabel}" (${business?.currencyCode || "USD"})

Business & Customer Context (translate service descriptions & notes naturally into ${langSpec.name}):
- Industry: ${business?.industry || "Service Business"}
- Country: ${resolvedCountry}
- Requested Service: ${lead?.service || "Service Inquiry"}
- Pipeline Stage: ${lead?.stage || "Quoted"}
- Last Contacted: ${lead?.lastContactedAt || "Recently"}
- Last Completed Service Date: ${lead?.lastServiceDate || "None recorded"}
- Recurring Cycle Days: ${lead?.recurringIntervalDays || "Not recurring"}
- Customer Notes: ${lead?.notes || "None"}

Message Specifications:
- Required Customer Message Language: ${langSpec.name} (${langSpec.nativeName})
- Delivery Channel: ${channel || "WhatsApp / SMS"}
- Follow-Up Goal / Tone: ${goal || "Warm Quote Follow-Up"}
- Special Instructions from Owner: ${customNote || "Keep it warm, natural, low-pressure, and easy to reply to."}

Strict Rules:
1. Write all sentences in "subject" and "message" 100% in ${langSpec.name} (${langSpec.nativeName}). Translate English service names and notes naturally into ${langSpec.name}.
2. EXACT NAME & FACT PRESERVATION (ALL LANGUAGES & SCRIPTS): Include the customer's exact stored name "${customerName}" and the business name "${businessName}" verbatim in "message" (and in "englishTranslation" when non-English). NEVER translate, transliterate into another script (such as Devanagari, Arabic, or Katakana), anglicize (never turn "Amélie Laurent" into "Emily Laurent"), strip accents, shorten, or autocorrect proper names. Keep currency symbol "${currencySymbol}" and price "${priceLabel}" exact.
3. Keep WhatsApp / SMS concise (under 95 words) and conversational. For Email, write 2–3 clear paragraphs. For Call Script, write natural spoken talking points in ${langSpec.name}.
4. Keep "englishTranslation" completely separate from "message": ${
        isEnglish
          ? 'set "englishTranslation" to "".'
          : `provide a faithful English translation of "message" inside "englishTranslation" ONLY—never inside "message", preserving "${customerName}" and "${businessName}" verbatim.`
      }`;

      const generateAttempt = async (retryReason?: string) => {
        const response = await callWithRetry((abortSignal) =>
          ai.models.generateContent({
            model: MODEL_NAME,
            contents: buildFollowUpPrompt(retryReason),
            config: {
              abortSignal,
              systemInstruction: `You are a native-level multilingual customer communication writer for small service businesses. You ALWAYS write all message prose 100% in ${langSpec.name} (${langSpec.nativeName}), while strictly preserving customer names ("${customerName}"), business names ("${businessName}"), and currency/prices ("${priceLabel}") verbatim character-for-character (including accents) without ever translating, transliterating, or anglicizing proper names.`,
              responseMimeType: "application/json",
              responseSchema: followUpSchema,
            },
          })
        );

        const rawParsed = parseJsonResponse<{
          subject: string;
          message: string;
          englishTranslation: string;
          whyThisWorks: string;
        }>(response.text);

        return {
          ...rawParsed,
          subject: restoreCurlyApostropheInExactName(
            restoreCurlyApostropheInExactName(
              rawParsed.subject || "",
              customerName
            ),
            businessName
          ),
          message: restoreCurlyApostropheInExactName(
            restoreCurlyApostropheInExactName(
              rawParsed.message || "",
              customerName
            ),
            businessName
          ),
          englishTranslation: restoreCurlyApostropheInExactName(
            restoreCurlyApostropheInExactName(
              rawParsed.englishTranslation || "",
              customerName
            ),
            businessName
          ),
        };
      };

      const verificationFacts = {
        customerName,
        businessName,
        ownerName,
        currencySymbol,
      };

      let parsed = await generateAttempt();
      let check = verifyFollowUpLanguage(parsed, langKey, verificationFacts);

      if (!check.valid) {
        console.warn(
          `[RevenuePilot AI] Verification failed for ${langSpec.name}: ${check.reason}. Running corrective pass...`
        );

        parsed = await generateAttempt(check.reason);
        check = verifyFollowUpLanguage(parsed, langKey, verificationFacts);

        if (!check.valid) {
          throw new Error(
            `LANGUAGE_VERIFICATION_FAILED: Generated draft did not pass ${langSpec.name} verification (${check.reason}).`
          );
        }
      }

      if (isEnglish) {
        parsed.englishTranslation = "";
      }

      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. AI Deep Scan for Revenue Recovery Opportunities
  app.post(
    "/api/ai/opportunities",
    async (req: Request, res: Response) => {
      try {
        const { business, opportunities } = req.body ?? {};
        const ai = getAIClient();

        const prompt = `Review these detected customer follow-up and recurring service gap opportunities for "${business?.businessName}" (${business?.industry}, currency ${business?.currencySymbol || "$"}):

${JSON.stringify(opportunities ?? [], null, 2)}

For each opportunity (matched by leadId), craft a sharp, customer-specific recovery angle (1-2 sentences) explaining the exact hook to win the booking right now, plus a concise executive summary of how best to sequence outreach today. Respond in ${business?.language || "English"}.`;

        const response = await callWithRetry((abortSignal) =>
          ai.models.generateContent({
            model: MODEL_NAME,
            contents: prompt,
            config: {
              abortSignal,
              systemInstruction:
                "You are RevenuePilot AI. Analyze service business customer gaps and provide specific, ethical, high-conversion recovery hooks.",
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  strategySummary: {
                    type: Type.STRING,
                    description:
                      "2-sentence overview of which opportunities to contact first and why.",
                  },
                  recommendations: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        leadId: { type: Type.STRING },
                        recoveryHook: {
                          type: Type.STRING,
                          description:
                            "Specific angle or offer framing tailored to this customer's history.",
                        },
                        bestTiming: {
                          type: Type.STRING,
                          description:
                            "Short timing recommendation, e.g. 'Reply within 2 hours' or 'Mid-morning text'",
                        },
                      },
                      required: ["leadId", "recoveryHook", "bestTiming"],
                    },
                  },
                },
                required: ["strategySummary", "recommendations"],
              },
            },
          })
        );

        const parsed = parseJsonResponse(response.text);
        res.json(parsed);
      } catch (err) {
        const formatted = formatApiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  // 4. AI Business Advisor
  app.post("/api/ai/advisor", async (req: Request, res: Response) => {
    try {
      const { business, metrics, stageCounts, question } = req.body ?? {};
      const ai = getAIClient();

      const prompt = `Business Profile:
- Name: ${business?.businessName}
- Industry: ${business?.industry}
- Country: ${business?.country}
- Currency: ${business?.currencyCode} (${business?.currencySymbol})
- Language: ${business?.language || "English"}

Live Funnel Metrics:
- Total Leads: ${metrics?.totalLeads ?? 0}
- Stage Breakdown: ${JSON.stringify(stageCounts ?? {})}
- Pending Follow-Ups: ${metrics?.pendingFollowUps ?? 0}
- Open & Recoverable Pipeline: ${business?.currencySymbol || "$"}${metrics?.potentialRevenue ?? 0}
- Won Revenue: ${business?.currencySymbol || "$"}${metrics?.wonRevenue ?? 0}
- Win Rate: ${metrics?.conversionRate ?? 0}%
- Recurring Service Gaps Count: ${metrics?.recurringGapsCount ?? 0}

${
  question
    ? `Specific Owner Question: "${question}"\nAnswer this question directly while grounding your recommendations in their exact business numbers and industry (${business?.industry}).`
    : `Provide 4 high-impact conversion and daily operations improvements tailored specifically to ${business?.industry} businesses with this exact funnel profile.`
}

Write your response in ${business?.language || "English"}.`;

      const response = await callWithRetry((abortSignal) =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            abortSignal,
            systemInstruction:
              "You are RevenuePilot AI Business Advisor, an experienced small service business growth and operations consultant. Give concrete, practical, measurable advice—never vague platitudes.",
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                advisorSummary: {
                  type: Type.STRING,
                  description:
                    "Direct, thoughtful response or diagnosis (2-3 sentences) addressing their business or question.",
                },
                recommendations: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      category: {
                        type: Type.STRING,
                        description:
                          "Area such as Quote Conversion, Speed-to-Lead, Recurring Retention, or Daily Operations",
                      },
                      title: { type: Type.STRING },
                      mechanism: {
                        type: Type.STRING,
                        description:
                          "Exact step-by-step operational change the owner or team can apply today.",
                      },
                      expectedImpact: {
                        type: Type.STRING,
                        description:
                          "Concrete expected benefit with realistic numbers or time saved.",
                      },
                    },
                    required: [
                      "category",
                      "title",
                      "mechanism",
                      "expectedImpact",
                    ],
                  },
                },
              },
              required: ["advisorSummary", "recommendations"],
            },
          },
        })
      );

      const parsed = parseJsonResponse(response.text);
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // --- Phase 2: Signed Provider Webhooks & Cron Scheduler Trigger ---

  const twilioWebhookParser = express.urlencoded({
    extended: false,
    limit: "256kb",
  });

  app.post(
    "/api/webhooks/twilio",
    twilioWebhookParser,
    async (req: Request, res: Response) => {
      const formParams =
        req.body && typeof req.body === "object"
          ? (req.body as Record<string, unknown>)
          : {};

      const sigHeader =
        typeof req.headers["x-twilio-signature"] === "string"
          ? req.headers["x-twilio-signature"]
          : undefined;

      const sigCheck = verifyTwilioSignature({
        signatureHeader: sigHeader,
        candidateUrls: buildWebhookCandidateUrls(req),
        params: formParams,
      });

      if (!sigCheck.valid) {
        res.status(401).json({
          ok: false,
          code: sigCheck.reason || "INVALID_TWILIO_SIGNATURE",
          error: "Twilio webhook signature verification failed.",
        });
        return;
      }

      try {
        const result = await handleTwilioInboundWebhook(formParams);
        res.setHeader("X-Autopilot-Action", result.action);

        const accept = String(req.headers.accept || "");

        if (accept.includes("application/json")) {
          res.status(200).json({ ok: true, ...result });
          return;
        }

        res
          .status(200)
          .type("text/xml")
          .send('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
      } catch (err) {
        console.error("[Twilio Inbound Webhook Error]:", err);

        res.status(500).json({
          ok: false,
          error: "Failed to process Twilio inbound webhook.",
        });
      }
    }
  );

  app.post(
    "/api/webhooks/twilio/status",
    twilioWebhookParser,
    async (req: Request, res: Response) => {
      const formParams =
        req.body && typeof req.body === "object"
          ? (req.body as Record<string, unknown>)
          : {};

      const sigHeader =
        typeof req.headers["x-twilio-signature"] === "string"
          ? req.headers["x-twilio-signature"]
          : undefined;

      const sigCheck = verifyTwilioSignature({
        signatureHeader: sigHeader,
        candidateUrls: buildWebhookCandidateUrls(req),
        params: formParams,
      });

      if (!sigCheck.valid) {
        res.status(401).json({
          ok: false,
          code: sigCheck.reason || "INVALID_TWILIO_SIGNATURE",
          error: "Twilio status webhook signature verification failed.",
        });
        return;
      }

      try {
        const result = await handleTwilioStatusWebhook(formParams);
        res.status(200).json({ ok: true, ...result });
      } catch (err) {
        console.error("[Twilio Status Webhook Error]:", err);

        res.status(500).json({
          ok: false,
          error: "Failed to process Twilio status webhook.",
        });
      }
    }
  );

  app.post("/api/webhooks/resend", async (req: Request, res: Response) => {
    const rawBody = (req as RawBodyRequest).rawBody ?? "";

    const sigCheck = verifyResendWebhookSignature({
      rawBody,
      headers: req.headers as Record<string, string | string[] | undefined>,
    });

    if (!sigCheck.valid) {
      res.status(401).json({
        ok: false,
        code: sigCheck.reason || "INVALID_RESEND_WEBHOOK_SIGNATURE",
        error: "Resend webhook signature verification failed.",
      });
      return;
    }

    try {
      const payload =
        req.body && typeof req.body === "object"
          ? (req.body as Record<string, unknown>)
          : {};

      const result = await handleResendWebhook(sigCheck.eventId, payload);
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      console.error("[Resend Webhook Error]:", err);

      res.status(500).json({
        ok: false,
        error: "Failed to process Resend webhook.",
      });
    }
  });

  app.post("/api/autopilot/cron/tick", async (req: Request, res: Response) => {
    const headerSecret =
      typeof req.headers["x-autopilot-cron-secret"] === "string"
        ? req.headers["x-autopilot-cron-secret"]
        : undefined;

    const authHeader = String(req.headers.authorization || "");

    const bearerSecret = authHeader.startsWith("Bearer ")
      ? authHeader.slice("Bearer ".length).trim()
      : undefined;

    const check = verifyCronSecretHeader(headerSecret || bearerSecret);

    if (!check.valid) {
      res.status(401).json({
        ok: false,
        code: check.reason || "INVALID_CRON_SECRET",
        error: "Valid AUTOPILOT_CRON_SECRET is required.",
      });
      return;
    }

    try {
      const sweep = await runGlobalAutopilotSweep();
      res.status(200).json({ ok: true, ...sweep });
    } catch (err) {
      console.error("[Autopilot Cron Sweep Error]:", err);

      res.status(500).json({
        ok: false,
        error: "Failed to execute Autopilot cron sweep.",
      });
    }
  });

  // --- Phase 2: Authenticated Workspace Autopilot Engine Routes ---

  app.use(
    "/api/autopilot",
    requireFirebaseAuth,
    (req: Request, res: Response, next: NextFunction) => {
      if (hasForbiddenClientUidOverride(req)) {
        res.status(400).json({
          ok: false,
          code: "CLIENT_UID_NOT_ACCEPTED",
          error:
            "Client-supplied UID or workspaceId parameters are forbidden; workspace scope is derived strictly from your verified authentication token.",
        });
        return;
      }

      next();
    }
  );

  app.get("/api/autopilot/status", async (_req: Request, res: Response) => {
    try {
      const status = await getAutopilotSystemStatus();
      res.json(status);
    } catch (err) {
      const formatted = formatAutopilotApiError(err);

      res.status(formatted.status).json({
        ok: false,
        code: formatted.code,
        error: formatted.message,
      });
    }
  });

  app.post("/api/autopilot/config", async (req: Request, res: Response) => {
    try {
      const ctx = getWorkspaceAuthContext(res);
      const saved = await saveWorkspaceAutopilotConfig(ctx, req.body ?? {});
      res.json({ ok: true, config: saved });
    } catch (err) {
      const formatted = formatAutopilotApiError(err);

      res.status(formatted.status).json({
        ok: false,
        code: formatted.code,
        error: formatted.message,
      });
    }
  });

  app.post(
    "/api/autopilot/leads/:leadId/process",
    async (req: Request, res: Response) => {
      try {
        const ctx = getWorkspaceAuthContext(res);
        const leadId = String(req.params.leadId || "").trim();

        const result = await processLeadAutomatically(ctx, leadId, {
          forceRequalify: Boolean(req.body?.forceRequalify),
          skipSchedule: Boolean(req.body?.skipSchedule),
        });

        res.json({ ok: true, ...result });
      } catch (err) {
        const formatted = formatAutopilotApiError(err);

        res.status(formatted.status).json({
          ok: false,
          code: formatted.code,
          error: formatted.message,
        });
      }
    }
  );

  app.post("/api/autopilot/run-now", async (req: Request, res: Response) => {
    try {
      const ctx = getWorkspaceAuthContext(res);

      const summary = await runWorkspaceAutopilotTick(ctx, {
        qualifyUnprocessed: Boolean(req.body?.qualifyUnprocessed ?? true),
        forceScheduleSync: true,
      });

      res.json({ ok: true, ...summary });
    } catch (err) {
      const formatted = formatAutopilotApiError(err);

      res.status(formatted.status).json({
        ok: false,
        code: formatted.code,
        error: formatted.message,
      });
    }
  });

  app.post(
    "/api/autopilot/jobs/:jobId/approve",
    async (req: Request, res: Response) => {
      try {
        const ctx = getWorkspaceAuthContext(res);
        const jobId = String(req.params.jobId || "").trim();

        const result = await approveAndSendFollowUpJob(ctx, jobId, {
          draftSubject:
            typeof req.body?.draftSubject === "string"
              ? req.body.draftSubject
              : undefined,
          draftMessage:
            typeof req.body?.draftMessage === "string"
              ? req.body.draftMessage
              : undefined,
          channel:
            req.body?.channel === "email" ||
            req.body?.channel === "sms" ||
            req.body?.channel === "whatsapp"
              ? req.body.channel
              : undefined,
        });

        if (result.outcome === "failed") {
          res.status(422).json({
            ok: false,
            outcome: result.outcome,
            error:
              result.error ||
              "Provider rejected or could not send this message.",
          });
          return;
        }

        if (result.outcome === "canceled") {
          res.status(409).json({
            ok: false,
            outcome: result.outcome,
            error:
              result.error ||
              "Message could not be sent due to opt-out or consent settings.",
          });
          return;
        }

        res.json({ ok: true, ...result });
      } catch (err) {
        const formatted = formatAutopilotApiError(err);

        res.status(formatted.status).json({
          ok: false,
          code: formatted.code,
          error: formatted.message,
        });
      }
    }
  );

  app.post(
    "/api/autopilot/jobs/:jobId/cancel",
    async (req: Request, res: Response) => {
      try {
        const ctx = getWorkspaceAuthContext(res);
        const jobId = String(req.params.jobId || "").trim();

        await cancelFollowUpJobByOwner(ctx, jobId);
        res.json({ ok: true });
      } catch (err) {
        const formatted = formatAutopilotApiError(err);

        res.status(formatted.status).json({
          ok: false,
          code: formatted.code,
          error: formatted.message,
        });
      }
    }
  );

  app.post(
    "/api/autopilot/messages/send",
    async (req: Request, res: Response) => {
      try {
        const ctx = getWorkspaceAuthContext(res);

        const channel =
          req.body?.channel === "sms" || req.body?.channel === "whatsapp"
            ? req.body.channel
            : "email";

        const result = await sendDirectProviderMessage(ctx, {
          leadId: String(req.body?.leadId || "").trim(),
          channel,
          subject:
            typeof req.body?.subject === "string"
              ? req.body.subject
              : undefined,
          body: String(req.body?.body || ""),
        });

        if (!result.ok) {
          res.status(422).json({
            ok: false,
            message: result.message,
            error:
              result.error ||
              "Outbound provider could not deliver this message.",
          });
          return;
        }

        res.json(result);
      } catch (err) {
        const formatted = formatAutopilotApiError(err);

        res.status(formatted.status).json({
          ok: false,
          code: formatted.code,
          error: formatted.message,
        });
      }
    }
  );

  app.post(
    "/api/autopilot/appointments",
    async (req: Request, res: Response) => {
      try {
        const ctx = getWorkspaceAuthContext(res);

        const appointment = await createManualAppointmentForLead(ctx, {
          leadId: String(req.body?.leadId || "").trim(),
          serviceName:
            typeof req.body?.serviceName === "string"
              ? req.body.serviceName
              : undefined,
          scheduledStart: String(req.body?.scheduledStart || "").trim(),
          scheduledEnd:
            typeof req.body?.scheduledEnd === "string"
              ? req.body.scheduledEnd
              : undefined,
          timezone:
            typeof req.body?.timezone === "string"
              ? req.body.timezone
              : undefined,
          status: req.body?.status,
          notes:
            typeof req.body?.notes === "string" ? req.body.notes : undefined,
          bookingUrl:
            typeof req.body?.bookingUrl === "string"
              ? req.body.bookingUrl
              : undefined,
          estimatedValue:
            req.body?.estimatedValue !== undefined
              ? Number(req.body.estimatedValue)
              : undefined,
        });

        res.json({ ok: true, appointment });
      } catch (err) {
        const formatted = formatAutopilotApiError(err);

        res.status(formatted.status).json({
          ok: false,
          code: formatted.code,
          error: formatted.message,
        });
      }
    }
  );

  app.patch(
    "/api/autopilot/appointments/:appointmentId",
    async (req: Request, res: Response) => {
      try {
        const ctx = getWorkspaceAuthContext(res);
        const appointmentId = String(req.params.appointmentId || "").trim();

        await updateWorkspaceAppointmentStatus(
          ctx,
          appointmentId,
          req.body ?? {}
        );

        res.json({ ok: true });
      } catch (err) {
        const formatted = formatAutopilotApiError(err);

        res.status(formatted.status).json({
          ok: false,
          code: formatted.code,
          error: formatted.message,
        });
      }
    }
  );

  // Catch-all for unknown /api routes so they always return JSON instead of HTML.
  app.use("/api", (_req: Request, res: Response) => {
    res.status(404).json({ error: "API endpoint not found." });
  });

  const isProduction =
    process.env.NODE_ENV === "production" || IS_COMPILED_SERVER;

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");

    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    const indexHtmlPath = path.join(distPath, "index.html");

    if (!fs.existsSync(indexHtmlPath)) {
      console.error(
        `[RevenuePilot AI] Production frontend build not found at ${indexHtmlPath}. Run "npm run build" before starting the server.`
      );
      process.exit(1);
    }

    app.use(express.static(distPath, { index: false }));

    app.get(
      [
        "/about",
        "/about/*",
        "/about-us",
        "/login",
        "/signin",
        "/signup",
        "/pricing",
        "/pricing/*",
        "/terms",
        "/terms/*",
        "/privacy",
        "/privacy/*",
        "/refund",
        "/refund/*",
        "/support",
        "/support/*",
        "/contact-us",
        "/contact-us/*",
        "/contact-support",
        "/contact-support/*",
        "/contact",
        "/contact/*",
      ],
      (_req: Request, res: Response) => {
        res.setHeader("Cache-Control", "no-cache");
        res.status(200).sendFile(indexHtmlPath);
      }
    );

    app.get("*", (_req: Request, res: Response) => {
      res.setHeader("Cache-Control", "no-cache");
      res.status(200).sendFile(indexHtmlPath);
    });
  }

  const rawPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT) || 3000;
  const PORT = rawPort && rawPort !== nginxPort ? rawPort : defaultAppPort;

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`RevenuePilot AI server listening on http://0.0.0.0:${PORT}`);
    startAutopilotScheduler();
  });

  process.once("SIGTERM", () => {
    stopAutopilotScheduler();
  });

  process.once("SIGINT", () => {
    stopAutopilotScheduler();
  });
}

startServer();

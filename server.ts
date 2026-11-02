import "dotenv/config";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

if (!serviceAccountJson) {
  throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is missing");
}

const serviceAccount = JSON.parse(serviceAccountJson);

const firebaseAdminApp =
  getApps().length > 0
    ? getApps()[0]
    : initializeApp({
        credential: cert(serviceAccount),
      });

const adminDb = getFirestore(
  firebaseAdminApp,
  "ai-studio-revenuepilotai-3941209c-0b2c-4236-87e7-26bc46752135"
);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfig = JSON.parse(
  fs.readFileSync(
    path.resolve(__dirname, "firebase-applet-config.json"),
    "utf-8"
  )
) as { projectId: string };

const MODEL_NAME = "gemini-3.1-flash-lite";
const AI_REQUEST_TIMEOUT_MS = 20000;
const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
  )
);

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

    (req as Request & { userId: string }).userId = payload.sub;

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
function formatApiError(err: unknown): {
  status: number;
  message: string;
} {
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
  app.post("/api/cron/process", async (req: Request, res: Response) => {
  const expectedSecret = process.env.AUTOPILOT_CRON_SECRET;
  const receivedSecret = req.headers["x-cron-secret"];

  if (!expectedSecret || receivedSecret !== expectedSecret) {
    res.status(401).json({ success: false, error: "Unauthorized" });
    return;
  }

  res.json({
    success: true,
    message: "Secure cron endpoint connected. No tasks processed yet.",
  });
});

  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ status: "ok" });
  });

  // Public read-only Paddle client checkout config
  // Never exposes secret pdl_ API keys or GEMINI_API_KEY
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
      rawSellerId &&
      Number.isInteger(numericSeller) &&
      numericSeller > 0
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
      annualPriceId: annualPriceId.startsWith("MY_")
        ? ""
        : annualPriceId,
    });
  });

  // Require a valid, verified Firebase ID token for all server-side AI endpoints
  app.use("/api/ai", requireFirebaseAuth);

  // Create an automation task (does not send messages)

app.post(
  "/api/ai/automation-tasks",
  async (req: Request, res: Response) => {
    let taskRef: FirebaseFirestore.DocumentReference | null = null;

    try {
      const userId = (req as Request & { userId: string }).userId;

      const {
        leadId,
        channel,
        type,
        scheduledAt,
        message,
        subject,
      } = req.body ?? {};

      if (
        typeof leadId !== "string" ||
        !leadId.trim() ||
        !["email", "whatsapp"].includes(channel) ||
        !["instant_reply", "follow_up"].includes(type) ||
        typeof scheduledAt !== "string" ||
        !Number.isFinite(Date.parse(scheduledAt)) ||
        Date.parse(scheduledAt) <= Date.now() ||
        typeof message !== "string" ||
        !message.trim() ||
        message.length > 10000 ||
        (subject !== undefined &&
          (typeof subject !== "string" || subject.length > 300))
      ) {
        res.status(400).json({
          success: false,
          error: "Invalid task details or message content.",
        });
        return;
      }

      const supabaseUrl = process.env.SUPABASE_URL;
      const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

      if (!supabaseUrl || !supabaseKey) {
        res.status(503).json({
          success: false,
          error: "Supabase server configuration is missing.",
        });
        return;
      }

      const workspaceRef = adminDb
        .collection("workspaces")
        .doc(userId);

      const leadRef = workspaceRef
        .collection("leads")
        .doc(leadId.trim());

      const leadSnapshot = await leadRef.get();

      if (!leadSnapshot.exists) {
        res.status(404).json({
          success: false,
          error: "Lead not found in your workspace.",
        });
        return;
      }

      const lead = leadSnapshot.data() ?? {};

      const recipient =
        channel === "email"
          ? lead.email
          : lead.phone;

      if (
        typeof recipient !== "string" ||
        !recipient.trim()
      ) {
        res.status(400).json({
          success: false,
          error:
            channel === "email"
              ? "This lead has no email address."
              : "This lead has no phone number.",
        });
        return;
      }

      const scheduledDate = new Date(scheduledAt).toISOString();
      const now = new Date().toISOString();

      taskRef = await workspaceRef
        .collection("automationTasks")
        .add({
          leadId: leadId.trim(),
          channel,
          type,
          status: "scheduled",
          scheduledAt: scheduledDate,
          message: message.trim(),
          subject: typeof subject === "string" ? subject.trim() : "",
          recipient: recipient.trim(),
          consentStatus: "pending_verification",
          attempts: 0,
          createdAt: now,
          updatedAt: now,
        });

      const supabaseResponse = await fetch(
        `${supabaseUrl.replace(/\/$/, "")}/rest/v1/autopilot_tasks`,
        {
          method: "POST",
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
            "Content-Type": "application/json",
            Prefer: "return=minimal",
          },
          body: JSON.stringify({
            workspace_id: userId,
            task_type: type,
            payload: {
              userId,
              leadId: leadId.trim(),
              channel,
              type,
              recipient: recipient.trim(),
              message: message.trim(),
              subject: typeof subject === "string" ? subject.trim() : "",
              firestoreTaskId: taskRef.id,
              consent_status: "pending_verification",
            },
            status: "scheduled",
            scheduled_at: scheduledDate,
            idempotency_key: `${userId}:${taskRef.id}`,
          }),
        }
      );

      if (!supabaseResponse.ok) {
        const details = await supabaseResponse.text();
        console.error("Supabase task insert failed:", details);

        await taskRef.update({
          status: "failed",
          updatedAt: new Date().toISOString(),
        });

        res.status(502).json({
          success: false,
          error: "Task could not be synced to the automation queue.",
        });
        return;
      }

      res.status(201).json({
        success: true,
        message: "Task saved to Firestore and Supabase queue.",
        taskId: taskRef.id,
      });
    } catch (error) {
      console.error("Automation task creation failed:", error);

      if (taskRef) {
        try {
          await taskRef.update({
            status: "failed",
            updatedAt: new Date().toISOString(),
          });
        } catch (rollbackError) {
          console.error("Task rollback failed:", rollbackError);
        }
      }

      res.status(500).json({
        success: false,
        error: "Could not create automation task.",
      });
    }
  }
);

      if (!supabaseResponse.ok) {
        const errorDetails = await supabaseResponse.text();

        console.error("Supabase task insert failed:", errorDetails);

        await taskRef.update({
          status: "failed",
          updatedAt: new Date().toISOString(),
        });

        res.status(502).json({
          success: false,
          error: "Task could not be synced to the automation queue.",
        });
        return;
      }

      res.status(201).json({
        success: true,
        message: "Automation task saved to Firestore and Supabase.",
        taskId: taskRef.id,
      });
    } catch (error) {
      console.error("Automation task creation failed:", error);

      res.status(500).json({
        success: false,
        error: "Could not create automation task.",
      });
    }
  }
);
  // Firebase Admin workspace connection check
  app.get(
    "/api/ai/firebase-admin-check",
    async (req: Request, res: Response) => {
      try {
        const userId = (req as Request & { userId: string }).userId;

        const workspaceSnapshot = await adminDb
          .collection("workspaces")
          .doc(userId)
          .get();

        res.json({
          success: true,
          message: workspaceSnapshot.exists
            ? "Firebase Admin can access your workspace successfully."
            : "Firebase Admin connected, but your workspace is not created yet.",
          workspaceExists: workspaceSnapshot.exists,
        });
      } catch (error) {
        console.error("Firebase workspace check failed:", error);

        res.status(500).json({
          success: false,
          error: "Firebase workspace check failed.",
        });
      }
    }
  );

  // 1. Daily Executive Business Briefing
  app.post(
    "/api/ai/daily-briefing",
    async (req: Request, res: Response) => {
      try {
        const { business, metrics, topOpportunities } = req.body ?? {};
        const ai = getAIClient();

        const totalLeadsCount = Number(metrics?.totalLeads ?? 0);
        const isEmptyWorkspace = totalLeadsCount === 0;

        const prompt = `Analyze today's live business pipeline for "${business?.businessName || "My Business"}" (${business?.industry || "Small Service Business"} in ${business?.country || "United States"}, currency ${business?.currencyCode || "USD"} ${business?.currencySymbol || "$"}).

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
        "Write 100% of the prose in natural Spanish (Español). Preserve the customer's exact stored name, business name, sender name, and exact price verbatim.",
    },
    french: {
      name: "French",
      nativeName: "Français",
      instructions:
        "Write 100% of the prose in natural French (Français) with zero English sentences. Preserve the customer's exact stored name, business name, sender name, and exact price verbatim.",
    },
    german: {
      name: "German",
      nativeName: "Deutsch",
      instructions:
        "Write 100% of the prose in natural German (Deutsch). Preserve the customer's exact stored name, business name, sender name, and exact price verbatim.",
    },
    portuguese: {
      name: "Portuguese",
      nativeName: "Português",
      instructions:
        "Write 100% of the prose in natural Portuguese (Português). Preserve the customer's exact stored name, business name, sender name, and exact price verbatim.",
    },
    arabic: {
      name: "Arabic",
      nativeName: "العربية",
      instructions:
        "Write 100% of the prose in natural Arabic using Arabic script. Keep the customer's exact stored name, business name, sender name, and exact price verbatim.",
    },
    hindi: {
      name: "Hindi",
      nativeName: "हिन्दी",
      instructions:
        "Write 100% of the prose in natural Hindi using Devanagari script. Keep the customer's exact stored name, business name, sender name, and exact price verbatim.",
    },
    italian: {
      name: "Italian",
      nativeName: "Italiano",
      instructions:
        "Write 100% of the prose in natural Italian (Italiano). Preserve the customer's exact stored name, business name, sender name, and exact price verbatim.",
    },
    japanese: {
      name: "Japanese",
      nativeName: "日本語",
      instructions:
        "Write 100% of the prose in polite, natural Japanese using Japanese script. Keep the customer's exact stored name, business name, sender name, and exact price verbatim.",
    },
    tagalog: {
      name: "Tagalog",
      nativeName: "Tagalog",
      instructions:
        "Write 100% of the prose in natural, polite Tagalog / Filipino using respectful 'po/opo' phrasing. Keep the customer's exact stored name, business name, sender name, and exact price verbatim.",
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
          reason: `"message" must include the exact stored customer name "${customerName}" verbatim.`,
        };
      }

      if (
        !isEnglish &&
        !(parsed.englishTranslation || "").includes(customerName)
      ) {
        return {
          valid: false,
          reason: `"englishTranslation" must preserve the exact stored customer name "${customerName}" verbatim.`,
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
          reason: `"message" must include the exact business name "${businessName}" verbatim.`,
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
        textToCheck = textToCheck.replace(
          new RegExp(escaped, "gi"),
          " "
        );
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
        return {
          valid: false,
          reason: "Message is not written in Japanese.",
        };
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
  app.post(
    "/api/ai/followup",
    async (req: Request, res: Response) => {
      try {
        const { business, lead, language, channel, goal, customNote } =
          req.body ?? {};

        const ai = getAIClient();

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
              description: `Complete ready-to-copy customer message written in ${langSpec.name} (${langSpec.nativeName}). MUST include the exact customer name "${customerName}" and business name "${businessName}" verbatim. Never include any English verification translation inside this field.`,
            },
            englishTranslation: {
              type: Type.STRING,
              description: isEnglish
                ? "Must be an empty string because the target language is English."
                : `Accurate English verification translation of the ${langSpec.name} message for the business owner. MUST also preserve "${customerName}" and "${businessName}" verbatim.`,
            },
            whyThisWorks: {
              type: Type.STRING,
              description:
                "One brief sentence in English explaining why this phrasing encourages a reply.",
            },
          },
          required: [
            "subject",
            "message",
            "englishTranslation",
            "whyThisWorks",
          ],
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
- Country: ${business?.country || "United Kingdom"}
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
2. EXACT NAME & FACT PRESERVATION: Include the customer's exact stored name "${customerName}" and the business name "${businessName}" verbatim in "message" and in "englishTranslation" when non-English. Keep currency symbol "${currencySymbol}" and price "${priceLabel}" exact.
3. Keep WhatsApp / SMS concise (under 95 words) and conversational. For Email, write 2–3 clear paragraphs. For Call Script, write natural spoken talking points in ${langSpec.name}.
4. Keep "englishTranslation" completely separate from "message": ${
          isEnglish
            ? 'set "englishTranslation" to "".'
            : 'provide a faithful English translation of "message" inside "englishTranslation" ONLY.'
        }`;

        const generateAttempt = async (retryReason?: string) => {
          const response = await callWithRetry((abortSignal) =>
            ai.models.generateContent({
              model: MODEL_NAME,
              contents: buildFollowUpPrompt(retryReason),
              config: {
                abortSignal,
                systemInstruction: `You are a native-level multilingual customer communication writer for small service businesses. You ALWAYS write all message prose 100% in ${langSpec.name} (${langSpec.nativeName}), while strictly preserving customer names ("${customerName}"), business names ("${businessName}"), and currency/prices ("${priceLabel}") verbatim character-for-character.`,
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

        let check = verifyFollowUpLanguage(
          parsed,
          langKey,
          verificationFacts
        );

        if (!check.valid) {
          console.warn(
            `[RevenuePilot AI] Verification failed for ${langSpec.name}: ${check.reason}. Running corrective pass...`
          );

          parsed = await generateAttempt(check.reason);

          check = verifyFollowUpLanguage(
            parsed,
            langKey,
            verificationFacts
          );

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
    }
  );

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

  // 4. AI Business Advisor (Playbooks & Custom Operational Q&A)
  app.post(
    "/api/ai/advisor",
    async (req: Request, res: Response) => {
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
    ? `Specific Owner Question: "${question}"\nAnswer this question directly while grounding your recommendations in their exact business numbers and industry (${business?.industry})`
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
    }
  );

  // Catch-all for unknown /api routes so they always return JSON instead of HTML
  app.use("/api", (_req: Request, res: Response) => {
    res.status(404).json({ error: "API endpoint not found." });
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");

    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    const indexHtmlPath = path.join(distPath, "index.html");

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

  const PORT =
    rawPort && rawPort !== nginxPort ? rawPort : defaultAppPort;

  app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `RevenuePilot AI server listening on http://0.0.0.0:${PORT}`
    );
  });
}

startServer();

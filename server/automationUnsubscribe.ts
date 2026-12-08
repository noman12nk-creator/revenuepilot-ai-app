import { createHmac, timingSafeEqual } from "node:crypto";

export interface AutomationUnsubscribePayload {
  uid: string;
  leadId: string;
  email: string;
  expiresAt: number;
}

export function createAutomationUnsubscribeToken(
  input: Omit<AutomationUnsubscribePayload, "expiresAt">,
  secret: string,
  now = Date.now(),
): string {
  if (!secret.trim()) throw new Error("Unsubscribe signing secret is not configured.");
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(input.uid) || !/^[A-Za-z0-9_-]{1,128}$/.test(input.leadId)) {
    throw new Error("Invalid unsubscribe identity.");
  }
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Invalid unsubscribe email.");
  const payload: AutomationUnsubscribePayload = {
    uid: input.uid,
    leadId: input.leadId,
    email,
    expiresAt: now + 180 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", secret).update(encoded).digest("base64url");
  return encoded + "." + signature;
}

export function verifyAutomationUnsubscribeToken(
  token: string,
  secret: string,
  now = Date.now(),
): AutomationUnsubscribePayload | null {
  if (!secret.trim() || token.length > 2048) return null;
  const [encoded, suppliedSignature, extra] = token.split(".");
  if (!encoded || !suppliedSignature || extra !== undefined) return null;
  const expected = createHmac("sha256", secret).update(encoded).digest();
  let supplied: Buffer;
  try {
    supplied = Buffer.from(suppliedSignature, "base64url");
  } catch {
    return null;
  }
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<AutomationUnsubscribePayload>;
    if (
      typeof payload.uid !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(payload.uid) ||
      typeof payload.leadId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(payload.leadId) ||
      typeof payload.email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email) ||
      typeof payload.expiresAt !== "number" || !Number.isFinite(payload.expiresAt) ||
      payload.expiresAt <= now
    ) return null;
    return payload as AutomationUnsubscribePayload;
  } catch {
    return null;
  }
}

export type AutomatedChannel = "whatsapp" | "email";

export interface AutomationCandidate {
  uid: string;
  leadId: string;
  name: string;
  phone: string;
  email: string;
  service: string;
  preferredLanguage: string;
  channel: AutomatedChannel;
  whatsappOptIn: boolean;
  emailOptIn: boolean;
  automationEnabled: boolean;
  automationPaused: boolean;
  followUpStatus: string;
  nextFollowUpAt: string;
  stage: string;
  lastSentAt?: string;
  lastAttemptAt?: string;
  failureCount?: number;
}

export interface DeliveryConfig {
  whatsappAccessToken?: string;
  whatsappPhoneNumberId?: string;
  whatsappTemplateName?: string;
  whatsappTemplateLanguage?: string;
  resendApiKey?: string;
  emailFrom?: string;
  businessName?: string;
  unsubscribeUrl?: string;
  generatedEmailSubject?: string;
  generatedEmailMessage?: string;
}

export function isAutomationEligible(candidate: AutomationCandidate, now = new Date()): boolean {
  const dueAt = Date.parse(candidate.nextFollowUpAt);
  if (!candidate.automationEnabled || candidate.automationPaused) return false;
  if (candidate.stage === "Won" || candidate.stage === "Lost") return false;
  if (!["pending", "draft_ready", "contacted"].includes(candidate.followUpStatus)) return false;
  if (!Number.isFinite(dueAt) || dueAt > now.getTime()) return false;
  if (candidate.lastSentAt && Date.parse(candidate.lastSentAt) >= dueAt) return false;
  if ((candidate.failureCount || 0) > 0 && candidate.lastAttemptAt) {
    const attemptedAt = Date.parse(candidate.lastAttemptAt);
    if (Number.isFinite(attemptedAt)) {
      const retryDelaysMs = [5 * 60_000, 15 * 60_000, 60 * 60_000, 6 * 60 * 60_000, 24 * 60 * 60_000];
      const delay = retryDelaysMs[Math.min(Math.max((candidate.failureCount || 1) - 1, 0), retryDelaysMs.length - 1)];
      if (now.getTime() - attemptedAt < delay) return false;
    }
  }
  if (candidate.channel === "whatsapp") {
    const normalizedPhone = candidate.phone.replace(/[^\d+]/g, "");
    return candidate.whatsappOptIn && /^\+[1-9]\d{7,14}$/.test(normalizedPhone);
  }
  return candidate.emailOptIn && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate.email.trim());
}

export function buildFollowUpMessage(candidate: AutomationCandidate, businessName = "our team"): string {
  const firstName = candidate.name.trim().split(/\s+/)[0] || "there";
  if (candidate.preferredLanguage.toLowerCase().startsWith("spanish")) {
    return `Hola ${firstName}, queríamos saber si todavía te interesa ${candidate.service}. Si tienes alguna pregunta o quieres continuar, responde a este mensaje. ¡Gracias! — ${businessName}`;
  }
  return `Hi ${firstName}, just checking in about ${candidate.service}. Would you like to go ahead, or is there anything I can clarify for you? Simply reply here and our team will help. — ${businessName}`;
}

export async function deliverAutomatedFollowUp(
  candidate: AutomationCandidate,
  config: DeliveryConfig,
  fetcher: typeof fetch = fetch,
  idempotencyKey?: string,
): Promise<{ providerMessageId: string }> {
  const message = config.generatedEmailMessage?.trim() || buildFollowUpMessage(candidate, config.businessName);
  if (candidate.channel === "whatsapp") {
    const token = config.whatsappAccessToken?.trim();
    const phoneNumberId = config.whatsappPhoneNumberId?.trim();
    const templateName = config.whatsappTemplateName?.trim();
    if (!token || !phoneNumberId || !templateName) {
      throw new Error("WhatsApp Cloud API or approved template is not configured.");
    }
    const phone = candidate.phone.replace(/[^\d+]/g, "");
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      throw new Error("Customer phone number must use E.164 format.");
    }
    const response = await fetcher(`https://graph.facebook.com/v22.0/${encodeURIComponent(phoneNumberId)}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: phone,
        type: "template",
        template: {
          name: templateName,
          language: { code: config.whatsappTemplateLanguage?.trim() || "en" },
          components: [{ type: "body", parameters: [
            { type: "text", text: candidate.name.trim().slice(0, 120) || "there" },
            { type: "text", text: candidate.service.slice(0, 120) || "your service" },
            { type: "text", text: (config.businessName || "our team").slice(0, 120) },
          ] }],
        },
      }),
      signal: AbortSignal.timeout(12000),
    });
    const data = await response.json() as { messages?: Array<{ id?: string }>; error?: { message?: string } };
    if (!response.ok || !data.messages?.[0]?.id) {
      throw new Error(data.error?.message || `WhatsApp delivery failed (${response.status}).`);
    }
    return { providerMessageId: data.messages[0].id };
  }

  const apiKey = config.resendApiKey?.trim();
  const from = config.emailFrom?.trim();
  if (!apiKey || !from) throw new Error("Resend API key and verified sender address are not configured.");
  const response = await fetcher("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [candidate.email.trim()],
      subject: config.generatedEmailSubject?.trim() || `Following up on ${candidate.service}`,
      text: config.unsubscribeUrl
        ? `${message}\n\nIf you no longer want follow-up emails, unsubscribe here: ${config.unsubscribeUrl}`
        : message,
      headers: config.unsubscribeUrl
        ? {
            "List-Unsubscribe": `<${config.unsubscribeUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          }
        : undefined,
    }),
    ...(idempotencyKey ? { headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey } } : {}),
    signal: AbortSignal.timeout(12000),
  });
  const data = await response.json() as { id?: string; message?: string };
  if (!response.ok || !data.id) throw new Error(data.message || `Email delivery failed (${response.status}).`);
  return { providerMessageId: data.id };
}

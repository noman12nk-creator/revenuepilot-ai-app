export interface ReadinessEnvironment {
  GEMINI_API_KEY?: string;
  APP_URL?: string;
  POLAR_ACCESS_TOKEN?: string;
  POLAR_WEBHOOK_SECRET?: string;
  POLAR_MONTHLY_PRODUCT_ID?: string;
  POLAR_ANNUAL_PRODUCT_ID?: string;
  AUTOMATION_ENABLED?: string;
  AUTOMATION_CRON_SECRET?: string;
  AUTOPILOT_CRON_SECRET?: string;
  AUTOMATION_UNSUBSCRIBE_SECRET?: string;
  RESEND_API_KEY?: string;
  AUTOMATION_EMAIL_FROM?: string;
}

export interface ReadinessCheck {
  configured: boolean;
  requiredFor: string;
}

export function buildReadinessReport(env: ReadinessEnvironment) {
  const checks: Record<string, ReadinessCheck> = {
    ai: { configured: Boolean(env.GEMINI_API_KEY?.trim()), requiredFor: "AI generation" },
    appUrl: { configured: isHttpsUrl(env.APP_URL), requiredFor: "Production links and unsubscribe URLs" },
    polarAccessToken: { configured: Boolean(env.POLAR_ACCESS_TOKEN?.trim()), requiredFor: "Paid subscriptions" },
    polarWebhookSecret: { configured: Boolean(env.POLAR_WEBHOOK_SECRET?.trim()), requiredFor: "Paid subscription events" },
    polarMonthlyProduct: { configured: Boolean(env.POLAR_MONTHLY_PRODUCT_ID?.trim()), requiredFor: "Monthly checkout" },
    polarAnnualProduct: { configured: Boolean(env.POLAR_ANNUAL_PRODUCT_ID?.trim()), requiredFor: "Annual checkout" },
    emailProvider: { configured: Boolean(env.RESEND_API_KEY?.trim()), requiredFor: "Scheduled email delivery" },
    emailSender: { configured: Boolean(env.AUTOMATION_EMAIL_FROM?.trim()) && !/YOUR_VERIFIED_DOMAIN/i.test(env.AUTOMATION_EMAIL_FROM || ""), requiredFor: "Scheduled email delivery" },
    automationCronSecret: { configured: Boolean((env.AUTOMATION_CRON_SECRET || env.AUTOPILOT_CRON_SECRET)?.trim()), requiredFor: "Protected scheduler requests" },
    unsubscribeSecret: { configured: Boolean(env.AUTOMATION_UNSUBSCRIBE_SECRET?.trim()), requiredFor: "Signed email unsubscribe links" },
  };

  const automationEnabled = env.AUTOMATION_ENABLED === "true";
  const emailReady = checks.emailProvider.configured && checks.emailSender.configured &&
    checks.automationCronSecret.configured && checks.unsubscribeSecret.configured &&
    checks.appUrl.configured && checks.ai.configured;

  return {
    status: automationEnabled && !emailReady ? "attention_required" : "ok",
    automationEnabled,
    emailAutomationReady: emailReady,
    checks,
  } as const;
}

function isHttpsUrl(value?: string): boolean {
  if (!value?.trim()) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

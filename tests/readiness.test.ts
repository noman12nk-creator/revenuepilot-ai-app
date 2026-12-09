import { test } from "node:test";
import assert from "node:assert/strict";
import { buildReadinessReport } from "../server/readiness";

test("readiness reports missing production configuration without exposing secrets", () => {
  const report = buildReadinessReport({ GEMINI_API_KEY: "secret-value", AUTOMATION_ENABLED: "false" });
  assert.equal(report.status, "ok");
  assert.equal(report.automationEnabled, false);
  assert.equal(report.emailAutomationReady, false);
  assert.equal(report.checks.ai.configured, true);
  assert.equal(report.checks.appUrl.configured, false);
  assert.equal(JSON.stringify(report).includes("secret-value"), false);
});

test("automation cannot be reported ready without verified email and security configuration", () => {
  const report = buildReadinessReport({
    GEMINI_API_KEY: "configured",
    APP_URL: "https://revenuepilot.example",
    AUTOMATION_ENABLED: "true",
    AUTOMATION_CRON_SECRET: "cron-secret",
    AUTOMATION_UNSUBSCRIBE_SECRET: "unsubscribe-secret",
    RESEND_API_KEY: "resend-secret",
    AUTOMATION_EMAIL_FROM: "RevenuePilot <followups@YOUR_VERIFIED_DOMAIN>",
  });
  assert.equal(report.emailAutomationReady, false);
  assert.equal(report.status, "attention_required");
});

test("fully configured email automation passes readiness checks", () => {
  const report = buildReadinessReport({
    GEMINI_API_KEY: "configured",
    APP_URL: "https://app.example.com",
    AUTOMATION_ENABLED: "true",
    AUTOMATION_CRON_SECRET: "cron-secret",
    AUTOMATION_UNSUBSCRIBE_SECRET: "unsubscribe-secret",
    RESEND_API_KEY: "resend-secret",
    AUTOMATION_EMAIL_FROM: "RevenuePilot <followups@app.example.com>",
  });
  assert.equal(report.emailAutomationReady, true);
  assert.equal(report.status, "ok");
});

test("legacy Faable AUTOPILOT_CRON_SECRET name satisfies scheduler readiness", () => {\n  const report = buildReadinessReport({ AUTOPILOT_CRON_SECRET: "cron-secret" });\n  assert.equal(report.checks.automationCronSecret.configured, true);\n});\n
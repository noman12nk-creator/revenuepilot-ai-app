import { test } from "node:test";
import assert from "node:assert/strict";
import { deliverAutomatedFollowUp, isAutomationEligible, type AutomationCandidate } from "../server/revenueAutomation";

const base: AutomationCandidate = {
  uid: "owner_1",
  leadId: "lead_1",
  name: "Jordan Taylor",
  phone: "+15550102400",
  email: "jordan@example.com",
  service: "Home cleaning",
  preferredLanguage: "English",
  channel: "whatsapp",
  whatsappOptIn: true,
  emailOptIn: false,
  automationEnabled: true,
  automationPaused: false,
  followUpStatus: "pending",
  nextFollowUpAt: "2026-01-01",
  stage: "Quoted",
};

test("automation sends only when enabled, due, eligible, and opted in", () => {
  assert.equal(isAutomationEligible(base, new Date("2026-01-02T12:00:00Z")), true);
});

test("automation is blocked when customer has not opted in", () => {
  assert.equal(isAutomationEligible({ ...base, whatsappOptIn: false }, new Date("2026-01-02T12:00:00Z")), false);
});

test("automation is blocked when paused or disabled", () => {
  const now = new Date("2026-01-02T12:00:00Z");
  assert.equal(isAutomationEligible({ ...base, automationEnabled: false }, now), false);
  assert.equal(isAutomationEligible({ ...base, automationPaused: true }, now), false);
});

test("automation is blocked before the scheduled date and after terminal stages", () => {
  assert.equal(isAutomationEligible({ ...base, nextFollowUpAt: "2026-01-03" }, new Date("2026-01-02T12:00:00Z")), false);
  assert.equal(isAutomationEligible({ ...base, stage: "Won" }, new Date("2026-01-02T12:00:00Z")), false);
  assert.equal(isAutomationEligible({ ...base, followUpStatus: "closed" }, new Date("2026-01-02T12:00:00Z")), false);
});

test("automation requires a valid destination and prevents repeat sends for the same due date", () => {
  const now = new Date("2026-01-02T12:00:00Z");
  assert.equal(isAutomationEligible({ ...base, phone: "555-010-2400" }, now), false);
  assert.equal(isAutomationEligible({ ...base, lastSentAt: "2026-01-02T10:00:00Z" }, now), false);
  assert.equal(isAutomationEligible({ ...base, channel: "email", emailOptIn: true }, now), true);
  assert.equal(isAutomationEligible({ ...base, channel: "email", email: "not-an-email", emailOptIn: true }, now), false);
});


test("email delivery includes unsubscribe headers and a stable idempotency key", async () => {
  let capturedUrl = "";
  let capturedInit: RequestInit | undefined;
  const candidate: AutomationCandidate = {
    ...base,
    channel: "email",
    emailOptIn: true,
    whatsappOptIn: false,
  };
  const delivery = await deliverAutomatedFollowUp(
    candidate,
    {
      resendApiKey: "re_test_key",
      emailFrom: "RevenuePilot <followups@example.com>",
      unsubscribeUrl: "https://app.example.com/api/automation/unsubscribe?token=signed-token",
    },
    async (input, init) => {
      capturedUrl = String(input);
      capturedInit = init;
      return new Response(JSON.stringify({ id: "email_test_123" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
    "stable-idempotency-key",
  );
  assert.equal(capturedUrl, "https://api.resend.com/emails");
  assert.equal((capturedInit?.headers as Record<string, string>)["Idempotency-Key"], "stable-idempotency-key");
  const body = JSON.parse(String(capturedInit?.body)) as { text: string; headers: Record<string, string> };
  assert.match(body.text, /unsubscribe here/);
  assert.equal(body.headers["List-Unsubscribe"], "<https://app.example.com/api/automation/unsubscribe?token=signed-token>");
  assert.equal(body.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.deepEqual(delivery, { providerMessageId: "email_test_123" });
});


test("scheduled email delivery uses the per-customer AI-generated subject and message", async () => {
  let capturedInit: RequestInit | undefined;
  const candidate: AutomationCandidate = {
    ...base,
    channel: "email",
    emailOptIn: true,
    whatsappOptIn: false,
  };
  await deliverAutomatedFollowUp(
    candidate,
    {
      resendApiKey: "re_test_key",
      emailFrom: "RevenuePilot <followups@example.com>",
      generatedEmailSubject: "A quick question about your home cleaning",
      generatedEmailMessage: "Hi Jordan Taylor, would you like us to clarify anything about your home cleaning? — Bright Home",
      unsubscribeUrl: "https://app.example.com/unsubscribe?token=signed-token",
    },
    async (_input, init) => {
      capturedInit = init;
      return new Response(JSON.stringify({ id: "email_ai_123" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  );
  const body = JSON.parse(String(capturedInit?.body)) as { subject: string; text: string };
  assert.equal(body.subject, "A quick question about your home cleaning");
  assert.match(body.text, /^Hi Jordan Taylor/);
  assert.match(body.text, /unsubscribe here/);
});


test("failed automated deliveries use bounded exponential retry backoff", () => {
  const attemptedAt = "2026-01-02T12:00:00.000Z";
  const candidate: AutomationCandidate = {
    ...base,
    lastAttemptAt: attemptedAt,
    failureCount: 1,
  };
  assert.equal(isAutomationEligible(candidate, new Date("2026-01-02T12:04:59.000Z")), false);
  assert.equal(isAutomationEligible(candidate, new Date("2026-01-02T12:05:00.000Z")), true);
  assert.equal(
    isAutomationEligible({ ...candidate, failureCount: 2 }, new Date("2026-01-02T12:14:59.000Z")),
    false,
  );
  assert.equal(
    isAutomationEligible({ ...candidate, failureCount: 2 }, new Date("2026-01-02T12:15:00.000Z")),
    true,
  );
  assert.equal(
    isAutomationEligible({ ...candidate, failureCount: 8 }, new Date("2026-01-03T11:59:59.000Z")),
    false,
  );
  assert.equal(
    isAutomationEligible({ ...candidate, failureCount: 8 }, new Date("2026-01-03T12:00:00.000Z")),
    true,
  );
});

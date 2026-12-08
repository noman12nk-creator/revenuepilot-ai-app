import test from "node:test";
import assert from "node:assert/strict";
import {
  createAutomationUnsubscribeToken,
  verifyAutomationUnsubscribeToken,
} from "../server/automationUnsubscribe";

const secret = "test-unsubscribe-secret";
const now = Date.UTC(2026, 11, 8);

test("signed unsubscribe token round-trips and normalizes email", () => {
  const token = createAutomationUnsubscribeToken(
    { uid: "owner_1", leadId: "lead_1", email: "Customer@Example.com" },
    secret,
    now,
  );
  assert.deepEqual(verifyAutomationUnsubscribeToken(token, secret, now), {
    uid: "owner_1",
    leadId: "lead_1",
    email: "customer@example.com",
    expiresAt: now + 180 * 24 * 60 * 60 * 1000,
  });
});

test("unsubscribe token rejects tampering, wrong secrets, and expiry", () => {
  const token = createAutomationUnsubscribeToken(
    { uid: "owner_1", leadId: "lead_1", email: "customer@example.com" },
    secret,
    now,
  );
  assert.equal(verifyAutomationUnsubscribeToken(token + "x", secret, now), null);
  assert.equal(verifyAutomationUnsubscribeToken(token, "wrong-secret", now), null);
  assert.equal(verifyAutomationUnsubscribeToken(token, secret, now + 181 * 24 * 60 * 60 * 1000), null);
});

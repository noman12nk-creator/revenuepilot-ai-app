# RevenuePilot AI — launch runbook

This runbook separates code readiness from external account setup. A green CI build does not mean the app is deployed or ready to accept paying customers.

## Launch scope: first sellable release

The first release is an email-first revenue recovery workspace for small service businesses.

Included in the initial release:
- Private lead and quote tracking in the signed-in business workspace.
- In-app detection of new inquiries, stalled quotes, and overdue repeat-service opportunities.
- AI-generated follow-up drafts and AI analysis of customer replies pasted by the business owner.
- Actual recovered-revenue outcome tracking.
- Optional scheduled email follow-ups, but only after sender verification, explicit per-contact consent, unsubscribe, scheduler authentication, and end-to-end tests.
- Owner approval for booking/status changes.

Not included in the first release:
- Automatic inbox reading or inbound reply synchronization.
- WhatsApp sending.
- Guaranteed revenue recovery.
- Unattended booking confirmation.

## Required launch gates

### A. Application and security
- [ ] Latest `main` CI passes: Firestore rules, unit tests, type-check, production build, container build, and container smoke test.
- [ ] Deploy the exact reviewed `main` commit to the chosen production host.
- [ ] Confirm Firebase project `revenuepilot-ai-3a208` and named Firestore database `ai-studio-revenuepilotai-3941209c-0b2c-4236-87e7-26bc46752135`.
- [ ] Deploy the repository Firestore rules and indexes to that exact named database.
- [ ] Enable and test the sign-in providers shown in the app.
- [ ] Add the production hostname to Firebase Authentication authorized domains.
- [ ] Test signup, email verification, sign-in, password reset, sign-out, and account-to-account data isolation.
- [ ] Test the workspace on desktop and mobile.

### B. AI
- [ ] Store `GEMINI_API_KEY` as a server-side secret, never in browser code or source control.
- [ ] Test AI message generation, daily briefing, advisor Q&A, and pasted-reply analysis using a real signed-in test workspace.
- [ ] Confirm quota/error states are clear and do not expose provider secrets.

### C. Billing — required before accepting subscriptions
- [ ] Create and verify the monthly and annual products in Polar at the prices shown in the pricing page.
- [ ] Configure `POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET`, `POLAR_MONTHLY_PRODUCT_ID`, `POLAR_ANNUAL_PRODUCT_ID`, and `POLAR_ENVIRONMENT` as server-side settings.
- [ ] Configure the Polar webhook at `/api/webhooks/polar` with Raw payload format and the documented subscription events.
- [ ] Verify the Cloud Run service identity can access the configured Firestore database.
- [ ] Test sandbox checkout, subscription activation, cancellation, past-due handling, duplicate webhook delivery, and customer portal.
- [ ] Keep `ENFORCE_PAID_AI=false` until the complete subscription lifecycle passes. Enable enforcement only after verified tests.
- [ ] Confirm pricing, terms, cancellation, refund, and tax language matches the actual commercial setup.

### D. Scheduled email — optional; keep disabled until every check passes
- [ ] Verify a sending domain with the email provider.
- [ ] Configure `RESEND_API_KEY` and `AUTOMATION_EMAIL_FROM` using a sender on that verified domain.
- [ ] Configure separate random values for `AUTOMATION_CRON_SECRET` and `AUTOMATION_UNSUBSCRIBE_SECRET`.
- [ ] Add the same `AUTOPILOT_CRON_SECRET` value already configured on Faable as a GitHub Actions repository secret named `AUTOPILOT_CRON_SECRET` (Settings → Secrets and variables → Actions → New repository secret). Do not paste it into code or chat.
- [ ] The repository workflow `.github/workflows/revenuepilot-automation.yml` calls `POST /api/internal/automation/run` every 15 minutes; use Actions → RevenuePilot scheduled automation → Run workflow for a manual trigger.
- [ ] Test only with an internal opted-in recipient first.
- [ ] Verify delivery, idempotency, retry backoff, one-click unsubscribe, and that unsubscribed or non-consenting contacts are never sent.
- [ ] Keep `AUTOMATION_ENABLED=false` until all checks pass. WhatsApp is not part of this release.

### E. Customer-facing launch
- [ ] Run the complete workflow with a clean test account: add lead → quote → detect stalled opportunity → generate draft → analyze a pasted reply → record recovered/lost outcome → confirm recovered revenue.
- [ ] Remove test/sample records from any account intended for a customer demo.
- [ ] Verify every advertised feature is available in the deployed build; do not market inbox synchronization or WhatsApp automation.
- [ ] Publish support contact, privacy policy, terms, and a clear cancellation/support process.
- [ ] Record a short demo using the deployed build, not a local or stale preview.

## Current known deployment constraint

The repository builds a production Express container and uses Cloud Run metadata credentials for privileged Firestore operations. A GitHub Actions container smoke test proves the container starts; it does not deploy it to the user's Firebase/Google Cloud project.

The existing Firebase project was previously confirmed on the Spark plan, and no linked Google Cloud billing account or production sender domain has been confirmed. Therefore:
- Do not enable paid subscription enforcement or scheduled email yet.
- Do not claim the Faable preview is updated from GitHub `main` unless a deployment is verified.
- Production hosting for the Express API and privileged Firestore operations must be selected and tested. Cloud Run deployment may require billing-enabled Google Cloud resources.
- If external paid infrastructure is not available, release first as a clearly labeled private beta/manual follow-up product only if the chosen host can securely run the backend.

## Readiness diagnostics

After the server is deployed, open Workspace Settings and use the Launch Readiness panel. It reports boolean configuration status only; it never displays secret values. A configured flag does not replace an end-to-end test of the corresponding provider.

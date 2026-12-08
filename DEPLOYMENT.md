# RevenuePilot AI deployment

See [LAUNCH_RUNBOOK.md](./LAUNCH_RUNBOOK.md) for the release scope, customer-facing launch gates, and the distinction between CI readiness and a verified production deployment.

## Current runtime

The production container serves the Vite-built app and the Express API on port 8080. The browser uses Firebase Authentication and the named Cloud Firestore database configured in `firebase-applet-config.json`.

## Before deploying

1. Confirm the Firebase project is `revenuepilot-ai-3a208`.
2. Confirm the named Firestore database ID is `ai-studio-revenuepilotai-3941209c-0b2c-4236-87e7-26bc46752135`.
3. Enable the sign-in providers used by the app in Firebase Authentication.
4. Deploy the Firestore rules from this repository to the named database:
   ```bash
   bunx firebase-tools login
   bunx firebase-tools deploy --only firestore --project revenuepilot-ai-3a208
   ```
5. Add `GEMINI_API_KEY`, `POLAR_ACCESS_TOKEN`, and `POLAR_WEBHOOK_SECRET` to Google Secret Manager. Do not put secrets in the repository or browser-side environment variables.
6. In Polar, create monthly and annual recurring products priced at the amounts shown in the app ($19/month and $190/year), then copy their product IDs into `POLAR_MONTHLY_PRODUCT_ID` and `POLAR_ANNUAL_PRODUCT_ID`.
7. Create a Polar webhook endpoint at `https://YOUR_CLOUD_RUN_SERVICE_URL/api/webhooks/polar` using the **Raw** payload format. Subscribe to `subscription.created`, `subscription.active`, `subscription.updated`, `subscription.canceled`, `subscription.uncanceled`, `subscription.past_due`, and `subscription.revoked`. Store the signing secret as `POLAR_WEBHOOK_SECRET`.
8. Grant the Cloud Run service account the `roles/datastore.user` role on the Firebase project so the server can verify and write subscription entitlements to the named Firestore database.
9. Set `APP_URL`, `POLAR_ENVIRONMENT`, and both product IDs on Cloud Run. Keep `ENFORCE_PAID_AI=false` during setup and testing; enable it only after a verified active subscription has been written to Firestore.

## Build and run locally

```bash
bun install --frozen-lockfile
bun run lint
bun run build
docker build -t revenuepilot-ai .
docker run --rm -p 8080:8080 -e GEMINI_API_KEY=YOUR_KEY -e NODE_ENV=production revenuepilot-ai
```

Open `http://localhost:8080`.

## Deploy to Cloud Run

Replace `PROJECT_ID` and `REGION` with the Google Cloud project and region you control. Ensure Cloud Build, Artifact Registry, Cloud Run, and Secret Manager APIs are enabled.

```bash
gcloud builds submit --tag REGION-docker.pkg.dev/PROJECT_ID/revenuepilot/revenuepilot-ai:latest

gcloud run deploy revenuepilot-ai \
  --image REGION-docker.pkg.dev/PROJECT_ID/revenuepilot/revenuepilot-ai:latest \
  --region REGION \
  --allow-unauthenticated \
  --port 8080 \
  --set-env-vars NODE_ENV=production,POLAR_ENVIRONMENT=production,POLAR_MONTHLY_PRODUCT_ID=YOUR_MONTHLY_PRODUCT_ID,POLAR_ANNUAL_PRODUCT_ID=YOUR_ANNUAL_PRODUCT_ID,ENFORCE_PAID_AI=false,AUTOMATION_ENABLED=false \
  --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest,POLAR_ACCESS_TOKEN=POLAR_ACCESS_TOKEN:latest,POLAR_WEBHOOK_SECRET=POLAR_WEBHOOK_SECRET:latest,AUTOMATION_CRON_SECRET=AUTOMATION_CRON_SECRET:latest,AUTOMATION_UNSUBSCRIBE_SECRET=AUTOMATION_UNSUBSCRIBE_SECRET:latest,RESEND_API_KEY=RESEND_API_KEY:latest
```

After Cloud Run returns the service URL, set `APP_URL` to that exact HTTPS origin and add the deployed hostname to Firebase Authentication's authorized domains:

```bash
gcloud run services update revenuepilot-ai \
  --region REGION \
  --update-env-vars APP_URL=https://YOUR_CLOUD_RUN_SERVICE_URL
```

Then set the verified Resend sender address and register the Polar webhook endpoint using that same service URL:

```bash
gcloud run services update revenuepilot-ai \
  --region REGION \
  --update-env-vars 'AUTOMATION_EMAIL_FROM=RevenuePilot <followups@YOUR_VERIFIED_DOMAIN>'
```

Deploy Firestore indexes together with rules using the `firebase.json` configuration above. Do not enable the scheduler until the index reaches `READY` in Firestore. Existing purchases made through the old static checkout links do not contain a Firebase UID and will not be auto-linked; migrate any existing paying customers before enabling enforcement. Test checkout and webhook delivery in Polar sandbox first. After the active test subscription is correctly written to Firestore, enable paid-AI enforcement:

```bash
gcloud run services update revenuepilot-ai \
  --region REGION \
  --update-env-vars ENFORCE_PAID_AI=true
```

## Launch limitations to resolve before charging customers

- Scheduled email delivery is implemented behind per-lead enablement, pause controls, explicit email opt-in, signed unsubscribe links, and a protected scheduler endpoint. It remains disabled until Cloud Scheduler and Resend are configured and tested. WhatsApp is deferred.
- Polar checkout, signed subscription webhooks, workspace entitlements, paid-AI enforcement, and the customer portal are implemented. They remain inactive until the Polar token, product IDs, webhook secret, Cloud Run service identity, and webhook endpoint are configured and tested.
- A live deployment and end-to-end production test still require access to the Google Cloud project, Secret Manager, and Firebase console.


## Automated follow-up engine

The scheduler endpoint is `POST /api/internal/automation/run`. Create a Cloud Scheduler HTTP job to call it every 5 minutes (or a cadence appropriate to your plan). Send the header `x-automation-secret: <AUTOMATION_CRON_SECRET>`; generate a long random secret and store it only in Secret Manager. Set `AUTOMATION_ENABLED=true` only after the delivery providers are verified.

Email-first launch (WhatsApp is intentionally deferred):
- Verify a sending domain in Resend and configure `RESEND_API_KEY` plus `AUTOMATION_EMAIL_FROM`.
- Generate a separate random `AUTOMATION_UNSUBSCRIBE_SECRET`; every automated email includes a signed unsubscribe link and one-click unsubscribe headers. Unsubscribe turns off email consent for that lead.
- The app UI exposes email automation only at launch. WhatsApp/Meta credentials are not required.

Required Cloud Run secrets/environment:
- `AUTOMATION_CRON_SECRET` (required to authenticate scheduler calls)
- `AUTOMATION_UNSUBSCRIBE_SECRET` (required to sign and validate email unsubscribe links)
- `AUTOMATION_ENABLED=true` (feature kill switch; keep false during setup)
- For email: `RESEND_API_KEY` and `AUTOMATION_EMAIL_FROM`; verify the sender domain in Resend. Each lead must have explicit email opt-in recorded. Do not enable messaging for imported contacts without permission.

Each lead must have automation enabled, not paused, a due follow-up date, a valid email address, and explicit email opt-in. Never enable messaging for imported contacts without recorded permission. The runner writes delivery IDs and attempt/error metadata to the lead. Review delivery failures and provider logs regularly.

Example Scheduler creation (replace values; keep the secret out of source control):
```bash
gcloud scheduler jobs create http revenuepilot-followups \
  --location=REGION \
  --schedule="*/5 * * * *" \
  --time-zone="Etc/UTC" \
  --uri="https://YOUR_CLOUD_RUN_SERVICE_URL/api/internal/automation/run" \
  --http-method=POST \
  --update-headers="x-automation-secret=YOUR_LONG_RANDOM_SECRET" \
  --attempt-deadline=60s
```

Start with `AUTOMATION_ENABLED=false`, test with an internal opted-in contact and provider sandbox/test recipient, then enable. The scheduler currently checks due dates every five minutes. Before scaling, add business-local quiet hours and time zones, review provider bounce/complaint events, and retain evidence of customer consent. Email unsubscribe is implemented and must be tested before enabling scheduled sends.

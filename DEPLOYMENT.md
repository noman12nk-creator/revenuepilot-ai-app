# RevenuePilot AI deployment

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
  --set-env-vars NODE_ENV=production,POLAR_ENVIRONMENT=production,POLAR_MONTHLY_PRODUCT_ID=YOUR_MONTHLY_PRODUCT_ID,POLAR_ANNUAL_PRODUCT_ID=YOUR_ANNUAL_PRODUCT_ID,ENFORCE_PAID_AI=true \
  --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest,POLAR_ACCESS_TOKEN=POLAR_ACCESS_TOKEN:latest,POLAR_WEBHOOK_SECRET=POLAR_WEBHOOK_SECRET:latest
```

After Cloud Run returns the service URL, set `APP_URL` to that exact HTTPS origin and add the deployed hostname to Firebase Authentication's authorized domains:

```bash
gcloud run services update revenuepilot-ai \
  --region REGION \
  --update-env-vars APP_URL=https://YOUR_CLOUD_RUN_SERVICE_URL
```

Then register the Polar webhook endpoint using that same service URL. Existing purchases made through the old static checkout links do not contain a Firebase UID and will not be auto-linked; migrate any existing paying customers before enabling enforcement. Test checkout and webhook delivery in Polar sandbox first. After the active test subscription is correctly written to Firestore, enable paid-AI enforcement:

```bash
gcloud run services update revenuepilot-ai \\
  --region REGION \\
  --update-env-vars ENFORCE_PAID_AI=true
```

## Launch limitations to resolve before charging customers

- Follow-up messages are drafted and handed off to WhatsApp, email, or the phone app for the user to send. There is no automatic outbound messaging or background scheduler yet.
- Polar checkout, signed subscription webhooks, workspace entitlements, paid-AI enforcement, and the customer portal are implemented. They remain inactive until the Polar token, product IDs, webhook secret, Cloud Run service identity, and webhook endpoint are configured and tested.
- A live deployment and end-to-end production test still require access to the Google Cloud project, Secret Manager, and Firebase console.

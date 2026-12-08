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
5. Add `GEMINI_API_KEY` to Google Secret Manager. Do not put the key in the repository or in browser-side environment variables.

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
  --set-env-vars NODE_ENV=production \
  --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest
```

After Cloud Run returns the service URL, set `APP_URL` to that URL in the Cloud Run service configuration. Add the deployed hostname to Firebase Authentication's authorized domains.

## Launch limitations to resolve before charging customers

- Follow-up messages are drafted and handed off to WhatsApp, email, or the phone app for the user to send. There is no automatic outbound messaging or background scheduler yet.
- Polar hosted checkout links are present, but subscription webhooks, account entitlements, and paid-feature enforcement are not connected yet. Do not treat a checkout as proof that a workspace has an active paid plan.
- A live deployment and end-to-end production test still require access to the Google Cloud project, Secret Manager, and Firebase console.

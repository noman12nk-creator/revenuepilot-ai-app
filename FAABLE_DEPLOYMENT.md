# Faable production deployment

The production Faable app must deploy from the `main` branch.

The repository start script is `tsx server.ts`. Keep `FAABLE_NPM_BYPASS=0` in Faable environment variables so Faable runs the npm start script rather than bypassing it.

After changing the deployment branch, verify that the newest deployment record identifies `main` and that its runtime logs show `tsx server.ts`.

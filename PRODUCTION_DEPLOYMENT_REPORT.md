# Production Deployment Report — DukaanZaar Web, API & WhatsApp Worker

## 1. Build Verification

- **Next.js Production Build:** `next build` completed with exit code `0`, compiling all 28 routes:
  - Public Marketing & Download: `/`, `/features`, `/businesses`, `/pricing`, `/screenshots`, `/download`, `/help`, `/privacy`, `/terms`, `/404`
  - SSR Public Bill: `/bill/[id]`
  - Portals: `/merchant`, `/supplier`, `/admin`, `/saas`
  - Dynamic API Routes: `/api/health`, `/api/tenant`, `/api/sync/push`, `/api/sync/pull`, `/api/media/upload`, `/api/media/download`, `/api/merchant/overview`, `/api/merchant/actions`, `/api/supplier/portal`, `/api/admin/saas`, `/api/whatsapp/scheduler`, `/api/whatsapp/webhook`, `/api/ai/parse`
- **Firebase Hosting Bundle:** `scripts/build-firebase.mjs` prepared `web-admin/firebase-public` (14 static HTML pages + `_next/static` + public `downloads/app-release.apk` only; `app-release.aab` and `app-debug.apk` moved to `release-artifacts/`).
- **Routing Fixes:** Updated [next.config.mjs](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/next.config.mjs) so `/merchant`, `/supplier`, `/admin`, and `/saas` are accessible on Vercel/Node runtimes (only redirected if `DISABLE_PORTALS_ON_VERCEL=true`), and added HTTP security headers.

## 2. Target Production Topology

1. **Dynamic Next.js App + API Routes (Render / Netlify / Vercel / Node.js Runtime):**
   - Root Directory: `web-admin`
   - Build Command: `npm run build` (`prisma generate && next build`)
   - Render Blueprint: [render.yaml](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/render.yaml) (`plan: free`, `startCommand: npx next start -p $PORT -H 0.0.0.0`, `healthCheckPath: /`)
   - Netlify Config: [netlify.toml](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/netlify.toml) (`base = "web-admin"`, `@netlify/plugin-nextjs`)
   - Required Environment Variables: `DATABASE_URL`, `NEXT_PUBLIC_FIREBASE_*`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RECEIPT_TOKEN_SECRET`, `PUBLIC_ORIGIN`, `SYNC_API_SECRET`, plus either `WHATSAPP_API_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID` + `WHATSAPP_WEBHOOK_VERIFY_TOKEN` + `WHATSAPP_APP_SECRET` (Meta Cloud API) or `WHATSAPP_WORKER_URL` + `WHATSAPP_WORKER_SECRET` (Baileys Worker).
2. **Firebase Hosting & Firestore Rules (`web-admin/firebase.json`, `web-admin/firestore.rules`):**
   - Deploy static bundle & Firestore rules via `firebase deploy --only hosting,firestore:rules`.
3. **WhatsApp Persistent Worker (`whatsapp-worker/index.js`):**
   - Requires a persistent Node.js runtime (VPS, Railway, Render, or Docker container with persistent volume for `wa_auth_sessions/`).
   - Must set `WHATSAPP_WORKER_SECRET` and `NODE_ENV=production` before starting `npm start`.
   - Note: Serverless runtimes like Vercel cannot host persistent Baileys WebSocket connections.

## 3. Rollback Procedure

- **Vercel:** Promote the previous known-good deployment in Vercel Dashboard (`Deployments -> Instant Rollback`).
- **Firebase Hosting:** Run `firebase hosting:rollback` from `web-admin/`.
- **Database:** Restore pre-migration backup via `node scripts/db-backup-restore.mjs restore <backup.sql> --confirm` (see [DATABASE_MIGRATION_REPORT.md](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/DATABASE_MIGRATION_REPORT.md)).
- **Android App:** Retain `v0.1` artifacts or revert `versionCode` in `app/build.gradle` if rollback is required before Play Store promotion.

## 4. Live Deployment Status

- **Local Build & Firebase Bundle:** `COMPLETED_AND_VERIFIED` (`next build` exit `0`, 28 routes; `build-firebase.mjs` exit `0`).
- **GitHub Push / Vercel / Firebase Live Deploy:** `BLOCKED_AUTHORIZATION` (`git ls-remote origin` timed out awaiting Windows credential helper; `gh`, `vercel`, `firebase`, and `supabase` CLIs are not installed/authenticated on this workstation).
- **Supabase Live DB & WhatsApp Provider:** `BLOCKED_EXTERNAL_CREDENTIALS` (`web-admin/.env` `DATABASE_URL` targets `localhost:5432`, PostgreSQL is not running locally, Supabase Storage HTTPS timed out, and `WHATSAPP_*` env vars are unset).

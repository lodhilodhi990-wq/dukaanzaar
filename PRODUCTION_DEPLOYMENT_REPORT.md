# Production Deployment Report — DukaanZaar Web, API & WhatsApp Worker

## 1. Build Verification

- **Next.js Production Build (Netlify):** `next build` completed with exit code `0`, compiling `26` routes (`/admin` and `/saas` pages removed from Netlify):
  - Public Marketing & Download: `/`, `/features`, `/businesses`, `/pricing`, `/screenshots`, `/download`, `/help`, `/privacy`, `/terms`, `/404`
  - SSR Public Bill: `/bill/[id]`
  - Portals: `/merchant`, `/supplier`
  - Dynamic API Routes: `/api/health`, `/api/tenant`, `/api/sync/push`, `/api/sync/pull`, `/api/media/upload`, `/api/media/download`, `/api/merchant/overview`, `/api/merchant/actions`, `/api/supplier/portal`, `/api/admin/saas` (CORS allowlisted for `https://dukaanzaar.web.app`), `/api/whatsapp/scheduler` (CORS allowlisted), `/api/whatsapp/webhook`, `/api/ai/parse`
- **Firebase Hosting Super Admin SaaS Bundle:** `scripts/build-firebase.mjs` exports an isolated `output: 'export'` Next.js bundle (`web-admin/firebase-public`) containing ONLY the Super Admin SaaS Control Panel (`/`, `/admin`, `/saas`, `/404`).
- **Routing Fixes:** Removed `src/pages/admin.js` & `src/pages/saas.js` from Netlify app so `/admin` and `/saas` return `HTTP 404` on `dukaanzaar.netlify.app`, while `SaasPanel.js` calls `https://dukaanzaar.netlify.app/api/admin/saas` from Firebase Hosting (`https://dukaanzaar.web.app`).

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

- **Firebase Hosting — Super Admin SaaS Panel ONLY (`https://dukaanzaar.web.app`):** `COMPLETED_AND_VERIFIED` (deployed via `firebase deploy --only hosting,firestore:rules`; `/`, `/admin`, and `/saas` return `HTTP 200`; communicates securely via Firebase ID Token + CORS `204` (`https://dukaanzaar.web.app`) to `https://dukaanzaar.netlify.app/api/admin/saas`).
- **Netlify — Landing Pages, Shop Portal, Supplier Portal, APK & APIs (`https://dukaanzaar.netlify.app`):** `COMPLETED_AND_VERIFIED` (deploy `6b1019746d97f84403a82596`, commit `6c01ffe`; `/`, `/download`, `/merchant`, `/supplier`, `/downloads/app-release.apk` return `HTTP 200`; `/admin` and `/saas` verified `HTTP 404`; `/api/health` returns `HTTP 200` `"status":"healthy"`, `"database":"connected"`, `"storage":"configured"`).
- **Live Supabase DB & RLS (`hvunwxasinqntbmxlbmy`):** `COMPLETED_AND_VERIFIED` (3 migrations applied, `db:init` succeeded, `18` RLS policies + `tenant-media` private bucket verified, real-DB test suite `1/1 PASS`).
- **WhatsApp Provider Creds:** `BLOCKED_EXTERNAL_CREDENTIALS` (`WHATSAPP_*` env vars unset -> `"whatsapp":"unconfigured"`).

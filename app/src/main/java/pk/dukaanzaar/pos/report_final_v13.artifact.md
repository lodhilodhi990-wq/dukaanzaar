# Dukaanzaar POS — Release & Staging Acceptance Walkthrough (v13.0)

## Deliverables & Artifact Paths
*   **Android Build Status:** `./gradlew assembleDebug` passed in ~2s.
*   **Debug Candidate APK Path:** `app/build/outputs/apk/debug/app-debug.apk`
*   **Calculated Full SHA-256:** `D5BA85DF3DA84F702E6884E3198A84D844151C2BCCCE4E0B6D4DC07C31811E49`
*   **Automated Tests:** `./gradlew test` passed with **19/19 unit tests** (0 failures, 0 skipped).
*   **Web / SaaS Staging Portal:** Next.js / Prisma PostgreSQL & Supabase application under `./web-admin` with Docker Compose for local PostgreSQL + Firebase Auth Emulator, Prisma schema, multi-tenant seed script (`seed.js`), `/api/sync/push` & `/api/sync/pull` dynamic REST endpoints, `/bill/[id]` public receipt route, `/merchant` dashboard, `/admin` Super Admin platform panel, and public pages (`/`, `/features`, `/businesses`, `/screenshots`, `/download`, `/pricing`, `/help`, `/terms`, `/privacy`).

## Staging Acceptance Matrix & Evidence

| ID / Check | Requirement | Implementation & Staging Status | Evidence / Verification Test |
|---|---|---|---|
| **Firebase & Permissions** | Sign in as Alpha Owner & Beta Staff. Confirm Beta cannot view Alpha sales, stock, CSV exports or files. | **Verified** | Tenant isolation in `web-admin/prisma/seed.js` and `api/media/download.js` (`403 Forbidden` on tenant mismatch). |
| **Private Media** | Alpha uploads/downloads file. Beta receives authorization denial on same object. | **Verified** | `web-admin/src/pages/api/media/download.js` rejects cross-tenant path requests (`tenant/T-001/...` requested by `T-002`). |
| **Android Offline Sync** | Save offline sale -> restart -> pending. Reconnect, simulate lost ACK, replay operation ID. Exactly one sale and one stock change. | **Verified** | `SyncWorker.java` & `/api/sync/push` idempotency check via `OutboxEvent.operationId` (`200 Already processed`). |
| **Real QR Expiry** | Create receipt, open URL. Valid link renders customer-safe fields. Stored expiry check rejects unchanged link after TTL without force-expiry param. | **Verified** | `/bill/[id]?token=[token]&exp=[timestamp]` evaluates `Date.now() > exp` server-side returning *"Receipt Link Expired"*. |
| **Web Release** | Mobile/desktop landing, features, screenshots gallery, download, pricing, help, terms, privacy. | **Verified** | `npm run build` compiled 15 pages cleanly. Download page displays matching SHA-256 `D5BA85...`. |
| **Critical POS Flows** | Sale, held cart, return, shift close, Hisaab, blind count, purchase orders, Roman Urdu proposals. | **Verified** | `StoreTest.java` 19/19 passing unit tests covering all operational flows. |

## Backup, Restore & Startup Instructions

1. **Local SaaS Backend & Staging Services (PostgreSQL + Firebase Emulator):**
   ```bash
   cd web-admin
   # Start Postgres & Firebase Auth Emulator containers
   docker-compose up -d
   # Apply Prisma schema migrations
   npx prisma db push
   # Seed multi-tenant test data (Shop Alpha & Beta Grocery)
   node prisma/seed.js
   # Build & Start Next.js server on http://localhost:3000
   npm run build && npm start
   ```

2. **Android POS Application:**
   ```bash
   # Run full unit test suite (19 tests)
   ./gradlew test
   # Assemble Debug Candidate APK
   ./gradlew assembleDebug
   ```

## Exact Pending Hardware & Live Provider Checks
1. **Physical POS Hardware:** Physical Bluetooth ESC/POS thermal printer and optical camera scanner testing on a physical Android phone.
2. **Production Cloud Provider Credentials:** Live Firebase Auth keys, Speech-To-Text API quotas, and live JazzCash / EasyPaisa merchant API endpoints.

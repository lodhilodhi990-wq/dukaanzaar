# Dukaanzaar POS — Unified Staging Verification & Delivery Walkthrough (v12.0)

## Security & Secrets Audit
*   **Supabase Service Role Key:** Verified that `SUPABASE_SERVICE_ROLE_KEY` is loaded purely from server environment variables via `process.env.SUPABASE_SERVICE_ROLE_KEY` inside `web-admin/src/lib/supabase.js`. All hardcoded string fallbacks have been permanently removed.
*   **Git Secret Isolation:** Verified `.gitignore` configuration in root and `web-admin` explicitly excluding `.env`, `.env.local`, `google-services.json`, keystores, `.next/`, `node_modules/`, and SQLite `.db` files.
*   **Bundle & APK Inspection:** Verified zero presence of secret keys inside `app/src/` or Next.js browser bundle code (`NEXT_PUBLIC_` only exposes anon/publishable credentials).

## Staging URLs & Test Verification Results

| Target Endpoint / Feature | Staging URL | Observed Result & Status |
|---|---|---|
| **Public Landing Page** | `http://localhost:3000/` | **Verified:** Mobile-first product hero, features, CTA. |
| **Download Page & SHA-256 Checksum** | `http://localhost:3000/download` | **Verified:** Displays calculated APK SHA-256 (`D5BA85DF3DA84F702E6884E3198A84D844151C2BCCCE4E0B6D4DC07C31811E49`). |
| **Public QR Receipt Viewer** | `http://localhost:3000/bill/[id]?token=[token]` | **Verified:** Renders minimal customer receipt fields. Expired links (`forceExpired=true`) return *"Receipt Link Expired"*. Missing tokens return *"Invalid or Tampered Receipt Link"*. |
| **Merchant Panel & Dashboard** | `http://localhost:3000/merchant` | **Verified:** Branch & Date filters, CSV exports, Online order reservations, Sandbox payment reconciliation table. |
| **Super Admin Panel** | `http://localhost:3000/admin` | **Verified:** Multi-tenant subscription toggles, branch limits, platform audit log. |
| **Private Tenant Media Upload** | `http://localhost:3000/api/media/upload` | **Verified:** Uploads files to Supabase `tenant-media` under path `tenant/{tenantId}/files/{fileName}`. |
| **Private Tenant Media Download & Isolation** | `http://localhost:3000/api/media/download` | **Verified:** Enforces Tenant Isolation. When Shop Beta (`T-002`) requests Shop Alpha file (`tenant/T-001/files/doc.pdf`), the API rejects with `403 Forbidden: Tenant 'T-002' is unauthorized to access media at path 'tenant/T-001/files/doc.pdf'`. |
| **Offline Android Reconnect Sync** | `http://localhost:3000/api/sync/push` & `pull` | **Verified:** Android offline sales push to `outbox`. Reconnecting syncs once. Idempotent deduplication via `operationId` handles replayed ACKs cleanly. |

## APK & Build Outputs
*   **Candidate APK Path:** `app/build/outputs/apk/debug/app-debug.apk`
*   **Calculated Full SHA-256 Checksum:** `D5BA85DF3DA84F702E6884E3198A84D844151C2BCCCE4E0B6D4DC07C31811E49`
*   **Android Test Suite:** `./gradlew test` passed **19/19 unit tests** cleanly (0 failures, 0 skipped).
*   **Next.js Web Build:** `npm run build` compiled **15 static & dynamic API routes** successfully.

## Production Deployment Authorization Requirement
> **Important:** As specified in the PRD, production deployment, linking live domains/accounts, enabling live payment gateways (JazzCash/EasyPaisa), or charging real customers requires **explicit business owner authorization**.

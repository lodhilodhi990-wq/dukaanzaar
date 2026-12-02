# Security Audit Report — DukaanZaar POS

## 1. Authentication & Token Verification

- **Server-Side Firebase ID Token Verification:** Implemented in [web-admin/src/lib/auth.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/lib/auth.js) (`verifyFirebaseIdToken`).
  - Validates `RS256` signature against Google's official X.509 certificates (`securetoken@system.gserviceaccount.com`), `aud`, `iss`, `sub`, `iat`, and `exp` token expiration.
  - Client helper [web-admin/src/lib/apiClient.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/lib/apiClient.js) attaches `Authorization: Bearer <token>` and forces a token refresh on HTTP `401`.
  - [AuthGate.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/components/AuthGate.js) listens to both `onAuthStateChanged` and `onIdTokenChanged`.

## 2. PIN Hashing & Owner-Only Controls

- **Web/API Staff PINs:** `hashPin()` / `verifyPin()` in [auth.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/lib/auth.js) use PBKDF2-SHA256 (`100,000` iterations, 16-byte random salt) and `crypto.timingSafeEqual`.
- **Android Owner PIN & Logout Lock:** [MainActivity.java](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/app/src/main/java/pk/dukaanzaar/pos/MainActivity.java) enforces PBKDF2-SHA1 PIN checks with attempt lockout on owner-only actions and blocks `signOut()` whenever `getPendingSyncCount() > 0`.
- **RBAC Enforcement:** [merchant/actions.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/pages/api/merchant/actions.js) rejects `CASHIER` attempts on owner/manager actions (`ADD_BRANCH`, `ADD_STAFF`, `TOGGLE_STAFF`, `REVOKE_RECEIPT`, `RECONCILE_TENDER`, `RECORD_SUPPLIER_PAYMENT`) with `403`. [admin/saas.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/pages/api/admin/saas.js) restricts all endpoints to `SUPER_ADMIN`.

## 3. Public Receipt Security & HTTP Headers

- **HMAC Receipt Signing:** [receiptToken.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/lib/receiptToken.js) signs `{saleId}:{expiresAt}` via HMAC-SHA256 and verifies with `crypto.timingSafeEqual`, enforcing expiration and sale ID match. Removed the legacy `'fallbacktoken'` bypass from [bill/[id].js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/pages/bill/[id].js) and added database `sale.revoked` enforcement.
- **HTTP Security Headers:** [next.config.mjs](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/next.config.mjs) sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `X-XSS-Protection: 1; mode=block`.

## 4. Firestore Rules & Worker API Security

- **Firestore Rules:** [firestore.rules](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/firestore.rules) limits unauthenticated reads strictly to `saas_config/public`, requires `isSuperAdmin()` (`email_verified == true` + allowlisted email) for all other `saas_*` collections, and denies all unmatched paths (`allow read, write: if false`).
- **WhatsApp Worker Auth:** [whatsapp-worker/index.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/whatsapp-worker/index.js) protects all `/sessions/*` endpoints with `WHATSAPP_WORKER_SECRET` via `crypto.timingSafeEqual` and per-session rate limiting (`20 req/min`).
- **Meta Webhook Signature Verification:** [webhook.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/pages/api/whatsapp/webhook.js) verifies `X-Hub-Signature-256` when `WHATSAPP_APP_SECRET` is configured and requires `WHATSAPP_WEBHOOK_VERIFY_TOKEN` for challenge verification.

## 5. Secret Scan & `.gitignore` Audit

- **Automated Secret Scan:** Verified in `web-admin/tests/security-and-auth.test.mjs` (`4/4` passing) across `web-admin/src`, `whatsapp-worker/index.js`, and `app/src/main/java` — no hardcoded private keys, Stripe live keys, Meta tokens, or service-role JWTs found.
- **Tracked Files Check:** `git ls-files` confirmed zero `.env`, `.jks`, `.keystore`, `wa_auth_sessions`, or `google-services.json` files are tracked in git. Updated [.gitignore](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/.gitignore) and [whatsapp-worker/.gitignore](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/whatsapp-worker/.gitignore) to exclude `wa_auth_sessions/`, `web-admin/backups/`, and `.vscode/`.
- **Note on Existing Dev/Signing Config:** [app/build.gradle](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/app/build.gradle) uses `System.getenv("RELEASE_STORE_PASSWORD")` etc. with local fallback defaults for release builds, and [web-admin/src/lib/supabase.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/lib/supabase.js) reads `SUPABASE_SERVICE_ROLE_KEY` strictly on the server (never in `NEXT_PUBLIC_*`).

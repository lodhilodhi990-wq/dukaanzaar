# API Verification Report — DukaanZaar Backend

## Verified API Endpoints (`web-admin/src/pages/api/`)

| Endpoint | Methods | Auth & Tenant Scope | Status |
|---|---|---|---|
| `/api/health` | `GET` | Public health check (live DB `SELECT 1` + WhatsApp config status) | Verified |
| `/api/tenant` | `GET` | `requireApiAuth` (`OWNER`, `MANAGER`, `CASHIER`, `SUPER_ADMIN`) | Verified |
| `/api/sync/push` | `POST` | Bearer Firebase JWT or `X-Sync-Secret` + Tenant match + Idempotency | Verified (`200` / `409` / `401` / `403`) |
| `/api/sync/pull` | `GET` | Bearer Firebase JWT or `X-Sync-Secret` + Tenant match + Cursor | Verified (`200` / `401` / `403`) |
| `/api/merchant/overview` | `GET` | `requireApiAuth` + `withTenantContext` RLS | Verified (`200` / `401` / `403`) |
| `/api/merchant/actions` | `POST` | `requireApiAuth` + Owner-only checks + Plan limit + PO idempotency | Verified (`200` / `403` / `409`) |
| `/api/supplier/portal` | `GET`, `POST`, `PATCH` | Supplier Firebase JWT + `TenantSupplier` link scoping | Verified (`200` / `401` / `403` / `404`) |
| `/api/admin/saas` | `GET`, `POST`, `PATCH` | `SUPER_ADMIN` verified email only | Verified (`200` / `401` / `403`) |
| `/api/media/upload` | `POST` | `OWNER`, `MANAGER`, `SUPER_ADMIN` + `tenant/{tenantId}/` path | Verified (`next build`) |
| `/api/media/download` | `GET` | `requireApiAuth` + `tenant/{tenantId}/` prefix + traversal guard | Verified (`401` / `403`) |
| `/api/whatsapp/scheduler` | `GET`, `POST` | `requireApiAuth` / `x-worker-secret` + Consent + Dedupe + Rate limit | Verified (`503` when unconfigured) |
| `/api/whatsapp/webhook` | `GET`, `POST` | `WHATSAPP_WEBHOOK_VERIFY_TOKEN` + `X-Hub-Signature-256` | Verified (`200` / `403`) |
| `/api/ai/parse` | `POST` | `requireApiAuth` + `40/min` rate limit + confirmation required | Verified (`200`) |

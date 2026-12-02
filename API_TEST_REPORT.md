# API Test Report — DukaanZaar Web & Backend

**Test Runner:** Node.js `v24.21.0` built-in `node --test`  
**Executed Files:**
- [web-admin/tests/security-and-auth.test.mjs](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/tests/security-and-auth.test.mjs)
- [web-admin/tests/api-and-isolation.test.mjs](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/tests/api-and-isolation.test.mjs)
- [web-admin/tests/worker-logic.test.mjs](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/tests/worker-logic.test.mjs)

**Summary:** `13 tests | 13 passed | 0 failed | 0 skipped` (Note: Prisma DB layer mocked in-process for route handler isolation/logic tests because live remote PostgreSQL `DATABASE_URL` is not yet connected).

## Executed Test Cases

1. **Unauthenticated Access Rejection (`401`):** Verified across `/api/merchant/overview`, `/api/merchant/actions`, `/api/supplier/portal`, `/api/admin/saas`, `/api/sync/push`, `/api/media/download`, and `/api/whatsapp/scheduler` — PASS.
2. **Multi-Tenant Isolation (`403`):** Cross-tenant header override, cross-tenant media download, path traversal, and non-superadmin `/api/admin/saas` access rejected — PASS.
3. **RBAC & Subscription Enforcement (`403`):** `CASHIER` blocked from `ADD_STAFF`, and `SUSPENDED` shop blocked from portal APIs — PASS.
4. **Sync Push Idempotency & Conflict (`200` / `409`):** First push creates `Sale` + signed `public_bill_url`; exact replay returns `200 Already processed`; mutated payload under same `operationId` returns `409 Conflict` — PASS.
5. **WhatsApp Scheduler & Webhook:** Enforces `SKIPPED_OPT_OUT`, `SKIPPED_PAID`, `DUPLICATE_SKIPPED`, `429` hourly tenant rate limit, `503 UNCONFIGURED` when no live WhatsApp provider is set (never fakes `SENT`), and Meta webhook token verification (`200` vs `403`) — PASS.
6. **Supplier Portal Isolation:** Supplier cannot mutate another supplier's purchase order — PASS.
7. **JWT, PBKDF2 PIN, HMAC Receipt & Secret Scan:** All 4 security assertions passed — PASS.
8. **WhatsApp Worker Logic:** Session ID sanitization, timing-safe secret match, and Roman Urdu quick-entry parsing passed — PASS.

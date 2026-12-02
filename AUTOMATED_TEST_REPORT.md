# Automated Test Report — DukaanZaar POS & SaaS (v27)

## 1. Android Robolectric Unit Tests (`.\gradlew.bat testDebugUnitTest --no-daemon`)
- **`pk.dukaanzaar.pos.StoreTest`:** `23` tests, `0` failed, `0` skipped, `0` errors (`19.43s`) — covers SQLite v1→v6 & v1→v8 migrations, process-death checkout recovery, inventory rollback, pro-rata returns/refunds, duplicate return blocking, pharmacy expiry blocking, bakery ingredient recipes, restaurant KOT, tech QR variants, transfers/wastage, shift variance, Udhaar collections, and WhatsApp logging.
- **`pk.dukaanzaar.pos.SyncWorkerTest`:** `7` tests, `0` failed, `0` skipped, `0` errors (`0.347s`) — covers `/api/sync/push` normalization, production HTTPS enforcement, network/offline sync + logout lock, atomic remote pull (`PRODUCT_UPSERT`, `STOCK_ADJUSTMENT`, `SALE`, `CUSTOMER_UPSERT`), persistent `sync_cursor`, exponential backoff + `409` conflict quarantine, malformed JSON cursor protection, and Roman Urdu intent parsing (`SALE`, `EXPENSE`, `UDHAAR`, `STOCK_QUERY`, `PROFIT_QUERY`).

## 2. Web, API, Multi-Tenant Isolation, Security & E2E Tests (`node --test`)
- **`web-admin/tests/security-and-auth.test.mjs`:** `4/4` PASS (Firebase JWT verification & expiry, PBKDF2 PIN hashing, HMAC receipt verification without fallback backdoor, repository secret scan).
- **`web-admin/tests/api-and-isolation.test.mjs`:** `6/6` PASS (`401` unauthenticated rejection, cross-tenant `403` isolation, cashier RBAC & suspended shop `403`, sync push replay/409, WhatsApp opt-out/settled/dedupe/rate-limit/`503 UNCONFIGURED`, supplier PO isolation).
- **`web-admin/tests/worker-logic.test.mjs`:** `3/3` PASS (worker session sanitization, timing-safe secret check, Roman Urdu quick-entry parser).
- **`web-admin/tests/e2e-acceptance.test.mjs`:** `1/1` PASS (complete 20-step multi-tenant E2E scenario: offline sale sync, receipt token verification, duplicate retry prevention, PO create → supplier accept → goods receipt → duplicate receive `409` block, return financial adjustment, cross-tenant rejection, and `/api/ai/parse` confirmation enforcement).

**Grand Total Executed:** `44` automated tests (`30` Android + `14` Node.js/API/E2E) — **`44/44` PASSED** (route/E2E tests mock Prisma DB layer in-process because live remote Supabase `DATABASE_URL` is pending).

# Automated Test Report — DukaanZaar POS & SaaS (v27)

## 1. Android Robolectric Unit Tests (`.\gradlew.bat testDebugUnitTest --no-daemon`)
- **`pk.dukaanzaar.pos.StoreTest`:** `23` tests, `0` failed, `0` skipped, `0` errors (`19.43s`) — covers SQLite v1→v6 & v1→v8 migrations, process-death checkout recovery, inventory rollback, pro-rata returns/refunds, duplicate return blocking, pharmacy expiry blocking, bakery ingredient recipes, restaurant KOT, tech QR variants, transfers/wastage, shift variance, Udhaar collections, and WhatsApp logging.
- **`pk.dukaanzaar.pos.SyncWorkerTest`:** `7` tests, `0` failed, `0` skipped, `0` errors (`0.347s`) — covers `/api/sync/push` normalization, production HTTPS enforcement, network/offline sync + logout lock, atomic remote pull (`PRODUCT_UPSERT`, `STOCK_ADJUSTMENT`, `SALE`, `CUSTOMER_UPSERT`), persistent `sync_cursor`, exponential backoff + `409` conflict quarantine, malformed JSON cursor protection, and Roman Urdu intent parsing (`SALE`, `EXPENSE`, `UDHAAR`, `STOCK_QUERY`, `PROFIT_QUERY`).

## 2. Web, API, Multi-Tenant Isolation, Security & E2E Tests (`node --test`)
- **`web-admin/tests/security-and-auth.test.mjs`:** `4/4` PASS (Firebase JWT verification & expiry, PBKDF2 PIN hashing, HMAC receipt verification without fallback backdoor, repository secret scan).
- **`web-admin/tests/api-and-isolation.test.mjs`:** `6/6` PASS (`401` unauthenticated rejection, cross-tenant `403` isolation, cashier RBAC & suspended shop `403`, sync push replay/409, WhatsApp opt-out/settled/dedupe/rate-limit/`503 UNCONFIGURED`, supplier PO isolation).
- **`web-admin/tests/worker-logic.test.mjs`:** `3/3` PASS (worker session sanitization, timing-safe secret check, Roman Urdu quick-entry parser).
- **`web-admin/tests/e2e-acceptance.test.mjs`:** `1/1` PASS (complete 20-step multi-tenant E2E scenario: offline sale sync, receipt token verification, duplicate retry prevention, PO create → supplier accept → goods receipt → duplicate receive `409` block, return financial adjustment, cross-tenant rejection, and `/api/ai/parse` confirmation enforcement).

**Unit & Mocked Web Total Executed:** `44` tests (`30` Android + `14` Node.js mocked-Prisma/unit/E2E) — **`44/44` PASSED** (`COMPLETED_AND_VERIFIED` as unit/mocked verification; route tests mock Prisma in-process).

## 3. Real PostgreSQL Integration Suite (`npm run test:integration` -> `web-admin/tests/integration/real-db.test.mjs`)
- **Scope:** Zero-mock real Prisma test covering Super Admin onboarding/rent/status, Merchant subscription limits (`maxBranches`), product creation, atomic inventory deduction on `CREATE_SALE`, concurrent stock depletion (`Promise.all` -> `[200, 409]`), expenses, Udhaar collection, supplier PO lifecycle, duplicate `RECEIVE_PO` `409` block, payment & tender reconciliation, duplicate `/api/sync/push` prevention & payload conflict (`409`), HMAC receipt revocation via [publicBill.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/lib/publicBill.js), private media path traversal/cross-tenant `403`, and Tenant A vs Tenant B isolation.
- **Execution Status:** `COMPLETED_AND_VERIFIED` (`1/1` PASS in `46.55s` against live Supabase PostgreSQL `aws-1-ap-southeast-1.pooler.supabase.com:5432`; test records cleaned automatically in `t.after`).
- **Grand Total Automated Tests Verified:** **`45/45` PASSED** (`30/30` Android Robolectric + `14/14` Web Unit/Mocked + `1/1` Real Supabase PostgreSQL Integration Suite).

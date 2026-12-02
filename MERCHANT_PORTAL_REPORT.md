# Merchant Portal Report — DukaanZaar Web Admin

**Modified Files:** [merchant/index.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/pages/merchant/index.js), [merchant.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/pages/merchant.js), [overview.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/pages/api/merchant/overview.js), [actions.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/pages/api/merchant/actions.js)

## 1. Implemented Requirements

- Removed all hardcoded mock arrays (`EV-1001`, `ORD-501`, `Zahid Mahmood`, `Shop Alpha` demo state).
- Replaced with live authenticated PostgreSQL/Prisma API queries scoped strictly to the authenticated merchant's `tenantId`.
- Modules implemented: Live KPIs (Net Sales, Gross Profit, Expenses, Net Profit, Udhaar Due, Supplier Payables, Tender Breakdown), Sales Ledger & Receipt Link Revocation, Cash/EasyPaisa/JazzCash Tender Reconciliation, Returns/Refunds, Inventory & Product Creation (enforcing `TRIAL` 100-product limit), Branch Creation (enforcing `maxBranches`), Expenses, Customer Udhaar & WhatsApp Reminders, Supplier Linking & Purchase Orders (with partial/full receiving & duplicate receive prevention), Staff & PIN management (enforcing `maxDevices`), Search, Pagination, CSV Export, and PDF Print.

## 2. Verification Evidence

- Verified via `web-admin/tests/api-and-isolation.test.mjs`, `web-admin/tests/e2e-acceptance.test.mjs` (`14/14` pass), and `next build`.
- **Known Limitation:** Live PostgreSQL persistence awaits remote Supabase `DATABASE_URL` password & migration execution.

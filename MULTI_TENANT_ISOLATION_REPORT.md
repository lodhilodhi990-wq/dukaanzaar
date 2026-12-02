# Multi-Tenant Isolation Report — DukaanZaar POS

## 1. Isolation Architecture (Defense-in-Depth)

1. **Identity-Bound Tenant Resolution:** [requireApiAuth](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/lib/auth.js) binds `tenantId` from the verified Firebase UID / DB `User.tenantId` record. If a request specifies a conflicting `x-tenant-id` header or `tenantId` query parameter, the server returns `403 Forbidden: Cross-tenant access denied`.
2. **PostgreSQL Row-Level Security (RLS):** [withTenantContext](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/lib/prisma.js) executes `SELECT set_config('app.current_tenant_id', tenantId, true)` inside a database transaction matching the RLS policies defined in [20261202000001_rls_and_private_storage/migration.sql](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/prisma/migrations/20261202000001_rls_and_private_storage/migration.sql).
3. **Private Storage Path Isolation:**
   - [upload.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/pages/api/media/upload.js) writes strictly under `tenant/${tenantId}/${folder}/...`.
   - [download.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/pages/api/media/download.js) rejects any path not prefixed with `tenant/${tenantId}/` or containing `..` (`403 Forbidden`).
4. **Supplier Portal Scoping:** [supplier/portal.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/pages/api/supplier/portal.js) queries only `TenantSupplier` links, `PurchaseOrder`, `SupplierInvoice`, `SupplierPayment`, and `Notification` rows matching the authenticated `supplierId`. Unlinked shops and other suppliers' POs return `404`/`403`.
5. **WhatsApp Session Isolation:** [whatsapp-worker/index.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/whatsapp-worker/index.js) stores credentials in isolated per-session directories (`wa_auth_sessions/<sanitizedSessionId>`), keeping `saas_master` separate from shop sessions (`<tenantId>`).

## 2. Observed Isolation Test Results

Executed via `node --test tests/api-and-isolation.test.mjs tests/worker-logic.test.mjs`:
- Shop `T-001` owner requesting `x-tenant-id: T-002` on `/api/merchant/overview` -> **403 Forbidden** (PASS).
- Shop `T-001` owner requesting `/api/media/download?path=tenant/T-002/products/secret.png` -> **403 Forbidden** (PASS).
- Shop `T-001` owner attempting path traversal `tenant/T-001/../T-002/secret.png` -> **403 Forbidden** (PASS).
- Shop `T-001` owner requesting `/api/admin/saas` -> **403 Forbidden** (PASS).
- `SUPPLIER` attempting to update a PO belonging to another supplier -> **404 Not Found** (PASS).
- `sanitizeSessionId('../saas_master')` neutralizes traversal to `'___saas_master'` (PASS).

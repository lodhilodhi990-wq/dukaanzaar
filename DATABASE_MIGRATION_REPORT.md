# Database Migration Report — DukaanZaar POS

## 1. Schema & Migration Status

- **ORM / CLI Version:** Prisma `6.19.2` (`prisma` & `@prisma/client` aligned in [web-admin/package.json](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/package.json)).
- **Schema File:** [web-admin/prisma/schema.prisma](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/prisma/schema.prisma)
- **Schema Validation:** Verified via `node node_modules/prisma/build/index.js validate` -> `The schema at prisma\schema.prisma is valid`.
- **Client Generation:** Verified via `node node_modules/prisma/build/index.js generate` -> `Generated Prisma Client (v6.19.2) to .\node_modules\@prisma\client`.

### Migration Inventory
1. `20261128000000_init/migration.sql` — Initial tables: `Tenant`, `Branch`, `User`, `UserBranch`, `Product`, `Variant`, `OutboxEvent`.
2. `20261202000000_production_complete/migration.sql` — Production expansion adding `Tenant` plan/status/mode/limit columns, `Sale`, `SaleItem`, `Tender`, `SaleReturn`, `Expense`, `Customer`, `UdhaarLedger`, `Supplier`, `TenantSupplier`, `PurchaseOrder`, `PurchaseOrderItem`, `SupplierInvoice`, `SupplierPayment`, `Notification`, `SaasPlan`, `RentPayment`, `AuditLog`, `SupportTicket`, `WhatsAppSession`, and `WhatsAppMessageLog`.
3. `20261202000001_rls_and_private_storage/migration.sql` — Enables PostgreSQL Row-Level Security (`ROW LEVEL SECURITY`) with `tenant_isolation_policy` bound to `current_setting('app.current_tenant_id', true)` across 18 tenant-scoped tables, and configures the private `tenant-media` bucket (`public = false`, 5 MB limit) and `storage.objects` policies when Supabase `storage` schema is present.

## 2. Production Initialization vs. Demo Seeding

- **Production Bootstrap (No Demo Data):** [web-admin/prisma/init-prod.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/prisma/init-prod.js) (`npm run db:init`) idempotently upserts only `SaasPlan` rows (`MONTHLY_RENT`, `YEARLY`, `LIFETIME`).
- **Demo/Staging Seed (Guarded):** [web-admin/prisma/seed.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/prisma/seed.js) refuses to execute if `NODE_ENV === 'production'` unless `--force-demo` is explicitly passed.

## 3. Android SQLite Schema Migration (`Store.java`)

- Upgraded `Store.VERSION` from `7` to `8` in [Store.java](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/app/src/main/java/pk/dukaanzaar/pos/Store.java).
- Added non-destructive `onUpgrade` (`oldVersion < 8`) adding `retry_count`, `next_retry_at`, and `last_error` to `outbox`, plus creating `applied_remote_events` and `sync_conflicts`.

## 4. Backup & Recovery Procedure

- **PostgreSQL Utility:** [web-admin/scripts/db-backup-restore.mjs](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/scripts/db-backup-restore.mjs)
  - Backup: `node scripts/db-backup-restore.mjs backup [output-dir]` (wraps `pg_dump --no-owner --no-acl --format=plain`).
  - Restore: `node scripts/db-backup-restore.mjs restore <backup.sql> --confirm` (explicit `--confirm` guard + `ON_ERROR_STOP=1`).

## 5. Remote Execution Status

- **Live Supabase Execution (`hvunwxasinqntbmxlbmy` / `aws-1-ap-southeast-1.pooler.supabase.com:5432`):** `COMPLETED_AND_VERIFIED`
  - `npx prisma validate`: valid (`EXIT=0`).
  - `npx prisma migrate deploy`: applied all 3 migrations (`20261128000000_init`, `20261202000000_production_complete`, `20261202000001_rls_and_private_storage`), `28` public tables (`27` app tables + `_prisma_migrations`) created (`EXIT=0`).
  - `npm run db:init` (`node prisma/init-prod.js`): initialized `MONTHLY_RENT`, `YEARLY`, and `LIFETIME` `SaasPlan` rows with zero demo data (`EXISTING_TENANTS_COUNT: 0`).
  - Verified `18` PostgreSQL RLS `tenant_isolation_policy` policies (`pg_policies`) and private `tenant-media` Storage bucket (`public: false`, `file_size_limit: 5242880`).

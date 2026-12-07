# Multi-Business Shop Support & Migration Report

- **Database Schema (`20261206000000_multi_business_registry`):**
  - Additive columns on `Tenant`: `additionalCategoryIds`, `additionalBusinessTypeIds`, `businessConfig`, `idempotencyKey` (unique), `registryVersion` (`3.0.0`), `maxStaff`, `discountPkr`.
  - New `category_change_requests` (`CategoryChangeRequest`) table with PostgreSQL RLS policy `tenant_isolation_category_change_requests`.
- **Unified Resolution (`resolveMultiBusinessConfig`):**
  - Combines primary + secondary business types and categories into deduplicated `enabledModules`, `supportedUnits`, and `legacyMode` without duplicating tenants or subscriptions.
- **Android Sync (`/api/auth/verify` + `MainActivity.java`):**
  - Android receives `businessCategoryId`, `businessTypeId`, `additionalCategoryIds`, `additionalBusinessTypeIds`, `enabledModules`, and `registryVersion` upon verified Gmail sign-in.
- **Backward Compatibility:** Existing shops retain `Tenant.id`, `User`, `Product`, `Variant`, `Sale`, and `Customer` records untouched.

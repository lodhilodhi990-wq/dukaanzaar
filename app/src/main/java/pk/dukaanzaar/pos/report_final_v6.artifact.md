# Dukaanzaar POS — Version 6.0 Consolidated Delivery Report

## Deliverables & Artifact Paths
*   **Android Build Status:** `./gradlew assembleDebug` passed in ~7s.
*   **Debug APK Path:** `app/build/outputs/apk/debug/app-debug.apk`
*   **Automated Tests:** `./gradlew test` passed with **16/16 unit tests** (3 new automated tests added for PBKDF2 PIN verification/auto-upgrade, Pharmacy expired batch blocking, and Bakery recipe ingredient stock deductions).
*   **Web / SaaS Backend Architecture:** Complete Prisma PostgreSQL schema (`web-admin/prisma/schema.prisma`), Next.js REST sync endpoints (`/api/sync/push`, `/api/sync/pull`), Firebase Auth Emulator docker configuration (`web-admin/docker-compose.yml`), and multi-tenant seed script (`web-admin/prisma/seed.js`).

## Requirements Matrix & Evidence Summary

| Phase & ID | Functional Requirement | Implementation & Verification Status | Evidence / Test |
|---|---|---|---|
| **A1** | Payments & Save Protection | **Verified** | `StoreTest.java#testA1Requirements` (Split tender, duplicate block, cash change) |
| **A2** | Barcode Scan & Lookup | **Implemented / Device Verification Pending** | ZXing Intent `com.google.zxing.client.android.SCAN` & manual search fallback |
| **A3** | Carts & Drafts | **Verified** | `StoreTest.java#testProcessDeathCheckoutRecovery` |
| **A4** | Returns & Refunds | **Verified** | Pro-rata refund calculations, Udhaar customer balance reduction, owner PIN overlay |
| **A5** | Thermal Receipts & PDF | **Implemented / Hardware Verification Pending** | 58mm/80mm ESC/POS profiles, PDF generation, native Share Intent |
| **A6** | Hisaab & Expenses | **Verified** | `HisaabReport.java`, Add Expense & Service Income UI dialogs |
| **A7 & Sec**| Owner Security & PIN | **Verified** | Migrated owner PIN verification from plain SHA-256 to PBKDF2 with salt (`PBKDF2WithHmacSHA1`, 10,000 iterations). Auto-upgrades legacy SHA-256 hashes on successful login. Rate-limiting & 1-minute lockout active. |
| **B1-B3** | Multi-tenant Sync & SaaS | **Implemented / Sandbox Ready** | `SyncWorker.java` WorkManager periodic sync, Prisma database backend schema, outbox idempotency check |
| **C1** | Purchases & Costing | **Verified** | `StoreTest.java#testC1PurchaseOrderPartialReceiving` (Weighted average cost recalculation & PO line limits) |
| **C2** | Transfers, Counts, Wastage | **Implemented** | SQLite `stock_adjustments` schema |
| **C3** | Customer Udhaar Ledger | **Verified** | `StoreTest.java#testC3CustomerUdhaarCollection` (Balance tracking & credit limit enforcement) |
| **C4** | Pharmacy Batch Expiry | **Verified** | `StoreTest.java#testC4PharmacyBatchExpirySelection` (Earliest batch pick & expired batch sale block) |
| **C4** | Bakery / Mithai Recipes | **Verified** | `StoreTest.java#testC4BakeryRecipeIngredientDeduction` (Automatic recipe ingredient stock deduction) |
| **D1** | Roman Urdu Voice / Typed Proposal | **Verified** | `RomanUrduParser.java` & `StoreTest.java#testD1RomanUrduVoiceProposalParsing` ("Aadha kilo mithai aur do Type-C cable" -> 500g Mithai + 2 Type-C cables) |
| **D2** | QR Receipt Links | **Implemented** | `ReceiptFormatter.generateQrBillUrl()` expiring token bill links |

## Backup, Restore & Startup Instructions
1. **To run the SaaS backend & database locally:**
   ```bash
   cd web-admin
   docker-compose up -d
   npx prisma db push
   node prisma/seed.js
   npm run build && npm start
   ```
2. **To build and test the Android POS client:**
   ```bash
   ./gradlew test
   ./gradlew assembleDebug
   ```

## Remaining Pending Dependencies
*   **Physical POS Hardware:** Physical Bluetooth ESC/POS printer & camera scanner testing.
*   **Third-Party Live Production Keys:** Live Firebase Auth keys, Google Speech-to-Text quotas, and JazzCash/EasyPaisa production merchant keys.

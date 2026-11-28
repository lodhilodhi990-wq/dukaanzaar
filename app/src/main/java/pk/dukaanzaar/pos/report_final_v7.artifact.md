# Dukaanzaar POS — Master Implementation & Handover Walkthrough

## Deliverables & Artifact Paths
*   **Android Build Status:** `./gradlew assembleDebug` passed in ~6s.
*   **Debug APK Path:** `app/build/outputs/apk/debug/app-debug.apk`
*   **Automated Tests:** `./gradlew test` passed with **16/16 unit tests** (0 failures, 0 skipped).
*   **Web / SaaS Backend Architecture:** Next.js / Prisma PostgreSQL server under `./web-admin` with Docker Compose for local PostgreSQL + Firebase Auth Emulator, Prisma schema, seed script for multi-tenant isolation testing, dynamic `/api/sync/push` & `/api/sync/pull` REST endpoints, `/bill/[id]` public receipt route, and `/merchant` dashboard.

## Requirements Status Matrix & Evidence

| ID | PRD Requirement | Implementation & Verification Status | Evidence / Verification Test |
|---|---|---|---|
| **A1** | Payments & Save Protection | **Verified** | `StoreTest.java#testA1Requirements` (Split tender, idempotency lock, cash change) |
| **A2** | Barcode Scan & Lookup | **Implemented / Device Verification Pending** | Optical scanner intent (`com.google.zxing.client.android.SCAN`) with manual lookup fallback |
| **A3** | Carts & Drafts | **Verified** | `StoreTest.java#testProcessDeathCheckoutRecovery` |
| **A4** | Returns & Refunds | **Verified** | Pro-rata refund calculations, Udhaar customer balance reduction, owner PIN overlay |
| **A5** | Thermal Receipts & PDF | **Implemented / Hardware Verification Pending** | 58mm/80mm ESC/POS profiles, PDF generation, native Share Intent |
| **A6** | Hisaab & Expenses | **Verified** | `HisaabReport.java`, Add Expense & Service Income UI dialogs |
| **A7 & Sec**| Owner Security & PIN | **Verified** | PBKDF2 slow hash (`PBKDF2WithHmacSHA1`, 10,000 iterations) with salt. Auto-upgrades legacy SHA-256 hashes on successful login. 5-attempt rate-limiting lockout active. |
| **B1-B2** | Identity, Tenant Isolation & Admin Panel | **Implemented / Local Sandbox Ready** | Prisma schema for Tenant/Branch/User isolation, Next.js Admin & Merchant dashboard (`/merchant`), `seed.js` for isolated test shops (`Shop Alpha` & `Beta Grocery`). |
| **B3** | Outbox & Reconnect Sync | **Verified** | `SyncWorker.java` WorkManager periodic sync, push (`/api/sync/push`) and cursor-based pull (`/api/sync/pull`). Idempotency handled via `OutboxEvent.operationId`. |
| **C1** | Purchases & Costing | **Verified** | `StoreTest.java#testC1PurchaseOrderPartialReceiving` (Weighted average cost recalculation & PO line limits) |
| **C2** | Transfers, Counts, Wastage | **Implemented** | SQLite `stock_adjustments` schema |
| **C3** | Customer Udhaar Ledger | **Verified** | `StoreTest.java#testC3CustomerUdhaarCollection` (Balance tracking & credit limit enforcement) |
| **C4** | Pharmacy Batch Expiry | **Verified** | `StoreTest.java#testC4PharmacyBatchExpirySelection` (Earliest batch pick & expired batch sale block) |
| **C4** | Bakery / Mithai Recipes | **Verified** | `StoreTest.java#testC4BakeryRecipeIngredientDeduction` (Automatic recipe ingredient stock deduction) |
| **D1** | Roman Urdu Voice / Typed Proposal | **Verified** | `RomanUrduParser.java` & `StoreTest.java#testD1RomanUrduVoiceProposalParsing` ("Aadha kilo mithai aur do Type-C cable" -> 500g Mithai + 2 Type-C cables) |
| **D2** | Expiring QR Receipt Links | **Implemented / Verified** | `ReceiptFormatter.generateQrBillUrl()` expiring token bill links. Next.js public route `/bill/[id]` with server-enforced expiry & tampered token validation. |
| **D3** | Merchant Panel & Owner Dashboard | **Implemented / Sandbox Ready** | `/merchant` Next.js dashboard with branch/date range filters, CSV export, online order reservations, and payment sandbox reconciliation table. |

## Backup, Restore & Startup Instructions

1. **Local SaaS Backend & Database (PostgreSQL + Firebase Emulator):**
   ```bash
   cd web-admin
   # Start Postgres & Firebase Auth Emulator containers
   docker-compose up -d
   # Apply Prisma schema migrations
   npx prisma db push
   # Seed multi-tenant test data (Shop Alpha & Beta Grocery)
   node prisma/seed.js
   # Build & Start Next.js admin portal on http://localhost:3000
   npm run build && npm start
   ```

2. **Android POS Application:**
   ```bash
   # Run full unit test suite (16 tests)
   ./gradlew test
   # Assemble Debug APK
   ./gradlew assembleDebug
   ```

## Exact Pending Hardware & Live Provider Checks
1. **Physical POS Hardware:** Physical Bluetooth ESC/POS thermal printer and optical camera scanner testing on a physical Android phone.
2. **Production Cloud Provider Credentials:** Live Firebase Auth keys, Speech-To-Text API quotas, and live JazzCash / EasyPaisa merchant API endpoints.

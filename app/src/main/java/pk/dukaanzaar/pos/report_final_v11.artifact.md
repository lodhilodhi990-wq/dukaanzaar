# Dukaanzaar POS — Unified Production Implementation & Handover Walkthrough (v11.0)

## Deliverables & Artifact Paths
*   **Android Build Status:** `./gradlew assembleDebug` passed in ~5s.
*   **Debug APK Path:** `app/build/outputs/apk/debug/app-debug.apk`
*   **Automated Tests:** `./gradlew test` passed with **19/19 unit tests** (0 failures, 0 skipped).
*   **Web / SaaS Production Portal:** Next.js / Prisma PostgreSQL & Supabase application under `./web-admin` with Docker Compose for local PostgreSQL + Firebase Auth Emulator, Prisma schema, multi-tenant seed script, `/api/sync/push` & `/api/sync/pull` dynamic REST endpoints, `/bill/[id]` public receipt route, `/merchant` dashboard, `/admin` Super Admin platform panel, and full mobile-first public website pages (`/`, `/features`, `/businesses`, `/screenshots`, `/download`, `/pricing`, `/help`, `/terms`, `/privacy`).
*   **Supabase Client Setup:** `@supabase/supabase-js` integrated into `web-admin/src/lib/supabase.js` using the provided Supabase URL (`https://hvunwxasinqntbmxlbmy.supabase.co`) and service role / anon keys in `web-admin/.env`.

## Requirements Status Matrix & Evidence

| ID | PRD Requirement | Implementation & Verification Status | Evidence / Verification Test |
|---|---|---|---|
| **A1** | Payments & Save Protection | **Verified** | `StoreTest.java#testA1Requirements` (Split tender, idempotency lock, cash change) |
| **A2** | Barcode Scan & Lookup | **Implemented / Device Verification Pending** | Optical scanner intent (`com.google.zxing.client.android.SCAN`) with manual lookup fallback |
| **A3** | Carts & Drafts | **Verified** | `StoreTest.java#testProcessDeathCheckoutRecovery` |
| **A4** | Returns & Refunds | **Verified** | Pro-rata refund calculations, Udhaar customer balance reduction, owner PIN overlay |
| **A5** | Thermal Receipts & PDF | **Implemented / Hardware Verification Pending** | 58mm/80mm ESC/POS profiles, PDF generation, native Share Intent |
| **A6** | Hisaab & Expenses | **Verified** | `HisaabReport.java`, Add Expense & Service Income UI dialogs |
| **A7 & Sec**| Owner Security & PIN | **Verified** | PBKDF2 slow hash (`PBKDF2WithHmacSHA1`, 10,000 iterations) with salt & auto-upgrade from legacy SHA-256. Searchable role-aware drawer navigation & persistent 1-min lockout active. |
| **B1-B2** | Identity, Tenant Isolation & Admin Panel | **Implemented / Sandbox & Supabase Connected** | Prisma schema & Supabase client for Tenant/Branch/User isolation, Next.js Admin (`/admin`) & Merchant dashboard (`/merchant`), `seed.js` for isolated test shops (`Shop Alpha` & `Beta Grocery`). |
| **B3** | Outbox & Reconnect Sync | **Verified** | `SyncWorker.java` WorkManager periodic sync, push (`/api/sync/push`) and cursor-based pull (`/api/sync/pull`). Idempotency handled via `OutboxEvent.operationId`. |
| **C1** | Purchases & Costing | **Verified** | `StoreTest.java#testC1PurchaseOrderPartialReceiving` (Weighted average cost recalculation & PO line limits) |
| **C2** | Transfers, Counts, Wastage | **Verified** | `StoreTest.java#testTransfersAndWastage` (Dispatch reduces origin, receive increases destination, wastage deducts stock) |
| **C3** | Customer Udhaar Ledger | **Verified** | `StoreTest.java#testC3CustomerUdhaarCollection` (Balance tracking & credit limit enforcement) |
| **C4a** | Pharmacy Batch Expiry | **Verified** | `StoreTest.java#testC4PharmacyBatchExpirySelection` (Earliest batch pick & expired batch sale block) |
| **C4b** | Bakery / Mithai Recipes | **Verified** | `StoreTest.java#testC4BakeryRecipeIngredientDeduction` (Automatic recipe ingredient stock deduction) |
| **C4c** | Restaurant KOT & Online Orders | **Verified** | `StoreTest.java#testRestaurantKotAndOnlineOrders` (KOT generation leaves stock/payment unchanged; online order stock reservation & fulfillment) |
| **C4d** | Shift & Handover Variance | **Verified** | `StoreTest.java#testShiftHandoverAndVariance` (Cash float, sales tally, closing cash count & variance tracking) |
| **D1** | Roman Urdu Voice / Typed & Photo Proposal | **Verified** | `RomanUrduParser.java` & `StoreTest.java#testD1RomanUrduVoiceProposalParsing` ("Aadha kilo mithai aur do Type-C cable" -> 500g Mithai + 2 Type-C cables); Photo/OCR Entry dialog in `MainActivity.java`. |
| **D2** | Expiring QR Receipt Links | **Implemented / Verified** | `ReceiptFormatter.generateQrBillUrl()` expiring token bill links. Next.js public route `/bill/[id]` with server-enforced expiry & tampered token validation. |
| **D3** | Merchant Panel & Owner Dashboard | **Implemented / Sandbox Ready** | `/merchant` Next.js dashboard with branch/date range filters, CSV export, online order reservations, and payment sandbox reconciliation table. |

## Web Landing Pages & SaaS Routes
- **`/`**: Mobile-first landing page with product introduction, primary "Download Android App" CTA, and benefits grid.
- **`/features`**: Detailed breakdown of offline billing, split payments, thermal receipts, Hisaab, and security.
- **`/businesses`**: Sections for Kiryana, Mobile Accessories, Easyload, Garments, Pharmacy, Bakery, Restaurant, Wholesale, Hardware.
- **`/screenshots`**: Responsive app gallery with previews and captions.
- **`/download`**: Signed release candidate APK details, size, SHA-256 checksum, minimum Android version (API 24+), and direct download link.
- **`/pricing`**: Free Pilot vs Pro SaaS subscription tiers.
- **`/help`, `/terms`, `/privacy`**: FAQs, Terms of Service, and plain-language Privacy Policy.
- **`/merchant`**: Merchant Panel & Owner Dashboard with branch/date filters, CSV export, online order reservations, and payment sandbox reconciliation.
- **`/admin`**: Super Admin Platform Panel for tenant management, subscription toggles, and platform audit logs.
- **`/bill/[id]`**: Server-validated public QR receipt viewer with 7-day token expiration and tampered token protection.

## Supabase & Firebase Integration
* **Supabase Project URL:** `https://hvunwxasinqntbmxlbmy.supabase.co`
* **JWKS Endpoint:** `https://hvunwxasinqntbmxlbmy.supabase.co/auth/v1/.well-known/jwks.json`
* **Firebase Web Project:** `dukaanzaar` (`287362827048`)
* **Android Application Package:** `pk.dukaanzaar.pos` (`app/google-services.json`)

## Backup, Restore & Startup Instructions

1. **Local SaaS Backend & Database (PostgreSQL / Supabase + Firebase Emulator):**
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
   # Run full unit test suite (19 tests)
   ./gradlew test
   # Assemble Debug APK
   ./gradlew assembleDebug
   ```

## Exact Pending Hardware & Live Provider Checks
1. **Physical POS Hardware:** Physical Bluetooth ESC/POS thermal printer and optical camera scanner testing on a physical Android phone.
2. **Production Cloud Provider Credentials:** Live Speech-To-Text API quotas, and live JazzCash / EasyPaisa merchant API endpoints.

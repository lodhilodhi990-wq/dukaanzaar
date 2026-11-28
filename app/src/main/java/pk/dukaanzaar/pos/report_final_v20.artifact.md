# Dukaanzaar POS — Shop Branding & Settings Enhancement Walkthrough (v20.0)

## Deliverables & Artifact Paths
*   **Android Branded Build Status:** `./gradlew assembleDebug` passed in ~4s.
*   **Branded Candidate APK Path:** `app/build/outputs/apk/debug/app-debug.apk`
*   **Calculated Full SHA-256 Checksum:** `C5D3D5E50D237D0C49174FFC529835E7732BA5B36D66A1C458E7EC6E72119B7C`
*   **Automated Test Suite:** `./gradlew test` passed with **19/19 unit tests** (0 failures, 0 skipped).
*   **Web / SaaS Staging Portal:** Next.js / Prisma PostgreSQL & Supabase application under `./web-admin` with Docker Compose for local PostgreSQL + Firebase Auth Emulator, Prisma schema, multi-tenant seed script (`seed.js`), `/api/sync/push` & `/api/sync/pull` dynamic REST endpoints, `/bill/[id]` public receipt route, `/merchant` dashboard, `/admin` Super Admin platform panel, and public pages (`/`, `/features`, `/businesses`, `/screenshots`, `/download`, `/pricing`, `/help`, `/terms`, `/privacy`).

## Shop Branding & Settings Feature Matrix

| Feature Area | PRD Requirement | Implementation & Verification Status |
|---|---|---|
| **Shop Profile Settings** | Allow owners to edit shop display name, owner name, branch name, complete address, contact, WhatsApp, email, receipt footer, and return/warranty terms. | **Verified:** Built `showShopProfileDialog()` storing values in `settings` DB table. Validates inputs, saves offline, and persists across restarts. |
| **Shop Branding & Fallback** | Show configured shop name on Home and Drawer header. Default to "Dukaanzaar POS" fallback. | **Verified:** Home & Drawer dynamically load `shop_display_name` with `"Dukaanzaar POS"` fallback. |
| **Receipt Setup & Live Preview** | Provide Receipt Setup page with 58mm/80mm widths, header/footer toggles (owner name, contact, terms), and live monospace receipt preview. | **Verified:** Built `showReceiptSetupDialog()` with live receipt preview. Toggles control receipt header/footer layout. |
| **Branded Thermal & In-App Receipts** | Include shop name, branch address, contact, receipt #, date/time, line items, total, cash received & change, return terms, and footer in new receipts. Preserve original snapshot text on old reprints. | **Verified:** Updated `Store.java` `save()` receipt generator. New receipts format complete shop details; reprinting historical sales preserves original snapshot. |
| **Permission Security** | Cashiers cannot edit protected shop settings or receipt configurations. | **Verified:** Opening Shop Profile or Receipt Setup prompts for Owner PIN authentication (`promptOwnerPin`). |

## Backup, Restore & Startup Instructions

1. **Local SaaS Backend & Staging Services (PostgreSQL + Firebase Emulator):**
   ```bash
   cd web-admin
   # Start Postgres & Firebase Auth Emulator containers
   docker-compose up -d
   # Apply Prisma schema migrations
   npx prisma db push
   # Seed multi-tenant test data (Shop Alpha & Beta Grocery)
   node prisma/seed.js
   # Build & Start Next.js server on http://localhost:3000
   npm run build && npm start
   ```

2. **Android POS Application:**
   ```bash
   # Run full unit test suite (19 tests)
   ./gradlew test
   # Assemble Branded Candidate APK
   ./gradlew assembleDebug
   ```

## Exact Pending Hardware & Live Provider Checks
1. **Physical POS Hardware:** Physical Bluetooth ESC/POS thermal printer and optical camera scanner testing on a physical Android phone.
2. **Production Cloud Provider Credentials:** Live Firebase Auth keys, Speech-To-Text API quotas, and live JazzCash / EasyPaisa merchant API endpoints.

# Google Play Store Publishing Guide — DukaanZaar POS

## 1. Release App Bundle (`.aab`)
- **Package Name (`applicationId`):** `pk.dukaanzaar.pos`
- **Target SDK:** `35` (Android 15) • **Min SDK:** `24`
- **Signed AAB Path:** `app/build/outputs/bundle/release/app-release.aab`
- **Signed APK Path (Direct Download):** `app/build/outputs/apk/release/app-release.apk`

## 2. Required Public URLs (Live on `dukaanzaarr.vercel.app`)
- **Privacy Policy URL:** `https://dukaanzaarr.vercel.app/privacy`
- **Account Deletion URL (Data Safety):** `https://dukaanzaarr.vercel.app/delete-account`
- **Data Safety Disclosure URL:** `https://dukaanzaarr.vercel.app/data-safety`
- **Terms of Service URL:** `https://dukaanzaarr.vercel.app/terms`
- **Developer Contact Email:** `umarhayatlodhi25@gmail.com`

## 3. Store Listing Copy (Ready to Paste in Play Console)
- **App Name (30 chars max):** `DukaanZaar POS - Shop Billing`
- **Short Description (80 chars max):** `Fast offline-first POS billing, Udhaar khata, inventory & 58/80mm receipt print.`
- **Category:** `Business`
- **Full Description:**
  DukaanZaar POS is an offline-first Point of Sale (POS), inventory, and digital Udhaar/Khata app built for retail stores, mobile & electronics shops, pharmacies, grocery/kiryana, restaurants, and service businesses.

  Key Features:
  - 100% Offline Billing with automatic cloud synchronization when internet returns
  - Roman Urdu & English smart product search and voice/AI stock entry
  - 58mm & 80mm Bluetooth thermal receipt printing + built-in QR & Barcode camera scanner
  - Customer Udhaar / Khata ledger, Loyalty Points, and Tax/GST receipts
  - Repair Job Cards, Restaurant KOT/Tables, Expiry & Dead-Stock alerts, and Return/Exchange tracking
  - Multi-branch support & Web POS portal access (`https://dukaanzaarr.vercel.app/pos`)

## 4. Play Console App Content Declarations
- **Ads:** No, my app does not contain ads.
- **App Access (For Google Reviewer Testing):** Provide a test account (`demo@dukaanzaar.pk` / `Demo@12345`) under *App access -> All or some functionality is restricted* so Google Play reviewers can sign in and test all POS screens immediately!
- **Data Safety Answers:**
  - Collects data? **Yes** (Email, Name, Shop transactions)
  - Encrypted in transit? **Yes** (TLS/HTTPS)
  - Users can request data deletion? **Yes** → `https://dukaanzaarr.vercel.app/delete-account`
  - Shared with third parties? **No** (Not sold or shared for ads)

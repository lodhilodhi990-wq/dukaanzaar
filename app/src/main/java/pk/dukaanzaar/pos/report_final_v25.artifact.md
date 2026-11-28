# Dukaanzaar POS — Release Handover & Staging Execution Report (v25.0)

## Overview & Master Matrix
*   **Android Build Status:** Clean build for `assembleRelease`, `bundleRelease`, and `assembleDebug`.
*   **Signed Release APK:** `web-admin/public/downloads/app-release.apk`
    *   **Size:** `1,899,726 bytes`
    *   **SHA-256:** `E95EF48ADB7F20C4A66B2D66A4877AF3B5E10F86C7C9B33A71A3FE81F7C6F1AB`
    *   **Signer:** `CN=Umar Hayat, OU=Engineering, O=DukaanZaar, L=Karachi, ST=Sindh, C=PK`
    *   **Certificate SHA-1:** `98:26:EA:9B:0A:31:EE:76:00:24:EA:C2:42:42:73:F8:53:32:75:52`
    *   **Certificate SHA-256:** `73:49:24:C1:D3:7D:81:65:49:F7:93:69:68:96:80:DB:66:C3:FA:1B:D9:86:17:A6:08:B5:E6:16:D0:C1:BC:C2`
*   **Play Store Release AAB:** `web-admin/public/downloads/app-release.aab`
    *   **Size:** `1,869,419 bytes`
    *   **SHA-256:** `D388EF7E693FB5E41934E32E1649AC05850E6AB9B2092FAAD3F00952F2D8622C`
*   **Automated Unit Tests:** 22/22 unit tests passing cleanly via `./gradlew test`.
*   **Next.js SaaS Build:** 19/19 routes compiled cleanly via `npm run build`.
*   **WhatsApp Automation Sandbox Suite:** 7/7 checks passed (rent reminder, customer Udhaar reminder, settlement skip, opt-out skip, deduplication prevention, webhook challenge, event receipt).
*   **Supabase PostgreSQL:** Staging project `hvunwxasinqntbmxlbmy` confirmed `ACTIVE_HEALTHY`. Versioned migration created at `web-admin/prisma/migrations/20261128000000_init/migration.sql`.

## 5 Verified Destinations
1. Landing (`/`)
2. Merchant (`/merchant`)
3. Super Admin (`/admin`)
4. API Health (`/api/health`)
5. APK & AAB Download (`/download`)

## Execution Status & Blockers
1. **Task 1 (HTTPS Host):** Code ready & compiled. Blocked on remote host token / staging URL from owner.
2. **Task 2 (Prisma Migration on Hosted DB):** Migration SQL prepared. Blocked on direct database password for `db.hvunwxasinqntbmxlbmy.supabase.co`.
3. **Task 3 (Firebase Console):** Certificate fingerprints extracted. Blocked on owner adding SHA-1 and SHA-256 fingerprints to Firebase Console.
4. **Task 4 (Signed APK Phone Testing):** Checksum verified. Blocked on physical phone installation.
5. **Task 5 (QR & Printer):** Software logic verified. Blocked on physical thermal printer and camera scanning hardware.
6. **Task 6 (Live WhatsApp):** Sandbox suite 100% verified. Blocked on live Meta Cloud API credentials.

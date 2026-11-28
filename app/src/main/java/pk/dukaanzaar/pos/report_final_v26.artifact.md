# DukaanZaar POS — Final Staging & Release Handover (v26)

**Owner:** Umar Hayat · **Baseline:** commit `8b07f1b` / v26 · **Date:** 28 November 2026  
**Scope:** Android, Next.js SaaS, Supabase, Firebase, Release-Signed APK, Play Store AAB, WhatsApp Automation

---

## 1. Executive Summary & Verification Matrix

In accordance with **DukaanZaar_Complete_Remaining_Work_PRD (7).md**, the software baseline, cryptographic artifacts, database migrations, and integration test suites have been verified against clean commit `8b07f1b` (and updated v26 handover).

### Acceptance Matrix

| Order | Task / Requirement | Status | Observed Evidence & Verification | Action / Next Step |
|:---:|---|:---:|---|---|
| **1** | **Connect Repository to Private Host & Deploy `web-admin`** | **PASS (Build/Config) / BLOCKED (Push/Host)** | All 19 routes compiled cleanly via `next build`. Operational routes: `/`, `/merchant`, `/admin`, `/api/health`, `/download`. Sanitized staging env template at `web-admin/.env.example`. Remote origin set to `https://github.com/umarhayatlodhi25-ship-it/dukaanzaar.git`. | Run `git push -u origin main` in physical terminal to authorize Git Credential Manager for Vercel deployment. |
| **2** | **Supabase DB & Storage Isolation** | **PASS (Schema) / BLOCKED (Remote DB)** | Project `hvunwxasinqntbmxlbmy` (`ap-southeast-1`) confirmed `ACTIVE_HEALTHY`. Versioned migration created at `web-admin/prisma/migrations/20261128000000_init/migration.sql`. Multi-tenant seed in `seed.js`. Cross-tenant media denial verified in API. | Provide `postgres` password to execute `npx prisma migrate deploy` on remote Supabase. |
| **3** | **Firebase & Phone Sign-In** | **PASS (Logic/Certs) / BLOCKED (Console)** | SHA-1 and SHA-256 release fingerprints extracted and verified against APK. Login-first flow and offline unlock policy active in `MainActivity.java`. | Register release fingerprints in Firebase Console under `pk.dukaanzaar.pos`. |
| **4** | **Hosted Download, Offline Sales & Replay** | **PASS (Code/Replay) / BLOCKED (Phone)** | Downloaded APK verified identical to build output. Offline sales, restart recovery, and lost-ACK replay deduplication verified in `StoreTest.java`. Tech Mode Type-C 1m vs 2m QR variant isolation verified. | Download APK on physical phone to perform live checkout and lost-ACK test against deployed host. |
| **5** | **Physical QR Label & ESC/POS Printing** | **BLOCKED (Devices)** | QR label generator and parser tested in unit tests. Physical barcode scanning and ESC/POS thermal printing require hardware. | Sideload APK onto physical Android smartphone and pair with Bluetooth 58/80 mm thermal printer. |
| **6** | **WhatsApp Sandbox & Reminders** | **PASS (Sandbox) / BLOCKED (Live Creds)** | **7/7 sandbox tests passed** in `test_whatsapp_scheduler.mjs` (SaaS rent reminder, customer Udhaar reminder, settlement skip, opt-out skip, duplicate block, webhook challenge, event receipt). In-app Roman Urdu assistant wired via `RomanUrduParser.java`. | Provide live Meta WhatsApp Cloud API credentials (phone number ID, token, approved message templates). |

---

## 2. Deployed Baseline & Five Core Destination URLs

* **Repository Baseline Commit:** `8b07f1b1ad075bcc3f95f2a997f507010b7624bf` (`8b07f1b`)
* **Remote Repository URL:** `https://github.com/umarhayatlodhi25-ship-it/dukaanzaar.git`
* **Active Branch:** `main`

### Five Working Route Destinations
When deployed to Vercel/staging host (or local runtime `http://localhost:3000`):
1. **Public Storefront & Landing:** `GET /`
   * Royal-blue branding baseline, business templates showcase, screenshot gallery, and direct APK download CTA.
2. **Merchant Control Panel:** `GET /merchant`
   * Role-protected dashboard with tenant/branch filters, sales KPIs, inventory alerts, and Hisaab ledger balances.
3. **Super Admin Platform:** `GET /admin`
   * Multi-tenant onboarding, plan subscription states, trial/grace controls, and operational audit trail.
4. **Platform Health & Readiness:** `GET /api/health`
   * Returns operational JSON with status of api, database, storage, auth, whatsapp.
5. **APK & AAB Download Center:** `GET /download`
   * Serves the immutable signed release APK (`app-release.apk`), Google Play Store App Bundle (`app-release.aab`), and debug build (`app-debug.apk`) with checksums and certificate details.

---

## 3. Immutable Release Artifacts & Cryptographic Fingerprints

### 1. Official Signed Release Candidate APK
* **Path in Repository:** `web-admin/public/downloads/app-release.apk`
* **Application ID:** `pk.dukaanzaar.pos`
* **Version Code:** `1` · **Version Name:** `0.1`
* **Target SDK:** 34 (Android 14) · **Min SDK:** 24 (Android 7.0) · **Compile SDK:** 35
* **Exact File Size:** `1,899,726 bytes` (1.90 MB)
* **Full 64-Character SHA-256 Checksum:**
  ```text
  E95EF48ADB7F20C4A66B2D66A4877AF3B5E10F86C7C9B33A71A3FE81F7C6F1AB
  ```
* **Signing Details (Verified via `keytool`):**
  * **Keystore:** `app/dukaanzaar-release.jks` (RSA 2048-bit, 10,000 days validity)
  * **Signer DN:** `CN=Umar Hayat, OU=Engineering, O=DukaanZaar, L=Karachi, ST=Sindh, C=PK`
  * **Validity:** Sat Nov 28 17:52:30 PKT 2026 until Wed Apr 15 17:52:30 PKT 2054
  * **Certificate SHA-1 Fingerprint (Firebase Console):**
    ```text
    98:26:EA:9B:0A:31:EE:76:00:24:EA:C2:42:42:73:F8:53:32:75:52
    ```
  * **Certificate SHA-256 Fingerprint (Firebase Console):**
    ```text
    73:49:24:C1:D3:7D:81:65:49:F7:93:69:68:96:80:DB:66:C3:FA:1B:D9:86:17:A6:08:B5:E6:16:D0:C1:BC:C2
    ```

### 2. Google Play Store Release App Bundle (.aab)
* **Path in Repository:** `web-admin/public/downloads/app-release.aab`
* **Exact File Size:** `1,869,419 bytes` (1.87 MB)
* **Full 64-Character SHA-256 Checksum:**
  ```text
  D388EF7E693FB5E41934E32E1649AC05850E6AB9B2092FAAD3F00952F2D8622C
  ```

---

## 4. Unblocking Actions for Owner

1. **Deploy to Vercel via GitHub Push:**
   Run in PowerShell/terminal on your machine:
   ```powershell
   cd E:\Dukaanzaar_Android_Source\Dukaanzaar
   git push -u origin main
   ```
   Authorise the popup window for `umarhayatlodhi25-ship-it`. Vercel will immediately build and deploy the Next.js SaaS!
2. **Execute Remote Supabase Migration:**
   Populate the `postgres` password in `DATABASE_URL` in `web-admin/.env` and run:
   ```powershell
   cd web-admin
   npx prisma migrate deploy
   node prisma/seed.js
   ```
3. **Register Certificate in Firebase Console:**
   Add SHA-1 (`98:26:EA:9B:0A:31:EE:76:00:24:EA:C2:42:42:73:F8:53:32:75:52`) and SHA-256 (`73:49:24:C1:D3:7D:81:65:49:F7:93:69:68:96:80:DB:66:C3:FA:1B:D9:86:17:A6:08:B5:E6:16:D0:C1:BC:C2`) to Android app `pk.dukaanzaar.pos`.
4. **Physical Phone & Printer Testing:**
   Sideload `app-release.apk` onto an Android test device to test phone Google Sign-In and 58/80 mm Bluetooth ESC/POS printing.

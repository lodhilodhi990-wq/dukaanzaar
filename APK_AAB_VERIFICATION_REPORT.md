# APK & AAB Verification Report — DukaanZaar POS v2.7.0

**Build Command:** `.\gradlew.bat testDebugUnitTest assembleRelease bundleRelease assembleDebug --no-daemon`  
**Build Status:** `BUILD SUCCESSFUL`  
**Signing Identity:** Preserved (`app/dukaanzaar-release.jks`, alias `dukaanzaar`)

## 1. Verified Release & Debug Artifacts

| Artifact | Path | Exact Size | SHA-256 Checksum |
|---|---|---|---|
| **Release APK (Public)** | `web-admin/public/downloads/app-release.apk` | `1,912,573 bytes` | `031F9C524A5B685B697F79B2915CEEB4240F7E5F94296EC18BAE4A97B920B273` |
| **Play Store AAB (Private)** | `release-artifacts/app-release.aab` | `1,882,219 bytes` | `8A8C9C209B8BF808E53606596FA57A02237FB749802AF24CD61E0299E37BA3E2` |
| **Debug APK (Private)** | `release-artifacts/app-debug.apk` | `2,608,152 bytes` | `254FAACCF6A82947D8FFEEA4B49BD0B42FC0F24106A7171BEA3478887BE6B3EE` |

> **Security Exposure Fix:** Moved `app-release.aab` and `app-debug.apk` from `web-admin/public/downloads/` to `release-artifacts/` so only the signed `app-release.apk` is publicly downloadable from `/downloads/app-release.apk`.

## 2. Package & Signature Verification

- **`aapt2 dump badging` (`app-release.apk`):** `package: name='pk.dukaanzaar.pos' versionCode='3' versionName='2.7.0'` (`minSdkVersion:'24'`, `targetSdkVersion:'34'`, `compileSdkVersion:'35'`).
- **`apksigner verify --verbose` (`app-release.apk`):** `Verifies` (`Verified using v2 scheme (APK Signature Scheme v2): true`).
- **`jarsigner -verify` (`app-release.aab`):** `jar verified.`
- **Firebase Console Fingerprints:**
  - **SHA-1:** `98:26:EA:9B:0A:31:EE:76:00:24:EA:C2:42:42:73:F8:53:32:75:52`
  - **SHA-256:** `73:49:24:C1:D3:7D:81:65:49:F7:93:69:68:96:80:DB:66:C3:FA:1B:D9:86:17:A6:08:B5:E6:16:D0:C1:BC:C2`

# APK & AAB Verification Report — DukaanZaar POS v2.7.0

**Build Command:** `.\gradlew.bat testDebugUnitTest assembleRelease bundleRelease assembleDebug --no-daemon`  
**Build Status:** `BUILD SUCCESSFUL`  
**Signing Identity:** Preserved (`app/dukaanzaar-release.jks`, alias `dukaanzaar`)

## 1. Verified Release & Debug Artifacts

| Artifact | Path | Exact Size | SHA-256 Checksum |
|---|---|---|---|
| **Release APK (Public)** | `web-admin/public/downloads/app-release.apk` | `1,912,606 bytes` | `B414747592EDB99EC2303F0A3492742EA612E40B72CDB51995CA325CC3DBE001` |
| **Play Store AAB (Private)** | `release-artifacts/app-release.aab` | `1,882,262 bytes` | `EF0A2358200D98CF1B1E2E4E509299A8E36E0338DA2DA2250511F427304C76C3` |
| **Debug APK (Private)** | `release-artifacts/app-debug.apk` | `2,493,458 bytes` | `A2A502F5BBD47FB50ECB461A103673917429367042B04EA7E7814068225503A6` |

> **Security Exposure Fix:** Moved `app-release.aab` and `app-debug.apk` from `web-admin/public/downloads/` to `release-artifacts/` so only the signed `app-release.apk` is publicly downloadable from `/downloads/app-release.apk`.

## 2. Package & Signature Verification

- **`aapt2 dump badging` (`app-release.apk`):** `package: name='pk.dukaanzaar.pos' versionCode='3' versionName='2.7.0'` (`minSdkVersion:'24'`, `targetSdkVersion:'34'`, `compileSdkVersion:'35'`).
- **`apksigner verify --verbose` (`app-release.apk`):** `Verifies` (`Verified using v2 scheme (APK Signature Scheme v2): true`).
- **`jarsigner -verify` (`app-release.aab`):** `jar verified.`
- **Firebase Console Fingerprints:**
  - **SHA-1:** `98:26:EA:9B:0A:31:EE:76:00:24:EA:C2:42:42:73:F8:53:32:75:52`
  - **SHA-256:** `73:49:24:C1:D3:7D:81:65:49:F7:93:69:68:96:80:DB:66:C3:FA:1B:D9:86:17:A6:08:B5:E6:16:D0:C1:BC:C2`

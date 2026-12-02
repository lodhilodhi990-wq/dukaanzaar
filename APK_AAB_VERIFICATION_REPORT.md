# APK & AAB Verification Report — DukaanZaar POS v0.2

**Build Command:** `.\gradlew.bat assembleRelease bundleRelease assembleDebug --no-daemon`  
**Build Status:** `BUILD SUCCESSFUL`  
**Signing Identity:** Preserved (`app/dukaanzaar-release.jks`, alias `dukaanzaar`)

## 1. Verified Release & Debug Artifacts

| Artifact | Path | Exact Size | SHA-256 Checksum |
|---|---|---|---|
| **Release APK** | `web-admin/public/downloads/app-release.apk` | `1,907,962 bytes` | `5660D5CFC3354A8C0FA19FD6A9E08AA7D41EE08ED2569D63B5846D71A78AD267` |
| **Play Store AAB** | `web-admin/public/downloads/app-release.aab` | `1,877,629 bytes` | `AC4259BA45E23CDAE8798726B0C91D962E8FC85D36AD9738FC9DCFA14076924C` |
| **Debug APK** | `web-admin/public/downloads/app-debug.apk` | `2,594,393 bytes` | `84D42767D01B67A992F65AAADFE1D282A11ADD224EA5E694B61379284D5F0BA5` |

## 2. Package & Signature Verification

- **`aapt2 dump badging` (`app-release.apk`):**
  - `package: name='pk.dukaanzaar.pos' versionCode='2' versionName='0.2'`
  - `minSdkVersion:'24'` · `targetSdkVersion:'34'` · `compileSdkVersion:'35'`
- **`apksigner verify --verbose --print-certs` (`app-release.apk`):**
  - `Verifies` (`Verified using v2 scheme (APK Signature Scheme v2): true`)
  - `Signer #1 certificate DN: CN=Umar Hayat, OU=Engineering, O=DukaanZaar, L=Karachi, ST=Sindh, C=PK`
- **`jarsigner -verify -certs` (`app-release.aab`):**
  - `jar verified.`
- **Firebase Console Fingerprints (`keytool -list -v`):**
  - **SHA-1:** `98:26:EA:9B:0A:31:EE:76:00:24:EA:C2:42:42:73:F8:53:32:75:52`
  - **SHA-256:** `73:49:24:C1:D3:7D:81:65:49:F7:93:69:68:96:80:DB:66:C3:FA:1B:D9:86:17:A6:08:B5:E6:16:D0:C1:BC:C2`

## 3. Website Download Link Sync

- Updated [web-admin/src/pages/download.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/pages/download.js) and [LandingLayout.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/components/LandingLayout.js) to serve `v0.2` (`VersionCode 2`, `1.91 MB`, matching SHA-256 checksum) from `/downloads/app-release.apk`.
- Verified `web-admin/firebase-public/downloads/app-release.apk` copied cleanly during `build-firebase.mjs`.

# Hardware Acceptance Report — DukaanZaar POS v2.7.0

**Verification Environment:** Windows build workstation (`adb devices` confirmed `0` physical Android smartphones or Bluetooth thermal printers attached).

| Test Item | Status | Notes / Verification Path |
|---|---|---|
| Physical Android phone install (`app-release.apk`) | `PENDING_MANUAL_VERIFICATION` | Sideload `web-admin/public/downloads/app-release.apk` (`v2.7.0`, `versionCode=3`, SHA-256 `B4147475...E001`). |
| Upgrade over previous version (`v0.1` / `v0.2` -> `v2.7.0`) | `PENDING_MANUAL_VERIFICATION` | Verify SQLite v1→v8 upgrade preserves existing local data on device. |
| Google Sign-In on physical device | `PENDING_MANUAL_VERIFICATION` | Requires Firebase Console SHA-1 & SHA-256 registration for `pk.dukaanzaar.pos`. |
| Camera capture, barcode & QR scanning | `PENDING_MANUAL_VERIFICATION` | QR lookup & photo candidate flow verified in code; physical camera test pending device. |
| Live offline-to-online sync over cellular/Wi-Fi | `PENDING_MANUAL_VERIFICATION` | Configure Production HTTPS Sync URL in Sync Center on device. |
| 58mm & 80mm Bluetooth Classic ESC/POS printing | `PENDING_MANUAL_VERIFICATION` | Pair printer in Android Bluetooth settings, test 32-col & 48-col receipts + disconnect recovery. |
| PDF receipt generation & WhatsApp sharing | `PENDING_MANUAL_VERIFICATION` | Verify `FileProvider` PDF share sheet and live WhatsApp dispatch on device. |

# Hardware Acceptance Report — DukaanZaar POS v0.2

**Verification Environment:** Windows build workstation (no physical Android smartphone or Bluetooth thermal printer attached in this session).

| Test Item | Status | Notes / Verification Path |
|---|---|---|
| Physical Android phone installation (`app-release.apk`) | **PENDING MANUAL VERIFICATION** | Sideload `web-admin/public/downloads/app-release.apk` (`v0.2`, SHA-256 `5660D5CF...D267`). |
| Google Sign-In on physical device | **PENDING MANUAL VERIFICATION** | Requires registering SHA-1 & SHA-256 in Firebase Console for `pk.dukaanzaar.pos` first. |
| Camera barcode & QR label scanning | **PENDING MANUAL VERIFICATION** | QR lookup logic verified in unit tests; physical camera autofocus/lighting test requires device. |
| Offline-to-online sync over cellular/Wi-Fi | **PENDING MANUAL VERIFICATION** | Configure Production Sync URL in Sync Center on device and verify checkout -> airplane mode -> reconnect sync. |
| 58mm Bluetooth Classic ESC/POS thermal printer | **PENDING MANUAL VERIFICATION** | Pair printer in Android Bluetooth settings, set profile `58mm` (32 cols), print saved receipt. |
| 80mm Bluetooth Classic ESC/POS thermal printer | **PENDING MANUAL VERIFICATION** | Pair printer in Android Bluetooth settings, set profile `80mm` (48 cols), print saved receipt. |
| PDF receipt generation & share sheet | **PENDING MANUAL VERIFICATION** | Verify Android `FileProvider` PDF export on physical Android 7–14 device. |
| WhatsApp digital receipt sharing | **PENDING MANUAL VERIFICATION** | Verify intent share & live `/api/whatsapp/scheduler` dispatch once Meta/Baileys credentials are configured. |

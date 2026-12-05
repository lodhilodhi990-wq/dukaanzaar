# DukaanZaar Android Regression Report

**Date:** 2026-12-05  
**Command Executed:** `.\gradlew.bat testDebugUnitTest --no-daemon` (`JAVA_HOME=E:\Eclipse Adoptium\jdk-17.0.21.9-hotspot`, `ANDROID_HOME=E:\android sdk`)  
**Result:** `BUILD SUCCESSFUL in 1m` (`Exit Code: 0`, zero test failures)

---

## 1. Verified Android Changes & Tests

- **`UniversalCatalogueManager.java` (`CURRENT_CATALOGUE_VERSION = "2.0.0"`):**
  - Automatically replaces stale v1 `global_catalogue` SQLite rows with clean v2.0.0 family-validated templates (`app/src/main/assets/universal_catalogue.json`, `0.85 MB`) while preserving all merchant `products`, `sales`, and `identifiers`.
  - Multi-token `AND` SQL search + intent-aware scoring.
  - Zero fabricated prices (`suggestedPricePaisa == 0` for all global templates).
- **`MainActivity.java`:**
  - Removed hardcoded `"450"` / `"320"` fallback prices on product creation.
- **`UniversalUpgradeTest.java` (Robolectric):**
  - Verified `"da"` 2-char offline search returns suggestions.
  - Verified `"data cable fast"` returns cables only and excludes handsfree, tempered glass, earbuds, and neckband.
  - Verified `"charger 65w"` returns 65W chargers only.
  - Verified `"handsfree"` contains zero `"33W Fast"` contamination.
  - Verified Medical store `"pa"` includes Panadol and excludes electrical cables; Multi-module includes EasyPaisa.
  - Verified ZXing QR (`DZ1|...`), Code 128 barcode generation, and cross-tenant QR scan rejection.
  - Verified `ResponsiveLayoutHelper` portrait/landscape/tablet (`sw600dp`) classification.

## 2. Hardware / Emulator Limitation (Honest Status)

- No physical Android device, `adb.exe`, or AVD emulator (`emulator.exe`) is installed on this build host, so live device/emulator UI screenshots (`ANDROID_PORTRAIT.png`, `ANDROID_LANDSCAPE.png`) could not be captured here; all layout logic and catalogue/QR/search behavior are verified via Robolectric unit tests (`testDebugUnitTest`).

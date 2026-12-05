# DukaanZaar Critical Bug Root Cause Report

**Date:** 2026-12-05  
**Scope:** Live Web POS (`/pos`, `/pos/products/new`), Universal Catalogue (`catalogueBuilder.js`, `universal_catalogue.json`), Search Engines (`catalogueEngine.js`, `UniversalCatalogueManager.java`), Business Configuration (`onboarding.js`, `SaasPanel.js`, `WebPosShell.js`), and Desktop Responsive Layout (`webpos.css`, `PosTerminalPanel.js`, `InventoryLabelsPanel.js`).

---

## 1. Autocomplete Contamination (`"data cable fast"`)

- **Observed Symptom:** Typing `"data cable fast"` returned irrelevant products such as `"Dany Wired Handsfree (33W Fast)"`, `"Dany Tempered Glass (33W Fast)"`, `"Dany Wireless Earbuds (33W Fast)"`, `"Dany Bluetooth Neckband (33W Fast)"`, and unrelated chargers/power banks.
- **Root Causes:**
  1. **Cartesian Cross-Family Pollution in `web-admin/src/data/catalogueBuilder.js`:** The previous `CATALOGUE_GROUPS` generator naively multiplied every `item` in a category group by every `variant` and `alias` in that group. `Handsfree`, `Tempered Glass`, `Earbuds`, `Neckband`, `Chargers`, and `Data Cables` shared a single `Mobile Accessories` group, crossing `"33W Fast"` onto `Handsfree` and `Tempered Glass`, and crossing `"12V 150Ah"` / `"1.5 Ton"` onto `Dahua CCTV` in another group.
  2. **Polluted Group Aliases:** Shared group-level `aliases` (`'65w charger'`, `'cable'`, `'fast'`) were copied onto every item in the group.
  3. **Permissive Fuzzy Matching in `web-admin/src/lib/catalogueEngine.js`:** `boundedLevenshtein('data', 'dany', 2)` allowed a 4-character token (`'data'`) to fuzzy-match `'dany'` (distance = 2), while single-token weak hits were allowed to pass on multi-word queries (`"data cable fast"`).
- **Fix Applied:**
  - Rewrote `web-admin/src/data/catalogueBuilder.js` with **23 explicit `PRODUCT_FAMILY_SCHEMAS`** and isolated per-family groups (`DATA_CABLE`, `CHARGER`, `POWER_BANK`, `HANDSFREE`, `EARBUDS_NECKBAND`, `TEMPERED_GLASS`, `MOBILE_CASE`, etc.) with zero cross-family alias sharing.
  - Rewrote `scoreCandidateMatch` in `web-admin/src/lib/catalogueEngine.js` and `UniversalCatalogueManager.java` to enforce strict multi-token `AND` semantics, family-aware intent weighting, and bounded fuzzy matching (disabled on tokens `< 5` chars so `'data'` never matches `'dany'`).

## 2. Fabricated Global Catalogue Prices

- **Observed Symptom:** Global catalogue suggestions displayed questionable synthetic prices (`suggestedPrice` computed from deterministic formulas).
- **Root Cause:** `catalogueBuilder.js` computed synthetic `suggestedPrice` / `suggestedCost` values for global templates, and Android `MainActivity.java` had hardcoded fallback prices (`"450"`, `"320"`).
- **Fix Applied:** Set `suggestedPrice: null` and `suggestedCost: null` on all **2,375** global catalogue templates (`suggestedPricePaisa: 0` on Android), updated UI badges to display `"Enter Price"` for global templates, kept Selling Price blank on template selection so merchants enter real shop prices, and removed hardcoded fallback prices from `MainActivity.java`.

## 3. `"Universal Mode"` / `"Default Modules"` Fallback Leak

- **Observed Symptom:** Some sessions displayed `"Universal Mode"` / `"Default Modules"` and allowed unrestricted cross-category catalogue searches.
- **Root Causes:**
  1. `web-admin/src/pages/api/business/onboarding.js` returned `400 Missing tenantId` when a `SUPER_ADMIN` (`tenantId = null`) loaded `/pos`, leaving `shop` null so `WebPosShell.js` fell back to `'Universal Mode'` and `catalogueEngine.js` ran `{ unrestricted: true }`.
  2. `SaasPanel.js` (`ONBOARD_SHOP`) omitted `businessCategoryId`, `businessTypeId`, and `enabledModules`.
- **Fix Applied:**
  - `catalogueEngine.js` `resolveShopScope` now returns `{ requiresSetup: true }` instead of `{ unrestricted: true }` when `businessTypeId` is missing.
  - `onboarding.js`, `admin/saas.js`, and `catalogue/search.js` infer/persist `businessCategoryId`, `businessTypeId`, and `enabledModules`, support `x-tenant-id` switching for Super Admin, and `WebPosShell.js` displays `"Business Setup Required"` with a setup CTA instead of `"Universal Mode"`.

## 4. Desktop Responsive Layout Compression & Clipping (`1024×600`–`2560×1440`)

- **Observed Symptom:** Excessive sidebar width (`216px`), fixed `210px` empty vertical category column, fixed `390px` checkout column leaving only `138px` at `1024px` width, clipped search/barcode inputs, clipped camera scan button, and horizontal scrolling at 100% browser zoom.
- **Root Cause:** `PosTerminalPanel.js` hardcoded `gridTemplateColumns: '210px minmax(0, 1fr) 390px'` nested inside a fixed `216px` sidebar (`216 + 210 + 390 + gaps = 886px` fixed overhead).
- **Fix Applied:**
  - Created `web-admin/src/styles/webpos.css` imported in `_app.js`.
  - Made `WebPosShell.js` sidebar compact (`204px` expanded / `60px` collapsed, auto-collapsing at `<= 1180px` and persisting in `localStorage`).
  - Removed the wasteful `210px` empty category column in `PosTerminalPanel.js` and replaced it with compact horizontal category chips + active module pills, responsive toolbar wrapping, unclipped camera `Scan` button, and a balanced `clamp(290px, 32vw, 390px)` checkout panel.
  - Updated `InventoryLabelsPanel.js` to stack the QR & Code 128 preview card smoothly below the form at `<= 1060px` (`.dz-two-col-form`).

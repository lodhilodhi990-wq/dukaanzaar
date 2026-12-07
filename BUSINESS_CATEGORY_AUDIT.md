# Business Category, Type & Universal Catalogue Integration — Codebase Audit

**Date:** 2026-12-06  
**PRD Version:** 3.0.0 (`Phases A–R`)  
**Audited Baseline Commit:** `84e5d4b`

---

## 1. Root Cause Analysis: Why Super Admin Onboarding Only Showed 7 Business Modes

Inspection of the live source code confirms that the database and catalogue already contain all **25 categories (`CAT-01`–`CAT-25`)**, **175 business types**, **15 specialized modules**, and **2,375 product templates** (`CatalogueVersion v2`). The 7-mode limitation in the Super Admin UI is caused by:

1. **Hardcoded Legacy Array in `web-admin/src/components/SaasPanel.js` (lines 34–42 & 342–365):**
   - `SaasPanel.js` defines `const BUSINESS_MODES = [...]` with only 7 legacy modes (`TECH`, `GENERAL`, `MEDICAL`, `GARMENTS`, `BAKERY`, `RESTAURANT`, `CUSTOM`).
   - Although `loadSaas()` already fetches `/api/business/categories` (`catList`) and `/api/business/types` (`btList`), the `activeTab === 'create'` onboarding form renders only `<select value={newShop.mode}>` over the 7-item `BUSINESS_MODES` array and never exposes `catList`, `btList`, multi-category selection, or module toggles.
2. **Legacy Mode Fallback in `web-admin/src/pages/api/admin/saas.js` (lines 149–158):**
   - `ONBOARD_SHOP` defaults to `modeDefaults[mode]` when `businessCategoryId` / `businessTypeId` are omitted by `SaasPanel.js`, and lacks multi-business secondary categories/types, idempotency keys, and `CategoryChangeRequest` approval actions.
3. **Hardcoded Public Website Templates (`web-admin/src/pages/businesses.js`):**
   - `businesses.js` hardcodes 9 static cards (`"7+ tailored retail business templates"`) instead of rendering all 25 categories from the central business registry.
4. **Partial Multi-Business & Change-Request Support:**
   - `Tenant` in `web-admin/prisma/schema.prisma` stores a single `businessCategoryId` and `businessTypeId` plus `enabledModules` (`Json`), without `additionalCategoryIds`, `additionalBusinessTypeIds`, `idempotencyKey`, or a `CategoryChangeRequest` model for Merchant-to-Super-Admin approval workflows.
5. **Android Offline Registry Parity:**
   - `MainActivity.java` stores `business_category_id`, `business_type_id`, and `enabled_modules` on login, and `UniversalCatalogueManager.java` filters by `businessTypeId` + `enabledModules`, but needs multi-business secondary `businessTypeIds` support and synced central registry JSON/versioning.

---

## 2. Category Registry Reconciliation (Existing Stable IDs vs. PRD Section 4 Proposed List)

Per PRD Section 4, **existing stable IDs (`CAT-01`–`CAT-25`) and all 175 business types are preserved** so no `GlobalProduct`, `BusinessType`, or `Tenant` relationship is broken:

| Existing Stable ID | Existing Registry Name (`businessTaxonomy.js` / Supabase) | Business Types | PRD Section 4 Mapping Notes |
|---|---|---:|---|
| `CAT-01` | Grocery & General Store | 10 | Covers PRD #02 (General Store & Kiryana) + #13 (Supermarket & Mart) |
| `CAT-02` | Technology & Electronics | 13 | Covers PRD #01 (Mobile & Accessories), #08 (Electronics), #09 (Computer & IT) |
| `CAT-03` | Medical & Healthcare | 8 | Matches PRD #03 (Medical Store & Pharmacy) |
| `CAT-04` | Bakery & Sweets | 8 | Matches PRD #06 (Bakery & Mithai) |
| `CAT-05` | Restaurant & Food | 12 | Matches PRD #07 (Restaurant & Cafe) |
| `CAT-06` | Clothing & Fashion | 10 | Matches PRD #04 (Garments & Clothing) |
| `CAT-07` | Shoes & Leather | 5 | Matches PRD #05 (Shoes & Footwear) |
| `CAT-08` | Beauty & Cosmetics | 7 | Matches PRD #10 (Cosmetics & Beauty) |
| `CAT-09` | Fruits, Vegetables & Meat | 7 | Covers PRD #14 (Fruits & Vegetables) + #15 (Meat & Chicken) |
| `CAT-10` | Dairy & Beverages | 5 | Matches PRD #16 (Dairy & Milk) |
| `CAT-11` | Hardware & Construction | 9 | Matches PRD #11 (Hardware & Tools) |
| `CAT-12` | Auto & Bike | 7 | Matches PRD #17 (Auto & Bike Spare Parts) |
| `CAT-13` | Books, Stationery & Printing | 6 | Matches PRD #12 (Stationery & Books) |
| `CAT-14` | Furniture & Home | 6 | Matches PRD #19 (Furniture & Home Decor) |
| `CAT-15` | Jewellery & Watches | 5 | Matches PRD #18 (Jewellery & Watches) |
| `CAT-16` | Toys, Sports & Gifts | 6 | Matches PRD #20 (Toys & Gifts) |
| `CAT-17` | Agriculture & Livestock | 6 | Matches PRD #23 (Agriculture & Seeds) |
| `CAT-18` | Wholesale & Distribution | 6 | Matches PRD #22 (Wholesale & Distribution) |
| `CAT-19` | Digital & Telecom Services | 6 | Mobile Load, EasyPaisa/JazzCash, SIM & Online Documentation |
| `CAT-20` | Repair & Technical Services | 6 | Covers PRD #24 (Services & Repair) |
| `CAT-21` | Professional & Local Services | 8 | Laundry, Tailoring, Courier, Travel, Event & Printing |
| `CAT-22` | Rental & Leasing | 5 | Generator, Tent/Catering, Camera, Car & Tool Rental |
| `CAT-23` | Pets & Veterinary | 5 | Pet Food, Aquarium, Vet Clinic & Birds |
| `CAT-24` | Paan, Tobacco & Convenience | 4 | Matches PRD #21 (Paan & Chaliya) |
| `CAT-25` | Custom Business | 5 | Matches PRD #25 (Custom Business) |
| **Total** | **25 Active Categories** | **175** | **100% preserved with zero ID churn** |

---

## 3. Affected Files & Migration Plan

- **Central Registry (`Phase B`):** `web-admin/src/data/businessTaxonomy.js`, `web-admin/src/lib/businessRegistry.js` (unified registry helper + module/family/unit resolution + multi-business merger), `app/src/main/assets/business_taxonomy.json`.
- **Database (`Phase C`):** Additive Prisma migration on `Tenant` (`additionalCategoryIds`, `additionalBusinessTypeIds`, `businessConfig`, `idempotencyKey`, `registryVersion`) + `CategoryChangeRequest` model (`category_change_requests`).
- **APIs (`Phase D`):** `/api/business/registry.js`, `/api/business/modules.js`, `/api/admin/saas.js` (idempotent multi-business `ONBOARD_SHOP`, category/type/module/request governance), `/api/merchant/business-config.js`, `/api/merchant/business-change-request.js`.
- **UI (`Phases E–G`, `Q`):** `SaasPanel.js` (6-step Onboarding Wizard + searchable 25-category/175-type selector + Business Management section), `BackofficeAiSettingsPanel.js` / `WebPosShell.js` (Business Profile + Change Request), `businesses.js` (25 categories on landing site).
- **Android (`Phases H`, `L`):** `UniversalCatalogueManager.java` & `MainActivity.java` (multi-business type filtering + synced business config).

# DukaanZaar Universal Catalogue Validation Report (v2.0.0)

**Date:** 2026-12-05  
**Generator:** `web-admin/src/data/catalogueBuilder.js` & `catalogues/generate-catalogue.mjs`  
**Live Database Sync:** Supabase PostgreSQL (`GlobalProduct` + `CatalogueVersion` v2) & Android SQLite (`app/src/main/assets/universal_catalogue.json`)

---

## 1. Summary Metrics

| Metric | Before (v1 Cartesian Bloat) | After (v2 Family-Validated) |
|---|---:|---:|
| **Total Templates** | 13,321 | **2,375** |
| **Unique SKUs** | 13,321 | **2,375** (`0` duplicates) |
| **Main Business Categories Covered** | 25 (`CAT-01`–`CAT-25`) | **25 (`CAT-01`–`CAT-25`)** |
| **Selectable Business Types** | 175 | **175** |
| **Product Family Schemas** | 0 (ad-hoc groups) | **23 explicit `PRODUCT_FAMILY_SCHEMAS`** |
| **Cross-Family Variant Leaks** | Severe (e.g. `33W Fast` on `Handsfree`/`Glass`; `1.5 Ton` on `Dahua CCTV`) | **0** |
| **Fabricated Global Prices** | Present on all templates | **0** (`suggestedPrice: null`, `suggestedCost: null`, Android `suggestedPricePaisa: 0`) |
| **Web Catalogue Asset Size** | ~14 MB | **2.51 MB** (`catalogues/universal_catalogue.json`) |
| **Android Bundled Asset Size** | ~4.8 MB | **0.85 MB** (`app/src/main/assets/universal_catalogue.json`) |

---

## 2. Live Supabase Safe Migration (`v2`)

Executed via `web-admin/prisma/seed-catalogue.js` against live Supabase (`aws-1-ap-southeast-1.pooler.supabase.com:5432`):
- `categories`: **25**
- `types`: **175**
- `modules`: **15**
- `globalProducts`: **2,375** (stale v1 `GlobalProduct` rows safely replaced)
- `tenantsPreserved`: **1** (zero merchant tenants touched)
- `merchantProductsPreserved`: **0** (all existing merchant `Product`, `Variant`, `Sale`, `ProductIdentifier` rows preserved untouched)

## 3. Android SQLite Safe Upgrade (`v2.0.0`)

`UniversalCatalogueManager.java` (`CURRENT_CATALOGUE_VERSION = "2.0.0"`) checks `catalogue_meta` on startup/ensure and atomically replaces only stale `global_catalogue` rows when upgrading from v1 to v2.0.0, leaving merchant `products`, `sales`, `customers`, and `identifiers` tables completely intact.

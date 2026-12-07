# DukaanZaar Central Business Registry Architecture (v3.0.0)

**Authoritative Source:** [businessRegistry.js](file:///E:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/lib/businessRegistry.js) + [businessTaxonomy.js](file:///E:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/data/businessTaxonomy.js) + PostgreSQL (`BusinessCategory`, `BusinessType`, `BusinessModule`)

- **Registry Version:** `3.0.0`
- **Categories:** 25 (`CAT-01`–`CAT-25`) with icons, Urdu/Roman Urdu names, descriptions, default units, and module mappings.
- **Business Types:** 175 unique types linked to parent `categoryId`.
- **Specialized Modules:** 15 (`TECHNOLOGY`, `GROCERY`, `PHARMACY`, `BAKERY`, `RESTAURANT`, `CLOTHING`, `FRUIT_VEG`, `JEWELLERY`, `HARDWARE`, `WHOLESALE`, `DIGITAL_SERVICES`, `REPAIR_SHOP`, `SALON`, `RENTAL`, `CUSTOM_BUSINESS`).
- **Central Endpoints:**
  - `GET /api/business/registry` (unified categories, types, modules, versions)
  - `GET /api/business/categories`, `GET /api/business/types`, `GET /api/business/modules`
  - `GET /api/merchant/business-config`, `POST /api/merchant/business-change-request`
  - `POST /api/admin/saas` (`ONBOARD_SHOP`, `REVIEW_CATEGORY_CHANGE_REQUEST`, `TOGGLE_CATEGORY_ACTIVE`)

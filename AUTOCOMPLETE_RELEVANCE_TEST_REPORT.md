# DukaanZaar Autocomplete Relevance Test Report

**Date:** 2026-12-05  
**Scope:** Web API (`/api/catalogue/search`), Web Engine (`catalogueEngine.js`), Android Offline Engine (`UniversalCatalogueManager.java`), and Live Browser UI (`/pos/products/new`).

---

## 1. Automated Unit & Browser Test Results

| Query / Case | Business Scope | Expected Behavior | Observed Result |
|---|---|---|---|
| `"da"` (2-char trigger) | `BT_CAT02_MOBILE_ACCESSORIES_SHOP` | Triggers at 2 chars, returns >= 1 relevant tech items | **PASS** (12 results in Chrome & Edge; Android Robolectric pass) |
| `"data cable fast"` | `BT_CAT02_MOBILE_ACCESSORIES_SHOP` | Returns ONLY Fast Data Cables; excludes Handsfree, Tempered Glass, Earbuds, Neckband, Chargers; no fake global prices | **PASS** (12/12 results are Data Cables; top hits: `Data Cable Fast Charge • 1m Standard PVC`, `1.2m Braided Nylon Fast Data`, `2m Extended Length Fast Charge`, `Anker Braided USB-C to USB-C Fast Data Cable`; badge: `Enter Price`) |
| `"charger 65w"` | `BT_CAT02_MOBILE_ACCESSORIES_SHOP` | Returns ONLY 65W Chargers | **PASS** (11/11 results contain `charger` and `65w`) |
| `"handsfree"` | `BT_CAT02_MOBILE_ACCESSORIES_SHOP` | Returns Handsfree items with zero `"33W Fast"` contamination | **PASS** (12/12 results clean; zero `"33W Fast"`) |
| `"pa"` (Medical) | `BT_CAT03_PHARMACY` | Returns Panadol/Paracetamol, excludes electrical cables | **PASS** (verified in Web unit tests & Android Robolectric) |
| `"ea"` (Multi-module) | `Mobile Accessories + DIGITAL_SERVICES` | Includes EasyPaisa templates | **PASS** (verified in Web unit tests & Android Robolectric) |
| `"zzzxxyynonexistent999"` | `BT_CAT02_MOBILE_ACCESSORIES_SHOP` | Shows `"No exact match"` + `+ Add Manually` & `Ask AI Assistant` fallback | **PASS** (verified in Chrome & Edge) |
| Keyboard Navigation | `/pos/products/new` | `ArrowDown` + `Enter` selects template; price remains blank (`""`) | **PASS** (verified in Chrome) |

---

## 2. Visual Evidence

- `BEFORE_AFTER_SCREENSHOTS/AUTOCOMPLETE_DATA_CABLE_FAST.png` — Live Chrome screenshot showing `"data cable fast"` dropdown with 100% relevant Data Cable Fast Charge templates and `"Enter Price"`.

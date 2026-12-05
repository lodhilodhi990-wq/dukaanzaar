# DukaanZaar Web POS Browser E2E Test Report

**Date:** 2026-12-05  
**Browsers:** Google Chrome (`channel: 'chrome'`) & Microsoft Edge (`channel: 'msedge'`)  
**Test Environment:** Isolated synthetic tenant (`E2E_PW_MOBILE_*`, `BT_CAT02_MOBILE_ACCESSORIES_SHOP`, `CAT-02`, `['TECHNOLOGY']`) against live Supabase PostgreSQL, auto-cleaned after test completion.

---

## 1. End-to-End Scenarios Verified

1. **Business Configuration & Badge (`FIX-007` / `FIX-024`):**
   - `/pos` and `/pos/products/new` displayed `"Mobile Accessories Shop"` (never `"Universal Mode"` or `"Default Modules"`).
2. **2-Char & Multi-Word Autocomplete (`FIX-001`–`FIX-006`):**
   - `"da"` -> 12 suggestions.
   - `"data cable fast"` -> 12 suggestions, 100% Data Cables, zero handsfree/glass/earbuds/neckband, `"Enter Price"` shown for global templates.
   - `"charger 65w"` -> 11 suggestions, 100% 65W Chargers.
   - `"handsfree"` -> 12 suggestions, zero `"33W Fast"`.
   - `"zzzxxyynonexistent999"` -> `"No exact match"` + manual/AI fallback displayed.
3. **Product Entry, Real Price & Permanent QR/Barcode (`FIX-012` / `FIX-020`):**
   - Selected `"Data Cable Fast Charge • 1.2m Braided Nylon Fast Data"` via `ArrowDown` + `Enter`, verified Selling Price stayed blank (`""`), entered `420` cost / `650` price / `25` stock, clicked `Save & Generate Permanent QR`.
   - Verified QR + Code 128 SVG rendered (`qrRendered: true`) and saved merchant item appeared in Edge autocomplete as `In Shop (Stock: 25) PKR 650`.
4. **Sidebar Collapse Persistence & Checkout (`FIX-008`–`FIX-011`, `FIX-021`):**
   - Collapsed sidebar (`60px`), reloaded page, verified `w: 60` (`is-collapsed`) persisted.
   - Clicked `Data Cable Fast Charge` card on `/pos`, entered `1000` cash received, verified `Change: 350`, clicked `Complete Bill (F9)` (`saleCompleted: true`), and verified stock decremented from `25` to `24` in Supabase (`In Shop (Stock: 24)`).
5. **Console / Page Errors:** `0` uncaught `pageerror` exceptions in both Chrome and Edge (`errors: []`).

# Super Admin 6-Step Onboarding & Category Management Report

- **Component:** [ShopOnboardingWizard.js](file:///E:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/components/ShopOnboardingWizard.js) integrated into [SaasPanel.js](file:///E:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/components/SaasPanel.js) (`https://dukaanzaar.web.app/`).
- **Root Fix:** Removed the legacy 7-item `BUSINESS_MODES` onboarding dropdown and replaced it with a 6-step wizard:
  1. Shop Information (name, owner, provisioned Gmail, WhatsApp, city, address, branch).
  2. Searchable 25-Category × 175-Type Selector (category icons, Urdu/Roman Urdu search, dynamic business type filtering, multi-business secondary categories/types).
  3. Dynamic POS Module Configuration (recommended modules auto-selected + toggleable compatible modules).
  4. Subscription Configuration (plan, PKR amount, discount, trial days, due date, branch/staff/device limits).
  5. Account & Security Policy (strict Admin-provisioned Gmail access, zero plaintext passwords).
  6. Review & Idempotent Activation (`idempotencyKey` prevents duplicate tenants on repeated submissions).
- **Business Management Tab:** Supports adding/updating categories, adding business types live without APK rebuild, and approving/rejecting Merchant Category Change Requests (`REVIEW_CATEGORY_CHANGE_REQUEST`).

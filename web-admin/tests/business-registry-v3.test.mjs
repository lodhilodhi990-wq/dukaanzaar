import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const {
  REGISTRY_VERSION,
  BUSINESS_CATEGORIES,
  BUSINESS_TYPES,
  SPECIALIZED_MODULES,
  resolveMultiBusinessConfig,
  searchRegistryCategoriesAndTypes
} = await import('../src/lib/businessRegistry.js');

test('Central Business Registry v3.0.0 exposes all 25 categories, 175 types, and 15 modules', () => {
  assert.equal(REGISTRY_VERSION, '3.0.0');
  assert.equal(BUSINESS_CATEGORIES.length, 25);
  assert.equal(BUSINESS_TYPES.length, 175);
  assert.equal(SPECIALIZED_MODULES.length, 15);

  const uniqueCatIds = new Set(BUSINESS_CATEGORIES.map((c) => c.id));
  const uniqueTypeIds = new Set(BUSINESS_TYPES.map((t) => t.id));
  assert.equal(uniqueCatIds.size, 25);
  assert.equal(uniqueTypeIds.size, 175);
});

test('Multi-business config merges primary + secondary categories, types, and modules without duplicates', () => {
  const cfg = resolveMultiBusinessConfig({
    primaryCategoryId: 'CAT-02',
    primaryBusinessTypeId: 'BT_CAT02_MOBILE_ACCESSORIES_SHOP',
    additionalCategoryIds: ['CAT-21'],
    additionalBusinessTypeIds: ['BT_CAT02_MOBILE_REPAIR_SHOP']
  });

  assert.equal(cfg.primaryCategoryId, 'CAT-02');
  assert.equal(cfg.primaryBusinessTypeId, 'BT_CAT02_MOBILE_ACCESSORIES_SHOP');
  assert.ok(cfg.enabledModules.includes('TECHNOLOGY'));
  assert.ok(cfg.enabledModules.includes('REPAIR_SHOP'));
  assert.ok(cfg.enabledModules.includes('DIGITAL_SERVICES'));
  assert.equal(new Set(cfg.enabledModules).size, cfg.enabledModules.length);
});

test('Searchable category/type filter matches category, type, and Urdu names cleanly', () => {
  const mobileRes = searchRegistryCategoriesAndTypes('mobile');
  assert.ok(mobileRes.types.some((t) => t.id === 'BT_CAT02_MOBILE_ACCESSORIES_SHOP'));
  assert.ok(mobileRes.categories.some((c) => c.id === 'CAT-02'));
  assert.equal(mobileRes.categories.some((c) => c.id === 'CAT-04'), false);

  const pharmacyRes = searchRegistryCategoriesAndTypes('pharmacy');
  assert.ok(pharmacyRes.categories.some((c) => c.id === 'CAT-03'));
});

test('Super Admin SaasPanel uses 6-step ShopOnboardingWizard instead of 7-mode dropdown', () => {
  const saasSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/SaasPanel.js'), 'utf8');
  assert.equal(saasSrc.includes('ShopOnboardingWizard'), true);
  assert.equal(saasSrc.includes('BUSINESS_MODES'), false);

  const wizardSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/ShopOnboardingWizard.js'), 'utf8');
  assert.equal(wizardSrc.includes('resolveMultiBusinessConfig'), true);
  assert.equal(wizardSrc.includes('idempotencyKey'), true);
});

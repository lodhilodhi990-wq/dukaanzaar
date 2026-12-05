import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { BUSINESS_CATEGORIES, BUSINESS_TYPES, SPECIALIZED_MODULES } from '../src/data/businessTaxonomy.js';
import { buildUniversalCatalogue, getCatalogueStats, PRODUCT_FAMILY_SCHEMAS } from '../src/data/catalogueBuilder.js';
import { searchSmartAutocomplete, findDuplicateCandidates } from '../src/lib/catalogueEngine.js';
import {
  generateProductSku,
  buildPermanentQrPayload,
  parseAndVerifyQrPayload,
  generateQrSvg,
  generateCode128Svg
} from '../src/lib/identifiers.js';
import { interpretPosInstruction, recognizeProductFromPhoto } from '../src/lib/aiEngine.js';

test('FIX-004/005/006: Clean Product-Family Validated Catalogue (zero Cartesian nonsense & zero fabricated global prices)', () => {
  assert.equal(BUSINESS_CATEGORIES.length, 25);
  assert.ok(BUSINESS_TYPES.length >= 150);
  assert.equal(SPECIALIZED_MODULES.length, 15);
  assert.ok(Object.keys(PRODUCT_FAMILY_SCHEMAS).length >= 20);

  const stats = getCatalogueStats();
  assert.equal(stats.categoriesCovered, 25);
  assert.equal(stats.uniqueSkus, stats.totalTemplates);

  const items = buildUniversalCatalogue();
  for (const it of items) {
    // Section 7 rule: NEVER fabricate purchase or selling price on global templates!
    assert.equal(it.suggestedPrice, null, `Global template ${it.name} must not have fabricated suggestedPrice`);
    assert.equal(it.suggestedCost, null, `Global template ${it.name} must not have fabricated suggestedCost`);

    const nL = it.name.toLowerCase();
    const vL = it.variantName.toLowerCase();
    if (it.productFamily === 'HANDSFREE') {
      assert.equal(/(\d+w|gan|mah)/i.test(vL), false, `Handsfree cannot have wattage/battery variant: ${it.name} (${it.variantName})`);
    }
    if (it.productFamily === 'TEMPERED_GLASS') {
      assert.equal(/(\d+w|gan|mah|1\.2m|2m)/i.test(vL), false, `Tempered glass cannot have wattage/length variant: ${it.name} (${it.variantName})`);
    }
    if (it.productFamily === 'EARBUDS_NECKBAND') {
      assert.equal(/(33w|65w|gan)/i.test(vL), false, `Earbuds cannot have charger wattage variant: ${it.name} (${it.variantName})`);
    }
    if (it.productFamily === 'CHARGER') {
      assert.equal(nL.includes('20w') && vL.includes('65w'), false, `Charger wattage mismatch: ${it.name} (${it.variantName})`);
    }
    if (it.productFamily === 'CCTV') {
      assert.equal(/(150ah|1\.5 ton)/i.test(vL), false, `CCTV camera cannot have battery/AC variant: ${it.name} (${it.variantName})`);
    }
  }
});

test('FIX-001/002/003/007/009: Token-based autocomplete returns exact relevant products and excludes unrelated families', () => {
  // Warm in-memory index
  searchSmartAutocomplete({ query: 'da', businessTypeId: 'BT_CAT01_GENERAL_STORE', enabledModules: ['GROCERY'] });

  // FIX-001: "da" for Tech Shop
  const daTech = searchSmartAutocomplete({
    query: 'da',
    businessTypeId: 'BT_CAT02_MOBILE_ACCESSORIES_SHOP',
    enabledModules: ['TECHNOLOGY'],
    limit: 15
  });
  assert.ok(daTech.elapsedMs < 200, `Autocomplete took ${daTech.elapsedMs}ms`);
  assert.ok(daTech.suggestions.some((s) => s.name.toLowerCase().includes('data cable')));
  assert.ok(daTech.suggestions.some((s) => s.name.toLowerCase().includes('data adapter')));

  // FIX-002: "data cable fast" strictly includes Fast Data Cables and excludes handsfree/glass/earbuds/neckband/power banks
  const fastCable = searchSmartAutocomplete({
    query: 'data cable fast',
    businessTypeId: 'BT_CAT02_MOBILE_ACCESSORIES_SHOP',
    enabledModules: ['TECHNOLOGY'],
    limit: 20
  });
  assert.ok(fastCable.suggestions.length > 0, 'data cable fast must return matching fast cables');
  for (const s of fastCable.suggestions) {
    const combined = `${s.name} ${s.variantName} ${s.subcategoryName}`.toLowerCase();
    assert.ok(combined.includes('cable'), `Unexpected non-cable result for "data cable fast": ${s.name} (${s.variantName})`);
    assert.equal(/(handsfree|tempered glass|earbuds|neckband|power bank|speaker)/i.test(combined), false, `Forbidden family leaked into "data cable fast": ${s.name}`);
  }

  // FIX-003: "charger 65w" returns 65W chargers
  const charger65 = searchSmartAutocomplete({
    query: 'charger 65w',
    businessTypeId: 'BT_CAT02_MOBILE_ACCESSORIES_SHOP',
    enabledModules: ['TECHNOLOGY'],
    limit: 15
  });
  assert.ok(charger65.suggestions.length > 0);
  for (const s of charger65.suggestions) {
    assert.ok(`${s.name} ${s.variantName}`.toLowerCase().includes('charger'));
    assert.ok(`${s.name} ${s.variantName}`.toLowerCase().includes('65w'));
  }

  // "handsfree" returns only handsfree products with audio connector variants
  const hf = searchSmartAutocomplete({
    query: 'handsfree',
    businessTypeId: 'BT_CAT02_MOBILE_ACCESSORIES_SHOP',
    enabledModules: ['TECHNOLOGY'],
    limit: 15
  });
  assert.ok(hf.suggestions.length > 0);
  for (const s of hf.suggestions) {
    assert.ok(s.name.toLowerCase().includes('handsfree'));
    assert.equal(/(33w|65w|gan|glass|cable)/i.test(`${s.name} ${s.variantName}`), false);
  }

  // Unconfigured shop (no businessTypeId & no modules) returns requiresBusinessSetup: true & zero unconfigured templates
  const unconfigured = searchSmartAutocomplete({ query: 'data cable', businessTypeId: null, enabledModules: [] });
  assert.equal(unconfigured.requiresBusinessSetup, true);
  assert.equal(unconfigured.suggestions.length, 0);

  // FIX-007: Real merchant saved price always ranks #1 with exact saved values
  const shopProducts = [
    {
      id: 'p1',
      name: 'Data Cable Fast Charge',
      brand: 'Universal',
      variants: [{ id: 'v1', name: '1.2m Braided Nylon Fast Data', skuBarcode: 'DZ-CAT02-9911', qrPayload: 'DZ1|t1|v1|DZ-CAT02-9911', price: 650, cost: 380, quantity: 14 }]
    }
  ];
  const withMerchant = searchSmartAutocomplete({
    query: 'data cable fast',
    tenantProducts: shopProducts,
    businessTypeId: 'BT_CAT02_MOBILE_ACCESSORIES_SHOP',
    enabledModules: ['TECHNOLOGY'],
    limit: 10
  });
  assert.equal(withMerchant.suggestions[0].source, 'MERCHANT');
  assert.equal(withMerchant.suggestions[0].suggestedPrice, 650);
  assert.equal(withMerchant.suggestions[0].currentQty, 14);

  // Medical scoping & duplicate detector
  const medSearch = searchSmartAutocomplete({ query: 'pa', businessTypeId: 'BT_CAT03_MEDICAL_STORE', enabledModules: ['PHARMACY'], limit: 15 });
  assert.ok(medSearch.suggestions.some((s) => s.name.toLowerCase().includes('panadol')));
  assert.equal(medSearch.suggestions.some((s) => s.name.toLowerCase().includes('pakistan cables')), false);

  const dups = findDuplicateCandidates({ name: 'Data Cable Fast Charge', existingProducts: shopProducts });
  assert.equal(dups.length, 1);
  assert.equal(dups[0].qrCode, 'DZ1|t1|v1|DZ-CAT02-9911');
});

test('Identifiers generate standards-compliant QR SVG, Code 128 SVG & block cross-tenant QR scans', async () => {
  const sku = generateProductSku('CAT-02');
  assert.match(sku, /^DZ-CAT02-[A-Z0-9]{6}$/);

  const payload = buildPermanentQrPayload('SHOP_A', 'VAR_99', sku);
  assert.equal(payload, `DZ1|SHOP_A|VAR_99|${sku}`);

  const qrSvg = await generateQrSvg(payload);
  assert.match(qrSvg, /<svg[\s\S]*<\/svg>/);

  const barSvg = generateCode128Svg(sku);
  assert.match(barSvg, /<rect /);

  assert.equal(parseAndVerifyQrPayload(payload, 'SHOP_B').crossTenantBlocked, true);
  assert.equal(parseAndVerifyQrPayload(payload, 'SHOP_A').valid, true);
});

test('AI interpreter handles Roman Urdu commands & confirmation gates', async () => {
  const stockRes = interpretPosInstruction({
    text: '20 pieces Data Cable Fast Charge 450 ka khareeda 650 me bechna hai',
    businessTypeId: 'BT_CAT02_MOBILE_ACCESSORIES_SHOP',
    enabledModules: ['TECHNOLOGY']
  });
  assert.equal(stockRes.actionType, 'ADD_PRODUCT_STOCK');
  assert.equal(stockRes.confirmationRequired, true);
  assert.equal(stockRes.proposedPayload.qty, 20);
  assert.equal(stockRes.proposedPayload.cost, 450);
  assert.equal(stockRes.proposedPayload.price, 650);

  const finRes = interpretPosInstruction({
    text: 'aaj ki sale aur munafa kitna hua',
    metrics: { todaySales: 18500, todayBills: 14, todayProfit: 4200, totalUdhaarDue: 3100, lowStockItems: [], topSelling: [] }
  });
  assert.equal(finRes.actionType, 'FINANCIAL_QUERY');
  assert.ok(finRes.message.includes('18,500'));

  const photoRes = await recognizeProductFromPhoto({
    hints: 'Panadol 500mg',
    businessTypeId: 'BT_CAT03_MEDICAL_STORE',
    enabledModules: ['PHARMACY']
  });
  assert.equal(photoRes.confirmationRequired, true);
  assert.ok(photoRes.candidates.some((c) => c.name.includes('Panadol')));
});

test('Desktop Web POS routes, Windows PWA manifest & Firebase/Netlify SaaS isolation exist cleanly', () => {
  const webRoot = process.cwd();
  const manifest = JSON.parse(fs.readFileSync(path.join(webRoot, 'public', 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.start_url, '/pos');
  assert.equal(manifest.display, 'standalone');
  assert.ok(fs.existsSync(path.join(webRoot, 'public', 'sw.js')));
  assert.ok(fs.existsSync(path.join(webRoot, 'src', 'styles', 'webpos.css')));

  const requiredPosRoutes = [
    'pos/index.js', 'pos/dashboard.js', 'pos/inventory.js', 'pos/products/new.js',
    'pos/purchases.js', 'pos/labels.js', 'pos/customers.js', 'pos/suppliers.js',
    'pos/udhaar.js', 'pos/expenses.js', 'pos/returns.js', 'pos/reports.js',
    'pos/ai.js', 'pos/settings.js'
  ];
  for (const r of requiredPosRoutes) {
    assert.ok(fs.existsSync(path.join(webRoot, 'src', 'pages', r)), `Missing Web POS route: ${r}`);
  }

  assert.equal(fs.existsSync(path.join(webRoot, 'src', 'pages', 'admin')), false);
  assert.equal(fs.existsSync(path.join(webRoot, 'src', 'pages', 'saas')), false);
  assert.ok(fs.existsSync(path.join(webRoot, 'firebase-saas-pages', 'index.js')));
});

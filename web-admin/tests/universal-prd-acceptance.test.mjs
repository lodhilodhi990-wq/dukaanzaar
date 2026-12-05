import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { BUSINESS_CATEGORIES, BUSINESS_TYPES, SPECIALIZED_MODULES } from '../src/data/businessTaxonomy.js';
import { buildUniversalCatalogue, getCatalogueStats } from '../src/data/catalogueBuilder.js';
import { searchSmartAutocomplete, findDuplicateCandidates } from '../src/lib/catalogueEngine.js';
import {
  generateProductSku,
  buildPermanentQrPayload,
  parseAndVerifyQrPayload,
  generateQrSvg,
  generateCode128Svg
} from '../src/lib/identifiers.js';
import { interpretPosInstruction, recognizeProductFromPhoto } from '../src/lib/aiEngine.js';

test('Taxonomy completeness: 25 main categories, >=150 business types, 15 specialized modules', () => {
  assert.equal(BUSINESS_CATEGORIES.length, 25);
  assert.ok(BUSINESS_TYPES.length >= 150, `Expected >=150 business types, got ${BUSINESS_TYPES.length}`);
  assert.equal(SPECIALIZED_MODULES.length, 15);
  const typeNames = new Set(BUSINESS_TYPES.map((t) => `${t.categoryId}:${t.name}`));
  assert.equal(typeNames.size, BUSINESS_TYPES.length);
});

test('Universal Catalogue >=10,000 non-duplicate authentic SKUs across all 25 categories', () => {
  const stats = getCatalogueStats();
  assert.equal(stats.categoriesCovered, 25);
  assert.ok(stats.totalTemplates >= 10000, `Expected >=10000 templates, got ${stats.totalTemplates}`);
  assert.equal(stats.uniqueSkus, stats.totalTemplates);

  // Verify brand ownership integrity (never mix unrelated phone/pharma brands)
  const items = buildUniversalCatalogue();
  assert.equal(items.some((i) => i.name.includes('Samsung iPhone')), false);
  assert.equal(items.some((i) => i.name.includes('Abbott Panadol')), false);
  assert.equal(items.some((i) => i.name === 'GSK Panadol 500mg'), true);
});

test('Smart 2-char autocomplete is fast (<200ms), business-scoped, typo-tolerant & supports multi-module shops', () => {
  // Warm in-memory universal index once before timing search query responsiveness
  searchSmartAutocomplete({ query: 'da', businessTypeId: 'BT_CAT01_GENERAL_STORE', enabledModules: ['GROCERY'] });

  const medSearch = searchSmartAutocomplete({
    query: 'pa',
    businessTypeId: 'BT_CAT03_MEDICAL_STORE',
    enabledModules: ['PHARMACY'],
    limit: 20
  });
  assert.ok(medSearch.elapsedMs < 200, `Autocomplete took ${medSearch.elapsedMs}ms`);
  assert.ok(medSearch.suggestions.some((s) => s.name.toLowerCase().includes('panadol')));
  assert.equal(medSearch.suggestions.some((s) => s.name.toLowerCase().includes('pakistan cables')), false);

  // Typo tolerance
  const fuzzy = searchSmartAutocomplete({
    query: 'panadl',
    businessTypeId: 'BT_CAT03_MEDICAL_STORE',
    enabledModules: ['PHARMACY']
  });
  assert.ok(fuzzy.suggestions.some((s) => s.name.toLowerCase().includes('panadol')));

  // Mobile shop with DIGITAL_SERVICES module enabled receives EasyPaisa suggestions
  const multi = searchSmartAutocomplete({
    query: 'ea',
    businessTypeId: 'BT_CAT02_MOBILE_ACCESSORIES_SHOP',
    enabledModules: ['TECHNOLOGY', 'DIGITAL_SERVICES']
  });
  assert.ok(multi.suggestions.some((s) => s.name.toLowerCase().includes('easypaisa')));

  // Duplicate detection keeps existing shop item priority & suggests restock
  const shopProducts = [
    {
      id: 'p1',
      name: 'Tapal Danedar Black Tea',
      brand: 'Tapal',
      variants: [{ id: 'v1', name: '190g Soft Pack', skuBarcode: 'DZ-CAT01-1234', qrPayload: 'DZ1|t1|v1|DZ-CAT01-1234', price: 420, cost: 350, quantity: 12 }]
    }
  ];
  const dups = findDuplicateCandidates({ name: 'Tapal Danedar Black Tea', brand: 'Tapal', existingProducts: shopProducts });
  assert.equal(dups.length, 1);
  assert.equal(dups[0].qrCode, 'DZ1|t1|v1|DZ-CAT01-1234');
});

test('Identifiers generate standards-compliant QR SVG, Code 128 SVG & block cross-tenant QR scans', async () => {
  const sku = generateProductSku('CAT-02');
  assert.match(sku, /^DZ-CAT02-[A-Z0-9]{6}$/);

  const payload = buildPermanentQrPayload('SHOP_A', 'VAR_99', sku);
  assert.equal(payload, `DZ1|SHOP_A|VAR_99|${sku}`);
  assert.equal(payload.includes('price'), false);

  const qrSvg = await generateQrSvg(payload);
  assert.match(qrSvg, /<svg[\s\S]*<\/svg>/);

  const barSvg = generateCode128Svg(sku);
  assert.match(barSvg, /<rect /);
  assert.ok(barSvg.includes(sku));

  const foreignCheck = parseAndVerifyQrPayload(payload, 'SHOP_B');
  assert.equal(foreignCheck.valid, false);
  assert.equal(foreignCheck.crossTenantBlocked, true);

  const validCheck = parseAndVerifyQrPayload(payload, 'SHOP_A');
  assert.equal(validCheck.valid, true);
  assert.equal(validCheck.variantId, 'VAR_99');
});

test('AI interpreter handles Roman Urdu stock, price, labels, financial queries & confirmation gates', async () => {
  const stockRes = interpretPosInstruction({
    text: '20 pieces Samsung Type-C cable 450 ka khareeda 650 me bechna hai',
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
  assert.ok(finRes.message.includes('4,200'));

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

  const requiredPosRoutes = [
    'pos/index.js', 'pos/dashboard.js', 'pos/inventory.js', 'pos/products/new.js',
    'pos/purchases.js', 'pos/labels.js', 'pos/customers.js', 'pos/suppliers.js',
    'pos/udhaar.js', 'pos/expenses.js', 'pos/returns.js', 'pos/reports.js',
    'pos/ai.js', 'pos/settings.js'
  ];
  for (const r of requiredPosRoutes) {
    assert.ok(fs.existsSync(path.join(webRoot, 'src', 'pages', r)), `Missing Web POS route: ${r}`);
  }

  // Strictly enforce Netlify does NOT contain SaaS Super Admin pages (Firebase-only per user decision)
  assert.equal(fs.existsSync(path.join(webRoot, 'src', 'pages', 'admin')), false);
  assert.equal(fs.existsSync(path.join(webRoot, 'src', 'pages', 'saas')), false);
  assert.ok(fs.existsSync(path.join(webRoot, 'firebase-saas-pages', 'index.js')));
});

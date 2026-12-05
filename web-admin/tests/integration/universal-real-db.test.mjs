import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const envPath = path.resolve(process.cwd(), '.env');
if (!process.env.DATABASE_URL && fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const idx = line.indexOf('=');
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[k]) process.env[k] = v;
  }
}
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

process.env.NODE_ENV = 'test';
process.env.ALLOW_TEST_AUTH = 'true';
process.env.TEST_AUTH_SECRET = process.env.TEST_AUTH_SECRET || 'real-db-test-secret';
process.env.RECEIPT_TOKEN_SECRET = process.env.RECEIPT_TOKEN_SECRET || 'real-db-receipt-secret';

const { prisma } = await import('../../src/lib/prisma.js');
const { default: categoriesHandler } = await import('../../src/pages/api/business/categories.js');
const { default: typesHandler } = await import('../../src/pages/api/business/types.js');
const { default: onboardingHandler } = await import('../../src/pages/api/business/onboarding.js');
const { default: searchHandler } = await import('../../src/pages/api/catalogue/search.js');
const { default: productsHandler } = await import('../../src/pages/api/products/index.js');
const { default: productByIdHandler } = await import('../../src/pages/api/products/[id].js');
const { default: restockHandler } = await import('../../src/pages/api/products/restock.js');
const { default: resolveHandler } = await import('../../src/pages/api/identifiers/resolve.js');
const { default: labelsHandler } = await import('../../src/pages/api/labels/generate.js');
const { default: checkoutHandler } = await import('../../src/pages/api/checkout.js');
const { default: aiInterpretHandler } = await import('../../src/pages/api/ai/interpret.js');
const { default: aiConfirmHandler } = await import('../../src/pages/api/ai/confirm.js');
const { default: reportsHandler } = await import('../../src/pages/api/reports/summary.js');

function makeToken(claims) {
  const now = Math.floor(Date.now() / 1000);
  const payloadB64 = Buffer.from(JSON.stringify({ exp: now + 3600, iat: now, ...claims })).toString('base64url');
  const sig = crypto.createHmac('sha256', process.env.TEST_AUTH_SECRET).update(payloadB64).digest('hex');
  return `test-jwt:${payloadB64}.${sig}`;
}

function mockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(d) { this.body = d; return this; },
    send(d) { this.body = d; return this; },
    end() { return this; }
  };
}

async function callApi(handler, { method = 'GET', token = '', body = null, query = {} } = {}) {
  const res = mockRes();
  await handler({
    method,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body,
    query
  }, res);
  return res;
}

test('Real Supabase Live API Verification: Universal Taxonomy, Product+QR, Duplicate Restock, Atomic Checkout, Pharmacy Expiry, Cross-Tenant QR 403 & AI Confirmation', async () => {
  const suffix = crypto.randomBytes(4).toString('hex');
  const tenantA = `UNIV_A_${suffix}`;
  const tenantB = `UNIV_B_${suffix}`;
  const ownerAEmail = `owner_a_${suffix}@test.pk`;
  const cashierAEmail = `cashier_a_${suffix}@test.pk`;
  const ownerBEmail = `owner_b_${suffix}@test.pk`;

  await prisma.tenant.createMany({
    data: [
      { id: tenantA, name: `Alpha Shop ${suffix}`, ownerEmail: ownerAEmail, plan: 'MONTHLY_RENT', status: 'ACTIVE' },
      { id: tenantB, name: `Beta Shop ${suffix}`, ownerEmail: ownerBEmail, plan: 'MONTHLY_RENT', status: 'ACTIVE' }
    ]
  });
  await prisma.user.createMany({
    data: [
      { id: `u_oa_${suffix}`, tenantId: tenantA, email: ownerAEmail, role: 'OWNER', active: true },
      { id: `u_ca_${suffix}`, tenantId: tenantA, email: cashierAEmail, role: 'CASHIER', active: true },
      { id: `u_ob_${suffix}`, tenantId: tenantB, email: ownerBEmail, role: 'OWNER', active: true }
    ]
  });

  const tokOwnerA = makeToken({ sub: `u_oa_${suffix}`, email: ownerAEmail, email_verified: true });
  const tokCashierA = makeToken({ sub: `u_ca_${suffix}`, email: cashierAEmail, email_verified: true });
  const tokOwnerB = makeToken({ sub: `u_ob_${suffix}`, email: ownerBEmail, email_verified: true });

  try {
    // 1. Live Categories & Business Types count from DB
    const catsRes = await callApi(categoriesHandler, { method: 'GET' });
    assert.equal(catsRes.statusCode, 200);
    assert.equal(catsRes.body.count, 25);

    const typesRes = await callApi(typesHandler, { method: 'GET' });
    assert.equal(typesRes.statusCode, 200);
    assert.ok(typesRes.body.count >= 175);

    // 2. Onboarding Wizard configures Medical Store + Digital Services
    const onbRes = await callApi(onboardingHandler, {
      method: 'POST',
      token: tokOwnerA,
      body: {
        businessCategoryId: 'CAT-03',
        businessTypeId: 'BT_CAT03_MEDICAL_STORE',
        enabledModules: ['PHARMACY', 'DIGITAL_SERVICES'],
        currency: 'PKR'
      }
    });
    assert.equal(onbRes.statusCode, 200);
    assert.equal(onbRes.body.tenant.businessTypeId, 'BT_CAT03_MEDICAL_STORE');

    // 3. Scoped 2-char autocomplete
    const acRes = await callApi(searchHandler, { method: 'GET', token: tokOwnerA, query: { q: 'pa' } });
    assert.equal(acRes.statusCode, 200);
    assert.ok(acRes.body.suggestions.some((s) => s.name.toLowerCase().includes('panadol')));

    // 4. Create product + generate SKU & permanent QR, then verify Duplicate detection + Restock keeps same QR
    const createRes = await callApi(productsHandler, {
      method: 'POST',
      token: tokOwnerA,
      body: { name: 'GSK Panadol 500mg', brand: 'GSK', variantName: '10 Tabs Strip', price: 45, cost: 36, quantity: 20, unit: 'strip' }
    });
    assert.equal(createRes.statusCode, 201);
    const prod = createRes.body.product;
    const varA = prod.variants[0];
    const originalQr = varA.qrPayload;
    assert.ok(originalQr.startsWith(`DZ1|${tenantA}|`));

    const dupBlock = await callApi(productsHandler, {
      method: 'POST',
      token: tokOwnerA,
      body: { name: 'GSK Panadol 500mg', brand: 'GSK', variantName: '10 Tabs Strip', price: 45, quantity: 5 }
    });
    assert.equal(dupBlock.statusCode, 409);
    assert.equal(dupBlock.body.duplicateDetected, true);

    const restockRes = await callApi(restockHandler, {
      method: 'POST',
      token: tokOwnerA,
      body: { variantId: varA.id, addQuantity: 15 }
    });
    assert.equal(restockRes.statusCode, 200);
    assert.equal(restockRes.body.newBalance, 35);
    assert.equal(restockRes.body.qrPayload, originalQr);

    // 5. Price update keeps permanent QR unchanged & still resolves scanned sticker
    const priceEdit = await callApi(productByIdHandler, {
      method: 'PATCH',
      token: tokOwnerA,
      query: { id: prod.id },
      body: { variantId: varA.id, price: 52 }
    });
    assert.equal(priceEdit.statusCode, 200);
    assert.equal(priceEdit.body.reprintRecommended, true);

    const resolveOwn = await callApi(resolveHandler, {
      method: 'POST',
      token: tokOwnerA,
      body: { code: originalQr }
    });
    assert.equal(resolveOwn.statusCode, 200);
    assert.equal(resolveOwn.body.price, 52);

    // Cross-tenant QR scan MUST return 403
    const resolveForeign = await callApi(resolveHandler, {
      method: 'POST',
      token: tokOwnerB,
      body: { code: originalQr }
    });
    assert.equal(resolveForeign.statusCode, 403);
    assert.equal(resolveForeign.body.crossTenantBlocked, true);

    // 6. Generate real QR + Code128 stickers & persist LabelPrintJob
    const labelRes = await callApi(labelsHandler, {
      method: 'POST',
      token: tokOwnerA,
      body: { items: [{ variantId: varA.id, copies: 3 }], format: 'A4_30_UP', layout: 'FULL_LABEL' }
    });
    assert.equal(labelRes.statusCode, 200);
    assert.equal(labelRes.body.totalLabels, 3);
    assert.ok(labelRes.body.printableHtml.includes('PKR 52'));

    // 7. Atomic Checkout deducts stock accurately & prevents negative stock
    const checkoutOk = await callApi(checkoutHandler, {
      method: 'POST',
      token: tokOwnerA,
      body: {
        operationId: `OP-OK-${suffix}`,
        items: [{ variantId: varA.id, qty: 5 }],
        tenders: [{ method: 'CASH', amount: 260 }]
      }
    });
    assert.equal(checkoutOk.statusCode, 200);
    assert.equal(checkoutOk.body.sale.total, 260);

    const overSell = await callApi(checkoutHandler, {
      method: 'POST',
      token: tokOwnerA,
      body: {
        operationId: `OP-FAIL-${suffix}`,
        items: [{ variantId: varA.id, qty: 999 }],
        tenders: [{ method: 'CASH', amount: 99999 }]
      }
    });
    assert.equal(overSell.statusCode, 409);

    // 8. Expired Pharmacy batch is blocked from checkout (409)
    const expProd = await callApi(productsHandler, {
      method: 'POST',
      token: tokOwnerA,
      body: {
        name: 'Expired Syrup Test',
        price: 120,
        quantity: 10,
        batchNumber: 'EXP-01',
        expiryDate: '2020-01-01'
      }
    });
    const expCheckout = await callApi(checkoutHandler, {
      method: 'POST',
      token: tokOwnerA,
      body: {
        operationId: `OP-EXP-${suffix}`,
        items: [{ variantId: expProd.body.product.variants[0].id, qty: 1 }],
        tenders: [{ method: 'CASH', amount: 120 }]
      }
    });
    assert.equal(expCheckout.statusCode, 409);

    // 9. Switch business type preserves all products & sales!
    const switchRes = await callApi(onboardingHandler, {
      method: 'POST',
      token: tokOwnerA,
      body: { businessCategoryId: 'CAT-02', businessTypeId: 'BT_CAT02_MOBILE_ACCESSORIES_SHOP', enabledModules: ['TECHNOLOGY'] }
    });
    assert.equal(switchRes.statusCode, 200);
    assert.ok(switchRes.body.preservedRecords.products >= 2);
    assert.ok(switchRes.body.preservedRecords.sales >= 1);

    // 10. AI Interpret + Permission Guard (Cashier cannot confirm AI stock mutation)
    const aiRes = await callApi(aiInterpretHandler, {
      method: 'POST',
      token: tokOwnerA,
      body: { text: '10 pieces Anker Type-C cable 500 ka khareeda 850 me bechna hai' }
    });
    assert.equal(aiRes.statusCode, 200);
    assert.equal(aiRes.body.confirmationRequired, true);

    const cashierConfirm = await callApi(aiConfirmHandler, {
      method: 'POST',
      token: tokCashierA,
      body: { proposalId: aiRes.body.proposalId, actionType: aiRes.body.actionType, payload: aiRes.body.proposedPayload }
    });
    assert.equal(cashierConfirm.statusCode, 403);

    const ownerConfirm = await callApi(aiConfirmHandler, {
      method: 'POST',
      token: tokOwnerA,
      body: { proposalId: aiRes.body.proposalId, actionType: aiRes.body.actionType, payload: aiRes.body.proposedPayload }
    });
    assert.equal(ownerConfirm.statusCode, 200);

    // 11. Live Reports summary
    const repRes = await callApi(reportsHandler, { method: 'GET', token: tokOwnerA });
    assert.equal(repRes.statusCode, 200);
    assert.equal(repRes.body.todayRevenue, 260);
  } finally {
    // Strict cleanup of isolated synthetic test tenants without touching real data
    await prisma.$transaction([
      prisma.aiProposal.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } }),
      prisma.labelPrintJob.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } }),
      prisma.stockMovement.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } }),
      prisma.inventoryBatch.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } }),
      prisma.productIdentifier.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } }),
      prisma.variant.deleteMany({ where: { product: { tenantId: { in: [tenantA, tenantB] } } } }),
      prisma.product.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } }),
      prisma.outboxEvent.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } }),
      prisma.sale.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } }),
      prisma.auditLog.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } }),
      prisma.user.deleteMany({ where: { tenantId: { in: [tenantA, tenantB] } } }),
      prisma.tenant.deleteMany({ where: { id: { in: [tenantA, tenantB] } } })
    ]).catch(() => {});
    await prisma.$disconnect();
  }
});

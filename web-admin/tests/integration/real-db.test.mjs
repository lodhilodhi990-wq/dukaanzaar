import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// Load web-admin/.env if DATABASE_URL isn't already provided by caller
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
if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}

process.env.NODE_ENV = 'test';
process.env.ALLOW_TEST_AUTH = 'true';
process.env.TEST_AUTH_SECRET = process.env.TEST_AUTH_SECRET || 'real-db-test-secret';
process.env.RECEIPT_TOKEN_SECRET = process.env.RECEIPT_TOKEN_SECRET || 'real-db-receipt-secret';

const { prisma } = await import('../../src/lib/prisma.js');
const { default: saasHandler } = await import('../../src/pages/api/admin/saas.js');
const { default: merchantOverviewHandler } = await import('../../src/pages/api/merchant/overview.js');
const { default: merchantActionsHandler } = await import('../../src/pages/api/merchant/actions.js');
const { default: supplierPortalHandler } = await import('../../src/pages/api/supplier/portal.js');
const { default: syncPushHandler } = await import('../../src/pages/api/sync/push.js');
const { default: syncPullHandler } = await import('../../src/pages/api/sync/pull.js');
const { default: mediaDownloadHandler } = await import('../../src/pages/api/media/download.js');
const { loadPublicBill: getBillProps } = await import('../../src/lib/publicBill.js');

function makeToken(claims) {
  const now = Math.floor(Date.now() / 1000);
  const payloadB64 = Buffer.from(JSON.stringify({ exp: now + 3600, iat: now, ...claims })).toString('base64url');
  const sig = crypto.createHmac('sha256', process.env.TEST_AUTH_SECRET).update(payloadB64).digest('hex');
  return `test-jwt:${payloadB64}.${sig}`;
}

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; },
    send(data) { this.body = data; return this; }
  };
}

const runId = crypto.randomBytes(4).toString('hex');
const adminToken = makeToken({ sub: `sa-${runId}`, email: 'superadmin@dukaanzaar.pk', email_verified: true });
const ownerAEmail = `owner-a-${runId}@dukaanzaar.pk`;
const ownerBEmail = `owner-b-${runId}@dukaanzaar.pk`;
const supEmail = `sup-${runId}@dukaanzaar.pk`;
const tokenA = makeToken({ sub: `uid-a-${runId}`, email: ownerAEmail, email_verified: true });
const tokenB = makeToken({ sub: `uid-b-${runId}`, email: ownerBEmail, email_verified: true });
const tokenSup = makeToken({ sub: `uid-sup-${runId}`, email: supEmail, email_verified: true });

let tenantAId = null;
let tenantBId = null;
let supplierId = null;

test('Real PostgreSQL Integration Suite (No Mocks): Super Admin, Merchant, Supplier, Sync, Concurrency, Media, Receipts, Isolation', async (t) => {
  // 1. Live database connectivity check (must fail loudly if unreachable)
  await prisma.$queryRaw`SELECT 1`;

  t.after(async () => {
    try {
      const cleanupIds = [tenantAId, tenantBId].filter(Boolean);
      if (cleanupIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { tenantId: { in: cleanupIds } } });
        await prisma.rentPayment.deleteMany({ where: { tenantId: { in: cleanupIds } } });
        await prisma.notification.deleteMany({ where: { tenantId: { in: cleanupIds } } });
        await prisma.supplierPayment.deleteMany({ where: { tenantId: { in: cleanupIds } } });
        await prisma.supplierInvoice.deleteMany({ where: { tenantId: { in: cleanupIds } } });
        await prisma.purchaseOrderItem.deleteMany({ where: { purchaseOrder: { tenantId: { in: cleanupIds } } } });
        await prisma.purchaseOrder.deleteMany({ where: { tenantId: { in: cleanupIds } } });
        await prisma.tenantSupplier.deleteMany({ where: { tenantId: { in: cleanupIds } } });
        await prisma.udhaarLedger.deleteMany({ where: { tenantId: { in: cleanupIds } } });
        await prisma.customer.deleteMany({ where: { tenantId: { in: cleanupIds } } });
        await prisma.expense.deleteMany({ where: { tenantId: { in: cleanupIds } } });
        await prisma.saleReturn.deleteMany({ where: { tenantId: { in: cleanupIds } } });
        await prisma.tender.deleteMany({ where: { sale: { tenantId: { in: cleanupIds } } } });
        await prisma.saleItem.deleteMany({ where: { sale: { tenantId: { in: cleanupIds } } } });
        await prisma.sale.deleteMany({ where: { tenantId: { in: cleanupIds } } });
        await prisma.outboxEvent.deleteMany({ where: { tenantId: { in: cleanupIds } } });
        await prisma.variant.deleteMany({ where: { product: { tenantId: { in: cleanupIds } } } });
        await prisma.product.deleteMany({ where: { tenantId: { in: cleanupIds } } });
        await prisma.userBranch.deleteMany({ where: { branch: { tenantId: { in: cleanupIds } } } });
        await prisma.user.deleteMany({ where: { tenantId: { in: cleanupIds } } });
        await prisma.branch.deleteMany({ where: { tenantId: { in: cleanupIds } } });
        await prisma.tenant.deleteMany({ where: { id: { in: cleanupIds } } });
      }
      if (supplierId) {
        await prisma.supplier.deleteMany({ where: { id: supplierId } });
      }
      await prisma.user.deleteMany({ where: { email: supEmail } });
    } catch (cleanupErr) {
      console.error('Real DB integration cleanup warning:', cleanupErr.message);
    } finally {
      await prisma.$disconnect();
    }
  });

  // 2. Super Admin onboards Tenant A & Tenant B + records rent payment
  const onboardA = mockRes();
  await saasHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${adminToken}` },
    body: {
      action: 'ONBOARD_SHOP',
      data: { name: `RealTest Shop A ${runId}`, ownerEmail: ownerAEmail, plan: 'MONTHLY_RENT', maxBranches: 1, maxDevices: 2, city: 'Karachi' }
    }
  }, onboardA);
  assert.equal(onboardA.statusCode, 200);
  tenantAId = onboardA.body.tenant.id;

  const onboardB = mockRes();
  await saasHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${adminToken}` },
    body: {
      action: 'ONBOARD_SHOP',
      data: { name: `RealTest Shop B ${runId}`, ownerEmail: ownerBEmail, plan: 'TRIAL', maxBranches: 1, maxDevices: 2, city: 'Lahore' }
    }
  }, onboardB);
  assert.equal(onboardB.statusCode, 200);
  tenantBId = onboardB.body.tenant.id;

  const rentRes = mockRes();
  await saasHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${adminToken}` },
    body: { action: 'RECORD_RENT_PAYMENT', data: { tenantId: tenantAId, amountPkr: 2500, method: 'EASYPAISA', reference: `RP-${runId}` } }
  }, rentRes);
  assert.equal(rentRes.statusCode, 200);

  const saasOverview = mockRes();
  await saasHandler({ method: 'GET', headers: { authorization: `Bearer ${adminToken}` }, query: {} }, saasOverview);
  assert.equal(saasOverview.statusCode, 200);
  assert.ok(saasOverview.body.tenants.some((x) => x.id === tenantAId));

  // 3. Subscription limit enforcement: maxBranches = 1 (Main Branch already created on onboard)
  const branchOver = mockRes();
  await merchantActionsHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${tokenA}` },
    body: { action: 'ADD_BRANCH', data: { name: 'Blocked Branch 2' } }
  }, branchOver);
  assert.equal(branchOver.statusCode, 403);

  // 4. Product creation & Inventory
  const prodRes = mockRes();
  await merchantActionsHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${tokenA}` },
    body: { action: 'UPSERT_PRODUCT', data: { name: `USB Cable ${runId}`, price: 50000, cost: 25000, basis: 1, quantity: 5 } }
  }, prodRes);
  assert.equal(prodRes.statusCode, 200);
  const productId = prodRes.body.result.id;
  const variantId = prodRes.body.result.variants[0].id;

  // 5. Expenses & Udhaar
  const expRes = mockRes();
  await merchantActionsHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${tokenA}` },
    body: { action: 'ADD_EXPENSE', data: { category: 'Electricity', amount: 15000, reference: `EXP-${runId}` } }
  }, expRes);
  assert.equal(expRes.statusCode, 200);

  const custRes = mockRes();
  await merchantActionsHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${tokenA}` },
    body: { action: 'ADD_CUSTOMER', data: { name: `Ali ${runId}`, phone: '03001112233', creditLimit: 100000, balance: 20000 } }
  }, custRes);
  assert.equal(custRes.statusCode, 200);

  const udhaarCol = mockRes();
  await merchantActionsHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${tokenA}` },
    body: { action: 'COLLECT_UDHAAR', data: { customerId: custRes.body.result.id, amount: 5000 } }
  }, udhaarCol);
  assert.equal(udhaarCol.statusCode, 200);

  // 6. Supplier onboarding, Purchase Order, Delivery confirmation, Duplicate receive block, Payment reconciliation
  const regSup = mockRes();
  await supplierPortalHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${tokenSup}` },
    body: { action: 'REGISTER_SUPPLIER', name: `Dist ${runId}`, phone: '03110000000' }
  }, regSup);
  assert.equal(regSup.statusCode, 200);
  supplierId = regSup.body.supplier.id;

  const linkSup = mockRes();
  await merchantActionsHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${tokenA}` },
    body: { action: 'CREATE_SUPPLIER', data: { name: `Dist ${runId}`, email: supEmail } }
  }, linkSup);
  assert.equal(linkSup.statusCode, 200);

  const poCreate = mockRes();
  await merchantActionsHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${tokenA}` },
    body: { action: 'CREATE_PO', data: { supplierId, items: [{ productId, itemName: `USB Cable ${runId}`, quantity: 5, unitCost: 25000 }] } }
  }, poCreate);
  assert.equal(poCreate.statusCode, 200);
  const poId = poCreate.body.result.id;

  const supAccept = mockRes();
  await supplierPortalHandler({
    method: 'PATCH',
    headers: { authorization: `Bearer ${tokenSup}` },
    body: { action: 'UPDATE_PO_STATUS', data: { purchaseOrderId: poId, status: 'ACCEPTED' } }
  }, supAccept);
  assert.equal(supAccept.statusCode, 200);

  const poRec1 = mockRes();
  await merchantActionsHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${tokenA}` },
    body: { action: 'RECEIVE_PO', data: { purchaseOrderId: poId } }
  }, poRec1);
  assert.equal(poRec1.statusCode, 200);

  const poRecDup = mockRes();
  await merchantActionsHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${tokenA}` },
    body: { action: 'RECEIVE_PO', data: { purchaseOrderId: poId } }
  }, poRecDup);
  assert.equal(poRecDup.statusCode, 409);

  // Stock should now be 5 + 5 = 10
  const afterReceive = await prisma.variant.findUnique({ where: { id: variantId } });
  assert.equal(afterReceive.quantity, 10);

  // Supplier payment reconciliation
  const supInv = await prisma.supplierInvoice.findFirst({ where: { purchaseOrderId: poId } });
  assert.ok(supInv);
  const supPay = mockRes();
  await merchantActionsHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${tokenA}` },
    body: { action: 'RECORD_SUPPLIER_PAYMENT', data: { supplierId, invoiceId: supInv.id, amount: supInv.totalAmount, method: 'BANK' } }
  }, supPay);
  assert.equal(supPay.statusCode, 200);

  const supView = mockRes();
  await supplierPortalHandler({ method: 'GET', headers: { authorization: `Bearer ${tokenSup}` }, query: {} }, supView);
  assert.equal(supView.statusCode, 200);
  assert.equal(supView.body.kpis.outstandingReceivables, 0);

  // 7. Sale + atomic stock deduction + tender reconciliation
  const saleRes = mockRes();
  await merchantActionsHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${tokenA}` },
    body: {
      action: 'CREATE_SALE',
      data: {
        total: 100000,
        cost: 50000,
        method: 'EASYPAISA',
        items: [{ productId, variantId, productName: `USB Cable ${runId}`, quantity: 2, basis: 1, price: 50000, cost: 25000, amount: 100000 }]
      }
    }
  }, saleRes);
  assert.equal(saleRes.statusCode, 200);
  const afterSaleVariant = await prisma.variant.findUnique({ where: { id: variantId } });
  assert.equal(afterSaleVariant.quantity, 8);

  const tender = await prisma.tender.findFirst({ where: { saleId: saleRes.body.result.id } });
  const recTender = mockRes();
  await merchantActionsHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${tokenA}` },
    body: { action: 'RECONCILE_TENDER', data: { tenderId: tender.id } }
  }, recTender);
  assert.equal(recTender.statusCode, 200);
  assert.equal(recTender.body.result.reconciled, true);

  // 8. Concurrent sale transactions competing for remaining 8 stock (2 concurrent buyers wanting 6 each)
  const c1 = mockRes();
  const c2 = mockRes();
  const concPayload = {
    action: 'CREATE_SALE',
    data: {
      total: 300000,
      cost: 150000,
      method: 'CASH',
      items: [{ productId, variantId, productName: `USB Cable ${runId}`, quantity: 6, basis: 1, price: 50000, cost: 25000, amount: 300000 }]
    }
  };
  await Promise.all([
    merchantActionsHandler({ method: 'POST', headers: { authorization: `Bearer ${tokenA}` }, body: concPayload }, c1),
    merchantActionsHandler({ method: 'POST', headers: { authorization: `Bearer ${tokenA}` }, body: concPayload }, c2)
  ]);
  const statuses = [c1.statusCode, c2.statusCode].sort();
  assert.deepEqual(statuses, [200, 409]);
  const afterConcVariant = await prisma.variant.findUnique({ where: { id: variantId } });
  assert.equal(afterConcVariant.quantity, 2);

  // 9. Duplicate transaction prevention & Receipt revocation via /api/sync/push + /bill/[id]
  const opId = `REALOP-${runId}`;
  const syncBody = { sale_id: 901, total: 50000, cost: 25000, items: [{ name: 'USB Cable', qty: 1, basis: 1, price: 50000, cost: 25000, amount: 50000 }], tenders: [{ method: 'CASH', amount: 50000 }] };
  const push1 = mockRes();
  await syncPushHandler({ method: 'POST', headers: { authorization: `Bearer ${tokenA}`, 'x-operation-id': opId, 'x-event-type': 'SALE' }, body: { ...syncBody } }, push1);
  assert.equal(push1.statusCode, 200);

  const billUrl = new URL(push1.body.public_bill_url);
  const syncedSaleId = billUrl.pathname.split('/').pop();
  const billToken = billUrl.searchParams.get('token');

  const pushDup = mockRes();
  await syncPushHandler({ method: 'POST', headers: { authorization: `Bearer ${tokenA}`, 'x-operation-id': opId, 'x-event-type': 'SALE' }, body: { ...syncBody } }, pushDup);
  assert.equal(pushDup.statusCode, 200);
  assert.equal(pushDup.body.message, 'Already processed');

  const pushConflict = mockRes();
  await syncPushHandler({ method: 'POST', headers: { authorization: `Bearer ${tokenA}`, 'x-operation-id': opId, 'x-event-type': 'SALE' }, body: { ...syncBody, total: 99999 } }, pushConflict);
  assert.equal(pushConflict.statusCode, 409);

  const billOk = await getBillProps(syncedSaleId, billToken);
  assert.ok(billOk.props.bill);

  const revokeRes = mockRes();
  await merchantActionsHandler({ method: 'POST', headers: { authorization: `Bearer ${tokenA}` }, body: { action: 'REVOKE_RECEIPT', data: { saleId: syncedSaleId } } }, revokeRes);
  assert.equal(revokeRes.statusCode, 200);

  const billRevoked = await getBillProps(syncedSaleId, billToken);
  assert.match(billRevoked.props.error, /Revoked/i);

  // 10. Returns & Overview KPIs
  const retRes = mockRes();
  await merchantActionsHandler({
    method: 'POST',
    headers: { authorization: `Bearer ${tokenA}` },
    body: { action: 'RECORD_RETURN', data: { saleId: saleRes.body.result.id, totalRefund: 25000, reason: 'Defective' } }
  }, retRes);
  assert.equal(retRes.statusCode, 200);

  const ovA = mockRes();
  await merchantOverviewHandler({ method: 'GET', headers: { authorization: `Bearer ${tokenA}` }, query: {} }, ovA);
  assert.equal(ovA.statusCode, 200);
  assert.equal(ovA.body.kpis.returnsTotal, 25000);
  assert.equal(ovA.body.kpis.expensesTotal, 15000);

  // 11. Tenant A and Tenant B isolation & Private Media path isolation
  const crossOv = mockRes();
  await merchantOverviewHandler({ method: 'GET', headers: { authorization: `Bearer ${tokenB}`, 'x-tenant-id': tenantAId }, query: {} }, crossOv);
  assert.equal(crossOv.statusCode, 403);

  const crossPull = mockRes();
  await syncPullHandler({ method: 'GET', headers: { authorization: `Bearer ${tokenB}`, 'x-tenant-id': tenantAId }, query: {} }, crossPull);
  assert.equal(crossPull.statusCode, 403);

  const crossMedia = mockRes();
  await mediaDownloadHandler({ method: 'GET', headers: { authorization: `Bearer ${tokenB}` }, query: { path: `tenant/${tenantAId}/products/photo.jpg` } }, crossMedia);
  assert.equal(crossMedia.statusCode, 403);

  const traversalMedia = mockRes();
  await mediaDownloadHandler({ method: 'GET', headers: { authorization: `Bearer ${tokenB}` }, query: { path: `tenant/${tenantBId}/../${tenantAId}/secret.jpg` } }, traversalMedia);
  assert.equal(traversalMedia.statusCode, 403);
});

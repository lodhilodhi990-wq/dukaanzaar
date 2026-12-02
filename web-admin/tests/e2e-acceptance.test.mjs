import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.ALLOW_TEST_AUTH = 'true';
process.env.TEST_AUTH_SECRET = 'unit-test-secret-key';
process.env.RECEIPT_TOKEN_SECRET = 'test-receipt-hmac-secret';

const { prisma } = await import('../src/lib/prisma.js');
const { default: syncPushHandler } = await import('../src/pages/api/sync/push.js');
const { default: syncPullHandler } = await import('../src/pages/api/sync/pull.js');
const { default: merchantOverviewHandler } = await import('../src/pages/api/merchant/overview.js');
const { default: merchantActionsHandler } = await import('../src/pages/api/merchant/actions.js');
const { default: supplierPortalHandler } = await import('../src/pages/api/supplier/portal.js');
const { default: aiParseHandler } = await import('../src/pages/api/ai/parse.js');
const { verifyReceiptToken } = await import('../src/lib/receiptToken.js');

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
    status(c) { this.statusCode = c; return this; },
    json(d) { this.body = d; return this; },
    send(d) { this.body = d; return this; }
  };
}

test('E2E Acceptance Scenario (Steps 1-20): Multi-tenant sync, PO lifecycle, duplicate prevention, returns, receipt token, and cross-tenant isolation', async () => {
  // In-memory transactional store simulating PostgreSQL state for E2E flow
  const dbState = {
    tenants: {
      'T-A': { id: 'T-A', name: 'Shop A', plan: 'MONTHLY_RENT', status: 'ACTIVE', maxBranches: 2, maxDevices: 4 },
      'T-B': { id: 'T-B', name: 'Shop B', plan: 'TRIAL', status: 'ACTIVE', maxBranches: 1, maxDevices: 2 }
    },
    users: {
      'u-a': { id: 'u-a', email: 'a@shop.pk', role: 'OWNER', tenantId: 'T-A', active: true },
      'u-b': { id: 'u-b', email: 'b@shop.pk', role: 'OWNER', tenantId: 'T-B', active: true },
      'u-sup': { id: 'u-sup', email: 'sup@dist.pk', role: 'SUPPLIER', tenantId: 'SUPPLIER-POOL', active: true }
    },
    suppliers: {
      'SUP-1': { id: 'SUP-1', name: 'Dist 1', email: 'sup@dist.pk', userId: 'u-sup' }
    },
    tenantSuppliers: [{ id: 'TS-1', tenantId: 'T-A', supplierId: 'SUP-1', status: 'ACTIVE' }],
    products: [{ id: 'PROD-A1', tenantId: 'T-A', name: 'Type-C Cable', archived: false, variants: [{ id: 'VAR-A1', quantity: 10, price: 30000, cost: 15000, basis: 1 }] }],
    outbox: [],
    sales: [],
    returns: [],
    pos: [],
    invoices: [],
    notifications: []
  };

  const origUserFindFirst = prisma.user.findFirst;
  const origUserFindUnique = prisma.user.findUnique;
  const origSupplierFindFirst = prisma.supplier.findFirst;
  const origPoFindFirst = prisma.purchaseOrder.findFirst;
  const origTx = prisma.$transaction;

  prisma.user.findFirst = async ({ where }) => {
    const idOrEmail = where?.OR || [];
    for (const u of Object.values(dbState.users)) {
      if (idOrEmail.some((q) => (q.id && q.id === u.id) || (q.email && q.email === u.email))) {
        return { ...u, tenant: dbState.tenants[u.tenantId] || null, supplier: u.role === 'SUPPLIER' ? dbState.suppliers['SUP-1'] : null };
      }
    }
    return null;
  };
  prisma.user.findUnique = async ({ where }) => dbState.users[where.id] || null;
  prisma.supplier.findFirst = async () => dbState.suppliers['SUP-1'];
  prisma.purchaseOrder.findFirst = async ({ where }) => dbState.pos.find((p) => p.id === where.id && p.supplierId === where.supplierId) || null;

  prisma.$transaction = async (fn) => {
    const tx = {
      $executeRaw: async () => {},
      tenant: { findUnique: async ({ where }) => dbState.tenants[where.id] || null },
      branch: { findMany: async () => [], count: async () => 1 },
      outboxEvent: {
        findUnique: async ({ where }) => dbState.outbox.find((o) => o.operationId === where.operationId) || null,
        findMany: async ({ where }) => dbState.outbox.filter((o) => o.tenantId === where.tenantId),
        create: async ({ data }) => { dbState.outbox.push({ id: `OB-${dbState.outbox.length + 1}`, ...data }); return data; }
      },
      sale: {
        create: async ({ data }) => {
          const s = { id: `SALE-${dbState.sales.length + 1}`, ...data, items: data.items?.create || [], tenders: data.tenders?.create || [], createdAt: new Date() };
          dbState.sales.push(s);
          return s;
        },
        findMany: async ({ where }) => dbState.sales.filter((s) => s.tenantId === where.tenantId),
        findFirst: async ({ where }) => dbState.sales.find((s) => s.id === where.id && s.tenantId === where.tenantId) || null
      },
      saleReturn: {
        create: async ({ data }) => { const r = { id: `RET-${dbState.returns.length + 1}`, ...data }; dbState.returns.push(r); return r; },
        findMany: async ({ where }) => dbState.returns.filter((r) => r.tenantId === where.tenantId)
      },
      expense: { findMany: async () => [] },
      product: {
        findMany: async ({ where }) => dbState.products.filter((p) => p.tenantId === where.tenantId),
        count: async ({ where }) => dbState.products.filter((p) => p.tenantId === where.tenantId).length
      },
      variant: {
        updateMany: async ({ where, data }) => {
          for (const p of dbState.products) {
            if (p.id === where.productId && data?.quantity?.increment) {
              p.variants[0].quantity += data.quantity.increment;
            }
          }
        }
      },
      customer: { findMany: async () => [] },
      tenantSupplier: {
        findMany: async ({ where }) => dbState.tenantSuppliers.filter((ts) => ts.tenantId === where.tenantId).map((ts) => ({ ...ts, supplier: dbState.suppliers[ts.supplierId] })),
        findFirst: async ({ where }) => dbState.tenantSuppliers.find((ts) => ts.tenantId === where.tenantId && ts.supplierId === where.supplierId) || null
      },
      purchaseOrder: {
        create: async ({ data }) => {
          const po = { id: `PO-${dbState.pos.length + 1}`, ...data, items: (data.items?.create || []).map((it, idx) => ({ id: `POI-${idx + 1}`, receivedQty: 0, ...it })) };
          dbState.pos.push(po);
          return po;
        },
        findFirst: async ({ where }) => dbState.pos.find((p) => p.id === where.id && p.tenantId === where.tenantId) || null,
        findMany: async ({ where }) => dbState.pos.filter((p) => p.tenantId === where.tenantId),
        update: async ({ where, data }) => {
          const po = dbState.pos.find((p) => p.id === where.id);
          Object.assign(po, data);
          return po;
        }
      },
      purchaseOrderItem: {
        update: async ({ where, data }) => {
          for (const po of dbState.pos) {
            const it = po.items.find((x) => x.id === where.id);
            if (it) Object.assign(it, data);
          }
        }
      },
      supplierInvoice: {
        findFirst: async ({ where }) => dbState.invoices.find((i) => i.purchaseOrderId === where.purchaseOrderId) || null,
        findMany: async ({ where }) => dbState.invoices.filter((i) => i.tenantId === where.tenantId),
        create: async ({ data }) => { const inv = { id: `INV-${dbState.invoices.length + 1}`, ...data }; dbState.invoices.push(inv); return inv; }
      },
      supplierPayment: { findMany: async () => [] },
      user: { findMany: async () => [] },
      rentPayment: { findMany: async () => [] },
      notification: {
        findMany: async () => [],
        create: async ({ data }) => { dbState.notifications.push(data); return data; }
      }
    };
    return fn(tx);
  };

  try {
    const tokenA = makeToken({ sub: 'u-a', email: 'a@shop.pk', email_verified: true });
    const tokenB = makeToken({ sub: 'u-b', email: 'b@shop.pk', email_verified: true });
    const tokenSup = makeToken({ sub: 'u-sup', email: 'sup@dist.pk', email_verified: true });

    // Steps 3-7: Sync offline sale to T-A and verify dashboard + signed receipt URL
    const salePayload = { sale_id: 101, total: 60000, cost: 30000, items: [{ name: 'Type-C Cable', qty: 2, basis: 1, price: 30000, cost: 15000, amount: 60000 }], tenders: [{ method: 'CASH', amount: 60000 }] };
    const push1 = mockRes();
    await syncPushHandler({ method: 'POST', headers: { authorization: `Bearer ${tokenA}`, 'x-operation-id': 'E2E-OP-1', 'x-event-type': 'SALE' }, body: { ...salePayload } }, push1);
    assert.equal(push1.statusCode, 200);
    assert.ok(push1.body.public_bill_url);

    // Step 17: Verify signed receipt token
    const urlObj = new URL(push1.body.public_bill_url);
    const saleIdFromUrl = urlObj.pathname.split('/').pop();
    const tokenParam = urlObj.searchParams.get('token');
    assert.equal(verifyReceiptToken(saleIdFromUrl, tokenParam).valid, true);

    // Steps 8-9: Retry exact same transaction -> deduplicated (no 2nd sale)
    const pushRetry = mockRes();
    await syncPushHandler({ method: 'POST', headers: { authorization: `Bearer ${tokenA}`, 'x-operation-id': 'E2E-OP-1', 'x-event-type': 'SALE' }, body: { ...dbState.outbox[0].payload } }, pushRetry);
    assert.equal(pushRetry.statusCode, 200);
    assert.equal(pushRetry.body.message, 'Already processed');
    assert.equal(dbState.sales.length, 1);

    // Step 10-13: Create PO -> Supplier accepts -> Merchant receives once -> Duplicate receive blocked (409)
    const poRes = mockRes();
    await merchantActionsHandler({
      method: 'POST',
      headers: { authorization: `Bearer ${tokenA}` },
      body: { action: 'CREATE_PO', data: { supplierId: 'SUP-1', items: [{ productId: 'PROD-A1', itemName: 'Type-C Cable', quantity: 5, unitCost: 15000 }] } }
    }, poRes);
    assert.equal(poRes.statusCode, 200);
    const poId = poRes.body.result.id;

    const supAccept = mockRes();
    await supplierPortalHandler({
      method: 'PATCH',
      headers: { authorization: `Bearer ${tokenSup}` },
      body: { action: 'UPDATE_PO_STATUS', data: { purchaseOrderId: poId, status: 'ACCEPTED' } }
    }, supAccept);
    assert.equal(supAccept.statusCode, 200);
    assert.equal(supAccept.body.purchaseOrder.status, 'ACCEPTED');

    const rec1 = mockRes();
    await merchantActionsHandler({
      method: 'POST',
      headers: { authorization: `Bearer ${tokenA}` },
      body: { action: 'RECEIVE_PO', data: { purchaseOrderId: poId } }
    }, rec1);
    assert.equal(rec1.statusCode, 200);
    assert.equal(dbState.products[0].variants[0].quantity, 15); // 10 + 5

    // Duplicate receive blocked (prevents double stock increase!)
    const rec2 = mockRes();
    await merchantActionsHandler({
      method: 'POST',
      headers: { authorization: `Bearer ${tokenA}` },
      body: { action: 'RECEIVE_PO', data: { purchaseOrderId: poId } }
    }, rec2);
    assert.equal(rec2.statusCode, 409);
    assert.equal(dbState.products[0].variants[0].quantity, 15);

    // Step 14-15: Process return and verify Net Sales in Merchant overview
    const retRes = mockRes();
    await merchantActionsHandler({
      method: 'POST',
      headers: { authorization: `Bearer ${tokenA}` },
      body: { action: 'RECORD_RETURN', data: { saleId: 'SALE-1', totalRefund: 30000, reason: 'Defective' } }
    }, retRes);
    assert.equal(retRes.statusCode, 200);

    const ovA = mockRes();
    await merchantOverviewHandler({ method: 'GET', headers: { authorization: `Bearer ${tokenA}` }, query: {} }, ovA);
    assert.equal(ovA.statusCode, 200);
    assert.equal(ovA.body.kpis.grossSales, 60000);
    assert.equal(ovA.body.kpis.returnsTotal, 30000);
    assert.equal(ovA.body.kpis.netSales, 30000);

    // Step 18-19: Tenant B attempts cross-tenant access to Tenant A -> 403 Forbidden
    const crossOv = mockRes();
    await merchantOverviewHandler({ method: 'GET', headers: { authorization: `Bearer ${tokenB}`, 'x-tenant-id': 'T-A' }, query: {} }, crossOv);
    assert.equal(crossOv.statusCode, 403);

    const crossPull = mockRes();
    await syncPullHandler({ method: 'GET', headers: { authorization: `Bearer ${tokenB}`, 'x-tenant-id': 'T-A' }, query: {} }, crossPull);
    assert.equal(crossPull.statusCode, 403);

    // AI Assistant endpoint requires confirmation and enforces auth
    const aiRes = mockRes();
    await aiParseHandler({ method: 'POST', headers: { authorization: `Bearer ${tokenA}` }, body: { text: 'type c cable 2 sell 300' } }, aiRes);
    assert.equal(aiRes.statusCode, 200);
    assert.equal(aiRes.body.requiresConfirmation, true);
    assert.equal(aiRes.body.parsed.intent, 'SALE');
  } finally {
    prisma.user.findFirst = origUserFindFirst;
    prisma.user.findUnique = origUserFindUnique;
    prisma.supplier.findFirst = origSupplierFindFirst;
    prisma.purchaseOrder.findFirst = origPoFindFirst;
    prisma.$transaction = origTx;
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.ALLOW_TEST_AUTH = 'true';
process.env.TEST_AUTH_SECRET = 'unit-test-secret-key';
process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = 'verify_tok_2026';

const { prisma } = await import('../src/lib/prisma.js');
const { default: mediaDownloadHandler } = await import('../src/pages/api/media/download.js');
const { default: merchantOverviewHandler } = await import('../src/pages/api/merchant/overview.js');
const { default: merchantActionsHandler } = await import('../src/pages/api/merchant/actions.js');
const { default: supplierPortalHandler } = await import('../src/pages/api/supplier/portal.js');
const { default: adminSaasHandler } = await import('../src/pages/api/admin/saas.js');
const { default: syncPushHandler } = await import('../src/pages/api/sync/push.js');
const { default: waSchedulerHandler } = await import('../src/pages/api/whatsapp/scheduler.js');
const { default: waWebhookHandler } = await import('../src/pages/api/whatsapp/webhook.js');

function makeToken(claims) {
  const now = Math.floor(Date.now() / 1000);
  const payloadB64 = Buffer.from(JSON.stringify({ exp: now + 3600, iat: now, ...claims })).toString('base64url');
  const sig = crypto.createHmac('sha256', process.env.TEST_AUTH_SECRET).update(payloadB64).digest('hex');
  return `test-jwt:${payloadB64}.${sig}`;
}

function mockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
    send(data) {
      this.body = data;
      return this;
    }
  };
  return res;
}

test('Unauthenticated requests are rejected with 401 across Merchant, Supplier, Admin, Sync, Media, and WhatsApp APIs', async () => {
  for (const [handler, method] of [
    [merchantOverviewHandler, 'GET'],
    [merchantActionsHandler, 'POST'],
    [supplierPortalHandler, 'GET'],
    [adminSaasHandler, 'GET'],
    [syncPushHandler, 'POST'],
    [mediaDownloadHandler, 'GET'],
    [waSchedulerHandler, 'POST']
  ]) {
    const res = mockRes();
    await handler({ method, headers: { 'x-operation-id': 'op1', 'x-event-type': 'SALE' }, query: {}, body: {} }, res);
    assert.equal(res.statusCode, 401);
  }
});

test('Multi-tenant isolation: Shop T-001 owner is blocked (403) from accessing Shop T-002 data or media', async () => {
  const origUserFindFirst = prisma.user.findFirst;
  prisma.user.findFirst = async () => ({
    id: 'owner-1',
    email: 'owner1@alpha.com',
    role: 'OWNER',
    tenantId: 'T-001',
    active: true,
    tenant: { id: 'T-001', status: 'ACTIVE', plan: 'MONTHLY_RENT', maxBranches: 2, maxDevices: 4 }
  });

  try {
    const token = makeToken({ sub: 'owner-1', email: 'owner1@alpha.com', email_verified: true });

    // 1. Cross-tenant header request on merchant overview
    const res1 = mockRes();
    await merchantOverviewHandler({
      method: 'GET',
      headers: { authorization: `Bearer ${token}`, 'x-tenant-id': 'T-002' },
      query: {}
    }, res1);
    assert.equal(res1.statusCode, 403);
    assert.match(res1.body.error, /Cross-tenant access denied/i);

    // 2. Cross-tenant media download
    const res2 = mockRes();
    await mediaDownloadHandler({
      method: 'GET',
      headers: { authorization: `Bearer ${token}` },
      query: { path: 'tenant/T-002/products/secret.png' }
    }, res2);
    assert.equal(res2.statusCode, 403);

    // 3. Path traversal attack on media download
    const res3 = mockRes();
    await mediaDownloadHandler({
      method: 'GET',
      headers: { authorization: `Bearer ${token}` },
      query: { path: 'tenant/T-001/../T-002/secret.png' }
    }, res3);
    assert.equal(res3.statusCode, 403);

    // 4. Non-superadmin blocked from Super Admin SaaS panel
    const res4 = mockRes();
    await adminSaasHandler({
      method: 'GET',
      headers: { authorization: `Bearer ${token}` },
      query: {}
    }, res4);
    assert.equal(res4.statusCode, 403);
  } finally {
    prisma.user.findFirst = origUserFindFirst;
  }
});

test('Cashier role is blocked from owner-only actions, and suspended shop is blocked', async () => {
  const origUserFindFirst = prisma.user.findFirst;
  try {
    prisma.user.findFirst = async () => ({
      id: 'cashier-1',
      email: 'cashier@alpha.com',
      role: 'CASHIER',
      tenantId: 'T-001',
      active: true,
      tenant: { id: 'T-001', status: 'ACTIVE', plan: 'MONTHLY_RENT', maxBranches: 2 }
    });
    const cashierToken = makeToken({ sub: 'cashier-1', email: 'cashier@alpha.com', email_verified: true });
    const res1 = mockRes();
    await merchantActionsHandler({
      method: 'POST',
      headers: { authorization: `Bearer ${cashierToken}` },
      query: {},
      body: { action: 'ADD_STAFF', data: { email: 'x@y.com' } }
    }, res1);
    assert.equal(res1.statusCode, 403);

    // Suspended shop check
    prisma.user.findFirst = async () => ({
      id: 'owner-susp',
      email: 'owner@susp.com',
      role: 'OWNER',
      tenantId: 'T-SUSP',
      active: true,
      tenant: { id: 'T-SUSP', status: 'SUSPENDED' }
    });
    const suspToken = makeToken({ sub: 'owner-susp', email: 'owner@susp.com', email_verified: true });
    const res2 = mockRes();
    await merchantOverviewHandler({
      method: 'GET',
      headers: { authorization: `Bearer ${suspToken}` },
      query: {}
    }, res2);
    assert.equal(res2.statusCode, 403);
    assert.match(res2.body.error, /suspended/i);
  } finally {
    prisma.user.findFirst = origUserFindFirst;
  }
});

test('Sync push deduplicates replayed operationId and rejects payload conflict (409)', async () => {
  const origUserFindFirst = prisma.user.findFirst;
  const origTx = prisma.$transaction;

  const storedEvents = new Map();
  prisma.user.findFirst = async () => ({
    id: 'owner-1',
    email: 'owner1@alpha.com',
    role: 'OWNER',
    tenantId: 'T-001',
    active: true,
    tenant: { id: 'T-001', status: 'ACTIVE' }
  });

  prisma.$transaction = async (fn) => {
    const tx = {
      $executeRaw: async () => {},
      outboxEvent: {
        findUnique: async ({ where }) => storedEvents.get(where.operationId) || null,
        create: async ({ data }) => {
          storedEvents.set(data.operationId, data);
          return data;
        }
      },
      sale: {
        create: async ({ data }) => ({ id: 'sale-uuid-1', ...data })
      }
    };
    return fn(tx);
  };

  try {
    const token = makeToken({ sub: 'owner-1', email: 'owner1@alpha.com', email_verified: true });
    const reqPayload = { sale_id: 1, total: 50000, cost: 30000, items: [], tenders: [] };

    // First push
    const r1 = mockRes();
    await syncPushHandler({
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'x-operation-id': 'OP-SYNC-1', 'x-event-type': 'SALE' },
      body: { ...reqPayload }
    }, r1);
    assert.equal(r1.statusCode, 200);
    assert.ok(r1.body.public_bill_url.includes('/bill/sale-uuid-1?token='));

    // Exact replay (lost-ACK scenario) -> 200 Already processed
    const r2 = mockRes();
    await syncPushHandler({
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'x-operation-id': 'OP-SYNC-1', 'x-event-type': 'SALE' },
      body: { ...storedEvents.get('OP-SYNC-1').payload }
    }, r2);
    assert.equal(r2.statusCode, 200);
    assert.equal(r2.body.message, 'Already processed');

    // Mutated payload under same operationId -> 409 Conflict
    const r3 = mockRes();
    await syncPushHandler({
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'x-operation-id': 'OP-SYNC-1', 'x-event-type': 'SALE' },
      body: { sale_id: 1, total: 99999 }
    }, r3);
    assert.equal(r3.statusCode, 409);
  } finally {
    prisma.user.findFirst = origUserFindFirst;
    prisma.$transaction = origTx;
  }
});

test('WhatsApp scheduler enforces opt-out, settlement skip, deduplication, rate limits, and never fakes SENT when unconfigured', async () => {
  const origUserFindFirst = prisma.user.findFirst;
  const origWaFindUnique = prisma.whatsAppMessageLog.findUnique;
  const origWaCount = prisma.whatsAppMessageLog.count;

  prisma.user.findFirst = async () => ({
    id: 'owner-1',
    email: 'owner1@alpha.com',
    role: 'OWNER',
    tenantId: 'T-001',
    active: true,
    tenant: { id: 'T-001', status: 'ACTIVE' }
  });
  prisma.whatsAppMessageLog.findUnique = async () => null;
  prisma.whatsAppMessageLog.count = async () => 0;

  try {
    const token = makeToken({ sub: 'owner-1', email: 'owner1@alpha.com', email_verified: true });

    // 1. Opt-out skipped
    const r1 = mockRes();
    await waSchedulerHandler({
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: { jobType: 'CUSTOMER_UDHAAR_REMINDER', recipient: '03001234567', amountDue: 50000, optInStatus: false }
    }, r1);
    assert.equal(r1.statusCode, 200);
    assert.equal(r1.body.status, 'SKIPPED_OPT_OUT');

    // 2. Settled account skipped
    const r2 = mockRes();
    await waSchedulerHandler({
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: { jobType: 'CUSTOMER_UDHAAR_REMINDER', recipient: '03001234567', amountDue: 0, isPaid: true }
    }, r2);
    assert.equal(r2.statusCode, 200);
    assert.equal(r2.body.status, 'SKIPPED_PAID');

    // 3. Duplicate key skipped
    prisma.whatsAppMessageLog.findUnique = async () => ({ id: 'existing-log' });
    const r3 = mockRes();
    await waSchedulerHandler({
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: { jobType: 'CUSTOMER_UDHAAR_REMINDER', recipient: '03001234567', amountDue: 50000 }
    }, r3);
    assert.equal(r3.statusCode, 200);
    assert.equal(r3.body.status, 'DUPLICATE_SKIPPED');

    // 4. Rate limit enforced (429)
    prisma.whatsAppMessageLog.findUnique = async () => null;
    prisma.whatsAppMessageLog.count = async () => 60;
    const r4 = mockRes();
    await waSchedulerHandler({
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: { jobType: 'CUSTOMER_UDHAAR_REMINDER', recipient: '03001234567', amountDue: 50000 }
    }, r4);
    assert.equal(r4.statusCode, 429);

    // 5. Unconfigured live provider returns DIRECT_WA_LINK fallback (never fakes SENT)
    prisma.whatsAppMessageLog.count = async () => 0;
    delete process.env.WHATSAPP_API_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    delete process.env.WHATSAPP_WORKER_URL;
    const r5 = mockRes();
    await waSchedulerHandler({
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: { jobType: 'CUSTOMER_UDHAAR_REMINDER', recipient: '03001234567', amountDue: 50000 }
    }, r5);
    assert.equal(r5.statusCode, 200);
    assert.notEqual(r5.body.status, 'SENT');
    assert.equal(r5.body.provider, 'DIRECT_WA_LINK');
    assert.ok(String(r5.body.waUrl || '').startsWith('https://wa.me/'));

    // 6. Webhook challenge verification
    const w1 = mockRes();
    await waWebhookHandler({
      method: 'GET',
      query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'verify_tok_2026', 'hub.challenge': 'CHALLENGE_OK' }
    }, w1);
    assert.equal(w1.statusCode, 200);
    assert.equal(w1.body, 'CHALLENGE_OK');

    const w2 = mockRes();
    await waWebhookHandler({
      method: 'GET',
      query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'wrong_token', 'hub.challenge': 'CHALLENGE_OK' }
    }, w2);
    assert.equal(w2.statusCode, 403);
  } finally {
    prisma.user.findFirst = origUserFindFirst;
    prisma.whatsAppMessageLog.findUnique = origWaFindUnique;
    prisma.whatsAppMessageLog.count = origWaCount;
  }
});

test('Supplier portal isolates unlinked suppliers and prevents unauthorized PO access', async () => {
  const origSupplierFindFirst = prisma.supplier.findFirst;
  const origPoFindFirst = prisma.purchaseOrder.findFirst;

  prisma.supplier.findFirst = async () => ({ id: 'SUP-1', name: 'Alpha Tech', email: 'sup1@tech.pk', userId: 'sup-uid-1' });
  prisma.purchaseOrder.findFirst = async () => null; // PO belongs to another supplier

  try {
    const supToken = makeToken({ sub: 'sup-uid-1', email: 'sup1@tech.pk', email_verified: true });
    const res = mockRes();
    await supplierPortalHandler({
      method: 'PATCH',
      headers: { authorization: `Bearer ${supToken}` },
      body: { action: 'UPDATE_PO_STATUS', data: { purchaseOrderId: 'PO-OTHER', status: 'ACCEPTED' } }
    }, res);
    assert.equal(res.statusCode, 404);
  } finally {
    prisma.supplier.findFirst = origSupplierFindFirst;
    prisma.purchaseOrder.findFirst = origPoFindFirst;
  }
});

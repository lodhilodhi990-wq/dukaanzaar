import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { buildEscPosReceiptBytes } from '../src/lib/usbPrinter.js';

process.env.NODE_ENV = 'test';
process.env.ALLOW_TEST_AUTH = 'true';
process.env.TEST_AUTH_SECRET = 'dukaanzaar-test-secret';

const { prisma } = await import('../src/lib/prisma.js');
const enterpriseHandler = (await import('../src/pages/api/merchant/enterprise.js')).default;

function signTestJwt(claims) {
  const payloadB64 = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', process.env.TEST_AUTH_SECRET).update(payloadB64).digest('hex');
  return `test-jwt:${payloadB64}.${sig}`;
}

function mockReqRes({ method = 'GET', headers = {}, body = {}, query = {} }) {
  const req = { method, headers, body, query };
  const out = { statusCode: 200, payload: null, headers: {} };
  const res = {
    setHeader(k, v) { out.headers[k] = v; },
    status(code) { out.statusCode = code; return this; },
    json(obj) { out.payload = obj; return this; },
    send(str) { out.payload = str; return this; }
  };
  return { req, res, out };
}

test('Enterprise API enforces 401 unauthenticated and 403 CASHIER RBAC on POST', async () => {
  const unauth = mockReqRes({ method: 'GET' });
  await enterpriseHandler(unauth.req, unauth.res);
  assert.equal(unauth.out.statusCode, 401);

  const origFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => ({ id: 'u-cash', email: 'cashier@shop.test', role: 'CASHIER', tenantId: 't-1', active: true });
  try {
    const cashierToken = signTestJwt({ uid: 'u-cash', email: 'cashier@shop.test', role: 'CASHIER', tenantId: 't-1' });
    const cashierPost = mockReqRes({
      method: 'POST',
      headers: { authorization: `Bearer ${cashierToken}` },
      body: { action: 'UPDATE_TAX_LOYALTY', data: { taxRatePercent: 18 } }
    });
    await enterpriseHandler(cashierPost.req, cashierPost.res);
    assert.equal(cashierPost.out.statusCode, 403);
  } finally {
    prisma.user.findUnique = origFindUnique;
  }
});

test('ESC/POS receipt formatter includes Tax/GST and Loyalty Points lines', () => {
  const bytes = buildEscPosReceiptBytes({
    shopName: 'DukaanZaar Mart',
    currency: 'PKR',
    receipt: {
      id: 'BILL-999',
      total: 1180,
      taxAmount: 180,
      taxLabel: 'GST',
      loyaltyRedeemed: 50,
      loyaltyEarned: 11,
      items: [{ name: 'Cooking Oil 1L', qty: 2, price: 525 }]
    }
  });
  const text = new TextDecoder().decode(bytes);
  assert.match(text, /GST/);
  assert.match(text, /LOYALTY REDEEMED/);
  assert.match(text, /POINTS EARNED/);
  assert.match(text, /\+11 pts/);
});

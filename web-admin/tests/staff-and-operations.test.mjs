import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

process.env.NODE_ENV = 'test';
process.env.ALLOW_TEST_AUTH = 'true';
process.env.TEST_AUTH_SECRET = 'dukaanzaar-test-secret';

const { prisma } = await import('../src/lib/prisma.js');
const staffHandler = (await import('../src/pages/api/merchant/staff.js')).default;
const opsHandler = (await import('../src/pages/api/merchant/operations.js')).default;

function signTestJwt(claims) {
  const payloadB64 = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', process.env.TEST_AUTH_SECRET).update(payloadB64).digest('hex');
  return `test-jwt:${payloadB64}.${sig}`;
}

function makeMockRes() {
  const res = { statusCode: 200, body: null };
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (d) => { res.body = d; return res; };
  return res;
}

test('Staff & Operations RBAC: Cashier blocked from adding staff (403) while /pos/operations route exists', async () => {
  const origFindFirst = prisma.user.findFirst;
  const nowSec = Math.floor(Date.now() / 1000);
  try {
    prisma.user.findFirst = async () => ({
      id: 'cashier_1',
      email: 'cashier@shop.pk',
      role: 'CASHIER',
      active: true,
      tenantId: 'SHOP-1',
      tenant: { id: 'SHOP-1', name: 'Shop 1', status: 'ACTIVE' },
      supplier: null
    });
    const tok = signTestJwt({ sub: 'cashier_1', email: 'cashier@shop.pk', email_verified: true, exp: nowSec + 600, iat: nowSec });
    const req = { method: 'POST', body: { email: 'new@shop.pk', role: 'CASHIER' }, headers: { authorization: `Bearer ${tok}` } };
    const res = makeMockRes();
    await staffHandler(req, res);
    assert.equal(res.statusCode, 403);

    assert.ok(fs.existsSync(path.join(process.cwd(), 'src/pages/pos/operations.js')));
    assert.ok(fs.existsSync(path.join(process.cwd(), 'src/components/pos/OperationsPanel.js')));
    assert.equal(typeof opsHandler, 'function');
  } finally {
    prisma.user.findFirst = origFindFirst;
  }
});

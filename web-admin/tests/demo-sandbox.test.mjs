import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { ensureDemoSandboxFresh, DEMO_TENANT_ID, DEMO_RESET_TTL_MS } from '../src/lib/demoSandbox.js';

process.env.NODE_ENV = 'test';
process.env.ALLOW_TEST_AUTH = 'true';
process.env.TEST_AUTH_SECRET = 'dukaanzaar-test-secret';

const { prisma } = await import('../src/lib/prisma.js');
const resetHandler = (await import('../src/pages/api/demo/reset.js')).default;

function signTestJwt(claims) {
  const payloadB64 = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', process.env.TEST_AUTH_SECRET).update(payloadB64).digest('hex');
  return `test-jwt:${payloadB64}.${sig}`;
}

function mockReqRes({ method = 'POST', headers = {}, body = {} }) {
  const req = { method, headers, body, query: {} };
  const out = { statusCode: 200, payload: null };
  const res = {
    status(c) { out.statusCode = c; return this; },
    json(d) { out.payload = d; return this; }
  };
  return { req, res, out };
}

test('Demo Sandbox auto-reset ignores real tenants and sets 4-hour TTL', async () => {
  assert.equal(DEMO_RESET_TTL_MS, 4 * 60 * 60 * 1000);
  const touched = await ensureDemoSandboxFresh(prisma, 'REAL-SHOP-123');
  assert.equal(touched, false);
});

test('POST /api/demo/reset rejects unauthenticated (401) and real-shop owners (403)', async () => {
  const unauth = mockReqRes({ method: 'POST' });
  await resetHandler(unauth.req, unauth.res);
  assert.equal(unauth.out.statusCode, 401);

  const origFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => ({ id: 'u-real', email: 'real@shop.pk', role: 'OWNER', tenantId: 'REAL-SHOP-123', active: true });
  try {
    const tok = signTestJwt({ uid: 'u-real', email: 'real@shop.pk', role: 'OWNER', tenantId: 'REAL-SHOP-123' });
    const res = mockReqRes({ method: 'POST', headers: { authorization: `Bearer ${tok}` } });
    await resetHandler(res.req, res.res);
    assert.equal(res.out.statusCode, 403);
    assert.notEqual('REAL-SHOP-123', DEMO_TENANT_ID);
  } finally {
    prisma.user.findUnique = origFindUnique;
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

process.env.NODE_ENV = 'test';
process.env.ALLOW_TEST_AUTH = 'true';
process.env.TEST_AUTH_SECRET = 'dukaanzaar-test-secret';

const { prisma } = await import('../src/lib/prisma.js');
const verifyHandler = (await import('../src/pages/api/auth/verify.js')).default;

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

test('Strict Admin-Provisioned Gmail Auth: blocks random unprovisioned Gmail with 403 and allows Admin-provisioned shop Gmail', async () => {
  const origFindFirst = prisma.user.findFirst;
  const nowSec = Math.floor(Date.now() / 1000);

  try {
    // 1. Random Gmail not in User table -> must be rejected with 403
    prisma.user.findFirst = async () => null;
    const randomTok = signTestJwt({
      sub: 'uid-random-999',
      email: 'random.stranger@gmail.com',
      email_verified: true,
      exp: nowSec + 600,
      iat: nowSec
    });
    const reqRandom = { method: 'GET', query: { role: 'merchant' }, headers: { authorization: `Bearer ${randomTok}` } };
    const resRandom = makeMockRes();
    await verifyHandler(reqRandom, resRandom);
    assert.equal(resRandom.statusCode, 403);
    assert.match(resRandom.body.error, /not been provisioned/i);

    // 2. Admin-provisioned Gmail -> must succeed with 200 and return tenant scope
    prisma.user.findFirst = async ({ where }) => {
      const emailFilter = where?.OR?.find((c) => c.email)?.email;
      if (emailFilter === 'shop.owner@gmail.com') {
        return {
          id: 'owner_1',
          email: 'shop.owner@gmail.com',
          role: 'OWNER',
          active: true,
          tenantId: 'SHOP-1',
          tenant: { id: 'SHOP-1', name: 'Ali Mobile', status: 'ACTIVE', mode: 'TECH', businessCategoryId: 'CAT-02', businessTypeId: 'BT_CAT02_MOBILE_ACCESSORIES_SHOP', enabledModules: ['TECHNOLOGY'] },
          supplier: null
        };
      }
      return null;
    };
    const ownerTok = signTestJwt({
      sub: 'firebase-uid-ali',
      email: 'shop.owner@gmail.com',
      email_verified: true,
      exp: nowSec + 600,
      iat: nowSec
    });
    const reqOwner = { method: 'GET', query: { role: 'merchant' }, headers: { authorization: `Bearer ${ownerTok}` } };
    const resOwner = makeMockRes();
    await verifyHandler(reqOwner, resOwner);
    assert.equal(resOwner.statusCode, 200);
    assert.equal(resOwner.body.ok, true);
    assert.equal(resOwner.body.tenantId, 'SHOP-1');
    assert.equal(resOwner.body.shopName, 'Ali Mobile');

    // 3. Supplier self-registration removed from AuthGate.js
    const authGateSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/AuthGate.js'), 'utf8');
    assert.equal(authGateSrc.includes('createUserWithEmailAndPassword'), false);
    assert.equal(authGateSrc.includes('/api/auth/verify'), true);
  } finally {
    prisma.user.findFirst = origFindFirst;
  }
});

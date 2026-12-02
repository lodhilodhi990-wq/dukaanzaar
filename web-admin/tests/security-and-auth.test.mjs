import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

process.env.NODE_ENV = 'test';
process.env.ALLOW_TEST_AUTH = 'true';
process.env.TEST_AUTH_SECRET = 'unit-test-secret-key';
process.env.RECEIPT_TOKEN_SECRET = 'test-receipt-hmac-secret';

const { verifyFirebaseIdToken, hashPin, verifyPin, safeEqual } = await import('../src/lib/auth.js');
const { generateServerSignedToken, verifyReceiptToken } = await import('../src/lib/receiptToken.js');

function makeTestJwt(claims) {
  const payloadB64 = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const sig = crypto.createHmac('sha256', process.env.TEST_AUTH_SECRET).update(payloadB64).digest('hex');
  return `test-jwt:${payloadB64}.${sig}`;
}

test('Firebase JWT verifier accepts valid unexpired test token and rejects expired/tampered tokens', async () => {
  const now = Math.floor(Date.now() / 1000);
  const validToken = makeTestJwt({ sub: 'u1', email: 'owner@alpha.pk', email_verified: true, exp: now + 3600 });
  const claims = await verifyFirebaseIdToken(validToken);
  assert.equal(claims.sub, 'u1');

  const expiredToken = makeTestJwt({ sub: 'u1', exp: now - 60 });
  await assert.rejects(() => verifyFirebaseIdToken(expiredToken), /expired/i);

  await assert.rejects(() => verifyFirebaseIdToken(validToken + 'tamper'), /signature/i);
  await assert.rejects(() => verifyFirebaseIdToken('not-a-jwt'), /Malformed JWT/);
});

test('PIN hashing uses PBKDF2-SHA256 with random salt and verifies timing-safely', () => {
  const hash1 = hashPin('4321');
  const hash2 = hashPin('4321');
  assert.notEqual(hash1, hash2); // unique random salt per hash
  assert.equal(verifyPin('4321', hash1), true);
  assert.equal(verifyPin('9999', hash1), false);
  assert.equal(verifyPin('', hash1), false);
  assert.equal(safeEqual('secret123', 'secret123'), true);
  assert.equal(safeEqual('secret123', 'secret124'), false);
});

test('Receipt HMAC token verification rejects tampering, expiry, and fallbacktoken backdoor', () => {
  const futureExp = Date.now() + 60_000;
  const token = generateServerSignedToken('sale-101', futureExp);
  assert.equal(verifyReceiptToken('sale-101', token).valid, true);
  assert.equal(verifyReceiptToken('sale-999', token).valid, false);
  assert.equal(verifyReceiptToken('sale-101', `sale-101_${futureExp}_fallbacktoken`).valid, false);

  const expiredToken = generateServerSignedToken('sale-101', Date.now() - 1000);
  const expRes = verifyReceiptToken('sale-101', expiredToken);
  assert.equal(expRes.valid, false);
  assert.equal(expRes.expired, true);
});

test('Secret scan: no private keys, service-role JWTs, or Meta tokens hardcoded in client/source files', () => {
  const roots = [
    path.join(process.cwd(), 'src'),
    path.join(process.cwd(), '..', 'whatsapp-worker', 'index.js'),
    path.join(process.cwd(), '..', 'app', 'src', 'main', 'java')
  ];

  const badPatterns = [
    /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
    /sk_live_[A-Za-z0-9]{16,}/,
    /EAA[A-Za-z0-9]{30,}/,
    /service_role.*eyJ[A-Za-z0-9_-]{20,}/
  ];

  function scanFile(filePath) {
    const content = fs.readFileSync(filePath, 'utf8');
    for (const pat of badPatterns) {
      assert.equal(pat.test(content), false, `Potential exposed secret matched ${pat} in ${filePath}`);
    }
  }

  function walk(target) {
    if (!fs.existsSync(target)) return;
    const stat = fs.statSync(target);
    if (stat.isFile()) {
      if (/\.(js|jsx|mjs|ts|java|xml)$/.test(target)) scanFile(target);
      return;
    }
    for (const entry of fs.readdirSync(target)) {
      walk(path.join(target, entry));
    }
  }

  for (const r of roots) walk(r);
});

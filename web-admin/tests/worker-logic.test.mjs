import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

// Pure helper checks mirroring whatsapp-worker/index.js security & session isolation
function sanitizeSessionId(rawId) {
  return String(rawId || 'saas_master').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function timingSafeMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function parseRomanUrduQuickEntry(text) {
  const m = text.trim().match(/^(\d+)\s+([a-zA-Z0-9\s-]+?)\s+(\d+(?:\.\d+)?)$/);
  if (!m) return null;
  return { qty: Number(m[1]), item: m[2].trim(), price: Number(m[3]) };
}

test('WhatsApp worker session ID sanitizer prevents path traversal across tenant sessions', () => {
  assert.equal(sanitizeSessionId('SHOP-101'), 'SHOP-101');
  assert.equal(sanitizeSessionId('../saas_master'), '___saas_master');
  assert.equal(sanitizeSessionId(''), 'saas_master');
});

test('WhatsApp worker secret auth rejects invalid or mismatched secrets', () => {
  assert.equal(timingSafeMatch('super-worker-secret', 'super-worker-secret'), true);
  assert.equal(timingSafeMatch('super-worker-secret', 'wrong-secret'), false);
  assert.equal(timingSafeMatch('', 'super-worker-secret'), false);
});

test('WhatsApp Roman Urdu sales quick-entry parser extracts qty, item, and price', () => {
  assert.deepEqual(parseRomanUrduQuickEntry('2 Type-C Cable 450'), {
    qty: 2,
    item: 'Type-C Cable',
    price: 450
  });
  assert.equal(parseRomanUrduQuickEntry('Assalam-o-Alaikum price bata dein'), null);
});

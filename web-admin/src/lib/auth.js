import crypto from 'crypto';
import { prisma } from './prisma.js';

export const SUPER_ADMIN_EMAILS = new Set([
  'superadmin@dukaanzaar.pk',
  'umarhayatlodhi25@gmail.com'
]);

const FIREBASE_PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'dukaanzaar';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts = { certs: null, expiresAt: 0 };

function base64UrlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(b64, 'base64');
}

async function getGooglePublicCerts() {
  if (cachedCerts.certs && Date.now() < cachedCerts.expiresAt) {
    return cachedCerts.certs;
  }
  const resp = await fetch(GOOGLE_CERTS_URL);
  if (!resp.ok) {
    throw new Error(`Failed to fetch Firebase public keys: HTTP ${resp.status}`);
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  const certs = await resp.json();
  cachedCerts = { certs, expiresAt: Date.now() + ttlMs };
  return certs;
}

/**
 * Verifies a Firebase ID Token using Google's public X.509 certificates.
 * Strictly validates signature, issuer, audience, subject, and expiration.
 */
export async function verifyFirebaseIdToken(token) {
  if (!token || typeof token !== 'string') {
    throw new Error('Missing authentication token');
  }

  // Deterministic E2E/unit-test token verifier (strictly disabled in production)
  if (process.env.NODE_ENV !== 'production' && process.env.ALLOW_TEST_AUTH === 'true' && token.startsWith('test-jwt:')) {
    const raw = token.slice('test-jwt:'.length);
    const [payloadB64, sig] = raw.split('.');
    const testSecret = process.env.TEST_AUTH_SECRET || 'dukaanzaar-test-secret';
    const expected = crypto.createHmac('sha256', testSecret).update(payloadB64).digest('hex');
    if (!sig || !safeEqual(sig, expected)) {
      throw new Error('Invalid test token signature');
    }
    const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (claims.exp && claims.exp < Math.floor(Date.now() / 1000)) {
      throw new Error('Token expired');
    }
    return claims;
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'));
  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'));

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported JWT algorithm or missing kid');
  }

  const certs = await getGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Unknown signing key ID');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const validSig = verifier.verify(certPem, base64UrlDecode(sigB64));
  if (!validSig) {
    throw new Error('Invalid JWT signature');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Invalid token audience');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Invalid token issuer');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Missing token subject');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Authentication token expired');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Invalid token issued-at time');
  }

  return payload;
}

export function extractBearerToken(req) {
  const authHeader = req.headers.authorization || req.headers.Authorization || '';
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export function hashPin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.pbkdf2Sync(String(pin), salt, 100000, 32, 'sha256').toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPin(pin, storedHash) {
  if (!pin || !storedHash || !storedHash.includes(':')) return false;
  const [salt, originalHex] = storedHash.split(':');
  const derived = crypto.pbkdf2Sync(String(pin), salt, 100000, 32, 'sha256').toString('hex');
  return crypto.timingSafeEqual(Buffer.from(derived, 'hex'), Buffer.from(originalHex, 'hex'));
}

export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Authenticates the request and enforces Role-Based Access Control (RBAC) + Tenant Isolation.
 * Returns { claims, user, tenantId, supplier, role } or writes 401/403 and returns null.
 */
export async function requireApiAuth(req, res, { allowedRoles = [] } = {}) {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Missing Bearer token.' });
    return null;
  }

  let claims;
  try {
    claims = await verifyFirebaseIdToken(token);
  } catch (err) {
    res.status(401).json({ error: `Unauthorized: ${err.message}` });
    return null;
  }

  const email = (claims.email || '').toLowerCase();
  const isVerifiedSuperAdmin =
    Boolean(claims.email_verified) && SUPER_ADMIN_EMAILS.has(email);

  let dbUser = null;
  if (!isVerifiedSuperAdmin) {
    const cacheKey = `${claims.sub || ''}:${email}`;
    const cacheMap = (globalThis.__dzAuthUserCache = globalThis.__dzAuthUserCache || new Map());
    const cached = process.env.NODE_ENV === 'production' ? cacheMap.get(cacheKey) : null;
    if (cached && Date.now() - cached.ts < 15000) {
      dbUser = cached.user;
    } else {
      const queryUser = () =>
        prisma.user.findFirst({
          where: {
            OR: [{ id: claims.sub }, ...(email ? [{ email }] : [])]
          },
          include: { tenant: true, supplier: true }
        });

      let lastErr = null;
      for (const waitMs of [0, 200, 500]) {
        if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
        try {
          dbUser = await queryUser();
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
        }
      }
      if (lastErr) {
        console.error('[auth] DB lookup failed after retries:', lastErr?.message || lastErr);
        res.status(503).json({ error: 'Database temporarily busy while verifying user permissions. Please retry.' });
        return null;
      }
      if (process.env.NODE_ENV === 'production' && dbUser) {
        if (cacheMap.size > 500) cacheMap.clear();
        cacheMap.set(cacheKey, { user: dbUser, ts: Date.now() });
      }
    }
  }

  const effectiveRole = isVerifiedSuperAdmin
    ? 'SUPER_ADMIN'
    : dbUser?.role || null;

  if (!effectiveRole || (dbUser && !dbUser.active)) {
    res.status(403).json({ error: 'Forbidden: Your account has not been provisioned by DukaanZaar Super Admin.' });
    return null;
  }

  if (effectiveRole === 'SUPPLIER' && !dbUser?.supplierId) {
    res.status(403).json({ error: 'Forbidden: Supplier account is not linked to an approved supplier profile.' });
    return null;
  }

  // Ensure email-matched user is verified and matches the provisioned Gmail
  // (Admin/Owner-provisioned Email+Password accounts have sign_in_provider === 'password')
  if (!isVerifiedSuperAdmin && dbUser && dbUser.id !== claims.sub) {
    const signInProvider = claims.firebase?.sign_in_provider || '';
    if (claims.email_verified === false && signInProvider !== 'password') {
      res.status(403).json({ error: 'Forbidden: Email address is not verified.' });
      return null;
    }
    if (!email || dbUser.email.toLowerCase() !== email) {
      res.status(403).json({ error: 'Forbidden: Signed-in email does not match the provisioned shop account.' });
      return null;
    }
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(effectiveRole)) {
    res.status(403).json({ error: `Forbidden: Role ${effectiveRole} is not permitted for this endpoint.` });
    return null;
  }

  // Enforce strict tenant isolation for non-superadmin users
  const requestedTenantId = req.headers['x-tenant-id'] || req.query?.tenantId;
  if (effectiveRole !== 'SUPER_ADMIN' && effectiveRole !== 'SUPPLIER') {
    if (!dbUser?.tenantId) {
      res.status(403).json({ error: 'Forbidden: Account is not bound to any shop tenant.' });
      return null;
    }
    if (requestedTenantId && requestedTenantId !== dbUser.tenantId) {
      res.status(403).json({
        error: `Forbidden: Cross-tenant access denied for tenant '${requestedTenantId}'.`
      });
      return null;
    }
    if (dbUser.tenant?.status === 'SUSPENDED') {
      res.status(403).json({
        error: 'Shop subscription is suspended. Contact DukaanZaar support to reactivate.'
      });
      return null;
    }
  }

  return {
    claims,
    user: dbUser,
    role: effectiveRole,
    tenantId: effectiveRole === 'SUPER_ADMIN' ? (requestedTenantId || null) : (dbUser?.tenantId || null),
    supplier: dbUser?.supplier || null
  };
}

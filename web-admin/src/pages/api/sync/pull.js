import { prisma, withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { extractBearerToken, verifyFirebaseIdToken, safeEqual, SUPER_ADMIN_EMAILS } from '../../../lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ message: 'Method Not Allowed' });

  const headerTenantId = req.headers['x-tenant-id'];
  const syncSecretHeader = req.headers['x-sync-secret'];
  const bearer = extractBearerToken(req);

  let tenantId = null;

  try {
    if (bearer) {
      const claims = await verifyFirebaseIdToken(bearer).catch((err) => {
        res.status(401).json({ message: `Unauthorized: ${err.message}` });
        return null;
      });
      if (!claims) return;

      const email = (claims.email || '').toLowerCase();
      const isAdmin = Boolean(claims.email_verified) && SUPER_ADMIN_EMAILS.has(email);
      const dbUser = await prisma.user.findFirst({
        where: { OR: [{ id: claims.sub }, ...(email ? [{ email }] : [])] }
      });
      if (!isAdmin && (!dbUser || !dbUser.active)) {
        return res.status(403).json({ message: 'Forbidden: Unauthorized user.' });
      }
      if (!isAdmin && headerTenantId && headerTenantId !== dbUser.tenantId) {
        return res.status(403).json({ message: 'Forbidden: Cross-tenant sync pull denied.' });
      }
      tenantId = isAdmin ? headerTenantId : dbUser.tenantId;
    } else if (
      process.env.SYNC_API_SECRET &&
      syncSecretHeader &&
      safeEqual(String(syncSecretHeader), process.env.SYNC_API_SECRET)
    ) {
      tenantId = headerTenantId;
    } else {
      return res.status(401).json({ message: 'Unauthorized: Bearer token or sync secret required.' });
    }

    if (!tenantId) {
      return res.status(400).json({ message: 'Missing tenantId' });
    }

    const branchId = req.headers['x-branch-id'];
    const cursorId = req.query.cursor ? String(req.query.cursor) : null;

    const events = await withTenantContext(tenantId, (tx) =>
      tx.outboxEvent.findMany({
        where: {
          tenantId,
          ...(branchId ? { branchId: String(branchId) } : {})
        },
        take: 100,
        skip: cursorId ? 1 : 0,
        ...(cursorId ? { cursor: { id: cursorId } } : {}),
        orderBy: { createdAt: 'asc' }
      })
    );

    const nextCursor = events.length === 100 ? events[events.length - 1].id : null;
    return res.status(200).json({ events, nextCursor });
  } catch (e) {
    return handleApiError(res, e, 'Sync pull failed');
  }
}

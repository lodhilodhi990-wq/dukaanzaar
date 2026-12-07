import { withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';

export default async function handler(req, res) {
  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  if (!tenantId) {
    return res.status(400).json({ error: 'Tenant context is required.' });
  }

  if (req.method === 'GET') {
    try {
      const requests = await withTenantContext(tenantId, (tx) =>
        tx.categoryChangeRequest.findMany({
          where: { tenantId },
          orderBy: { createdAt: 'desc' },
          take: 30
        })
      );
      return res.status(200).json({ requests });
    } catch (e) {
      return handleApiError(res, e, 'Failed to load category change requests');
    }
  }

  if (req.method === 'POST') {
    const {
      primaryCategoryId,
      primaryBusinessTypeId,
      additionalCategoryIds = [],
      additionalBusinessTypeIds = [],
      requestedModules = [],
      reason = ''
    } = req.body || {};

    if (!primaryCategoryId || !primaryBusinessTypeId) {
      return res.status(400).json({ error: 'primaryCategoryId and primaryBusinessTypeId are required.' });
    }

    try {
      const created = await withTenantContext(tenantId, async (tx) => {
        const reqRow = await tx.categoryChangeRequest.create({
          data: {
            tenantId,
            requestedByEmail: authCtx.claims?.email || authCtx.user?.email || 'owner',
            primaryCategoryId: String(primaryCategoryId),
            primaryBusinessTypeId: String(primaryBusinessTypeId),
            additionalCategoryIds: Array.isArray(additionalCategoryIds) ? additionalCategoryIds : [],
            additionalBusinessTypeIds: Array.isArray(additionalBusinessTypeIds) ? additionalBusinessTypeIds : [],
            requestedModules: Array.isArray(requestedModules) ? requestedModules : [],
            reason: reason ? String(reason).trim() : null,
            status: 'PENDING'
          }
        });
        await tx.auditLog.create({
          data: {
            tenantId,
            actorEmail: authCtx.claims?.email || 'owner',
            action: 'CATEGORY_CHANGE_REQUESTED',
            target: `${primaryCategoryId} / ${primaryBusinessTypeId}`
          }
        });
        return reqRow;
      });
      return res.status(201).json({ ok: true, request: created });
    } catch (e) {
      return handleApiError(res, e, 'Failed to submit category change request');
    }
  }

  return res.status(405).json({ error: 'Method Not Allowed' });
}

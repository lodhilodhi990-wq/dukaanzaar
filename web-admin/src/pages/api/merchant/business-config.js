import { withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import { resolveMultiBusinessConfig } from '../../../lib/businessRegistry.js';

export default async function handler(req, res) {
  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  if (!tenantId) {
    return res.status(200).json({ requiresSetup: true, config: null });
  }

  if (req.method === 'GET') {
    try {
      const data = await withTenantContext(tenantId, async (tx) => {
        const [tenant, branches, requests] = await Promise.all([
          tx.tenant.findUnique({ where: { id: tenantId } }),
          tx.branch.findMany({ where: { tenantId, active: true } }),
          tx.categoryChangeRequest.findMany({
            where: { tenantId },
            orderBy: { createdAt: 'desc' },
            take: 20
          })
        ]);
        return { tenant, branches, requests };
      });
      if (!data.tenant) return res.status(404).json({ error: 'Shop tenant not found' });

      const resolved = resolveMultiBusinessConfig({
        primaryCategoryId: data.tenant.businessCategoryId,
        primaryBusinessTypeId: data.tenant.businessTypeId,
        additionalCategoryIds: Array.isArray(data.tenant.additionalCategoryIds) ? data.tenant.additionalCategoryIds : [],
        additionalBusinessTypeIds: Array.isArray(data.tenant.additionalBusinessTypeIds) ? data.tenant.additionalBusinessTypeIds : [],
        explicitModules: Array.isArray(data.tenant.enabledModules) ? data.tenant.enabledModules : null
      });

      return res.status(200).json({
        tenant: {
          id: data.tenant.id,
          name: data.tenant.name,
          plan: data.tenant.plan,
          status: data.tenant.status,
          mode: data.tenant.mode,
          pricePkr: data.tenant.pricePkr,
          maxBranches: data.tenant.maxBranches,
          maxDevices: data.tenant.maxDevices,
          maxStaff: data.tenant.maxStaff,
          registryVersion: data.tenant.registryVersion,
          subscriptionExpiresAt: data.tenant.subscriptionExpiresAt,
          trialEndsAt: data.tenant.trialEndsAt
        },
        config: resolved,
        branches: data.branches,
        changeRequests: data.requests
      });
    } catch (e) {
      return handleApiError(res, e, 'Failed to load merchant business configuration');
    }
  }

  return res.status(405).json({ error: 'Method Not Allowed' });
}

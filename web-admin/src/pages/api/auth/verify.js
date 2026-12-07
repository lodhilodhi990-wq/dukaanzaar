import { requireApiAuth } from '../../../lib/auth.js';

/**
 * Verifies that the authenticated Firebase user has an active,
 * Super-Admin-provisioned account in DukaanZaar for the requested portal role.
 * Unprovisioned random Gmail users are strictly rejected with 403.
 */
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method Not Allowed' });

  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPPLIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const requestedRole = String(req.query.role || 'merchant').toLowerCase();
  if (requestedRole === 'superadmin' && authCtx.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'Forbidden: Super Admin access only.' });
  }
  if (requestedRole === 'supplier' && !['SUPPLIER', 'SUPER_ADMIN'].includes(authCtx.role)) {
    return res.status(403).json({ error: 'Forbidden: Only Admin-provisioned Supplier accounts can access the Supplier Portal.' });
  }
  if (requestedRole === 'merchant' && !['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN'].includes(authCtx.role)) {
    return res.status(403).json({ error: 'Forbidden: Only Admin-provisioned Shop accounts can access the Shop POS Portal.' });
  }

  const t = authCtx.user?.tenant || null;
  return res.status(200).json({
    ok: true,
    role: authCtx.role,
    email: authCtx.claims?.email || authCtx.user?.email || '',
    tenantId: authCtx.tenantId,
    shopName: t?.name || null,
    mode: t?.mode || null,
    businessCategoryId: t?.businessCategoryId || null,
    businessTypeId: t?.businessTypeId || null,
    additionalCategoryIds: Array.isArray(t?.additionalCategoryIds) ? t.additionalCategoryIds : [],
    additionalBusinessTypeIds: Array.isArray(t?.additionalBusinessTypeIds) ? t.additionalBusinessTypeIds : [],
    enabledModules: Array.isArray(t?.enabledModules) ? t.enabledModules : [],
    registryVersion: t?.registryVersion || '3.0.0',
    supplierId: authCtx.supplier?.id || null,
    supplierName: authCtx.supplier?.name || null
  });
}

import { prisma, handleApiError } from '../../lib/prisma';
import { requireApiAuth } from '../../lib/auth';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method Not Allowed' });

  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  try {
    if (authCtx.role === 'SUPER_ADMIN') {
      const tenants = await prisma.tenant.findMany({
        where: { id: { not: 'SUPPLIER-POOL' } },
        include: { branches: true },
        orderBy: { createdAt: 'desc' }
      });
      return res.status(200).json({ tenants });
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: authCtx.tenantId },
      include: { branches: true }
    });
    return res.status(200).json({ tenants: tenant ? [tenant] : [] });
  } catch (err) {
    return handleApiError(res, err, 'Failed to fetch tenant');
  }
}

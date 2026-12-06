import { prisma, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import { DEMO_TENANT_ID, resetDemoSandbox } from '../../../lib/demoSandbox.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  if (authCtx.role !== 'SUPER_ADMIN' && authCtx.tenantId !== DEMO_TENANT_ID) {
    return res.status(403).json({ error: 'Forbidden: Only Super Admin or Demo Sandbox account can reset demo data.' });
  }

  try {
    const result = await resetDemoSandbox(prisma);
    return res.status(200).json(result);
  } catch (e) {
    return handleApiError(res, e, 'Demo reset failed');
  }
}

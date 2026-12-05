import { prisma, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import { getInMemoryCatalogue, isTemplateAllowedForShop } from '../../../lib/catalogueEngine.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method Not Allowed' });

  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const businessTypeId = req.query.businessTypeId ? String(req.query.businessTypeId) : null;
  const enabledModules = req.query.modules
    ? String(req.query.modules).split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
    : [];
  const full = req.query.full === 'true';

  try {
    const latestVer = await prisma.catalogueVersion.findFirst({ orderBy: { version: 'desc' } });
    const allItems = getInMemoryCatalogue();
    const filtered = full
      ? allItems
      : allItems.filter((it) => isTemplateAllowedForShop(it, businessTypeId, enabledModules));

    return res.status(200).json({
      version: latestVer?.version || 1,
      publishedAt: latestVer?.publishedAt || new Date().toISOString(),
      businessTypeId,
      enabledModules,
      count: filtered.length,
      items: filtered
    });
  } catch (e) {
    return handleApiError(res, e, 'Failed to download offline catalogue pack');
  }
}

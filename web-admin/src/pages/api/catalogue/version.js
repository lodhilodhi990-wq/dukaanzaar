import { prisma, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import { applyAdminCors } from '../../../lib/cors.js';

export default async function handler(req, res) {
  if (applyAdminCors(req, res)) return;

  if (req.method === 'GET') {
    try {
      const [latest, versions, pendingCount, verifiedCount] = await Promise.all([
        prisma.catalogueVersion.findFirst({ orderBy: { version: 'desc' } }),
        prisma.catalogueVersion.findMany({ orderBy: { version: 'desc' }, take: 10 }),
        prisma.globalProduct.count({ where: { verificationStatus: 'PENDING_REVIEW' } }),
        prisma.globalProduct.count({ where: { verificationStatus: 'VERIFIED' } })
      ]);
      return res.status(200).json({
        latestVersion: latest?.version || 1,
        latest,
        versions,
        pendingReviewCount: pendingCount,
        verifiedProductCount: verifiedCount
      });
    } catch (e) {
      return handleApiError(res, e, 'Failed to read catalogue versions');
    }
  }

  if (req.method === 'POST') {
    const authCtx = await requireApiAuth(req, res, { allowedRoles: ['SUPER_ADMIN'] });
    if (!authCtx) return;

    const { notes = 'Super Admin Catalogue Release' } = req.body || {};
    try {
      const [latest, totalCategories, totalTypes, totalProducts] = await Promise.all([
        prisma.catalogueVersion.findFirst({ orderBy: { version: 'desc' } }),
        prisma.businessCategory.count({ where: { active: true } }),
        prisma.businessType.count({ where: { active: true } }),
        prisma.globalProduct.count({ where: { verificationStatus: 'VERIFIED' } })
      ]);
      const nextVersion = Number(latest?.version || 0) + 1;
      const published = await prisma.catalogueVersion.create({
        data: {
          version: nextVersion,
          publishedBy: authCtx.email || 'super-admin',
          notes: String(notes),
          totalCategories,
          totalTypes,
          totalProducts
        }
      });
      return res.status(200).json({ published });
    } catch (e) {
      return handleApiError(res, e, 'Failed to publish catalogue version');
    }
  }

  return res.status(405).json({ error: 'Method Not Allowed' });
}

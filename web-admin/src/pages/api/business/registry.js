import { prisma, handleApiError } from '../../../lib/prisma.js';
import { applyAdminCors } from '../../../lib/cors.js';
import {
  REGISTRY_VERSION,
  BUSINESS_CATEGORIES,
  BUSINESS_TYPES,
  SPECIALIZED_MODULES
} from '../../../lib/businessRegistry.js';

export default async function handler(req, res) {
  if (applyAdminCors(req, res)) return;
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method Not Allowed' });

  try {
    let dbCats = [];
    let dbTypes = [];
    let dbModules = [];
    let latestCatVer = null;
    try {
      [dbCats, dbTypes, dbModules, latestCatVer] = await Promise.all([
        prisma.businessCategory.findMany({
          where: { active: true },
          orderBy: { sortOrder: 'asc' },
          include: { _count: { select: { types: true } } }
        }),
        prisma.businessType.findMany({
          where: { active: true },
          orderBy: [{ categoryId: 'asc' }, { name: 'asc' }]
        }),
        prisma.businessModule.findMany({ where: { active: true } }),
        prisma.catalogueVersion.findFirst({ orderBy: { version: 'desc' } })
      ]);
    } catch {
      // Fallback cleanly to built-in v3.0.0 central registry when DB is unreachable
    }

    const categories = dbCats.length > 0
      ? dbCats.map((c) => ({ ...c, typeCount: c._count?.types || 0 }))
      : BUSINESS_CATEGORIES.map((c) => ({
          ...c,
          typeCount: BUSINESS_TYPES.filter((t) => t.categoryId === c.id).length
        }));
    const types = dbTypes.length > 0 ? dbTypes : BUSINESS_TYPES;
    const modules = dbModules.length > 0 ? dbModules : SPECIALIZED_MODULES;

    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    return res.status(200).json({
      registryVersion: REGISTRY_VERSION,
      catalogueVersion: latestCatVer?.version || 2,
      counts: {
        categories: categories.length,
        businessTypes: types.length,
        modules: modules.length
      },
      categories,
      types,
      modules
    });
  } catch (e) {
    return handleApiError(res, e, 'Failed to load central business registry');
  }
}

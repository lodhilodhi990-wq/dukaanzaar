import { prisma, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import { applyAdminCors } from '../../../lib/cors.js';
import { BUSINESS_CATEGORIES } from '../../../data/businessTaxonomy.js';

export default async function handler(req, res) {
  if (applyAdminCors(req, res)) return;

  if (req.method === 'GET') {
    try {
      let dbCats = [];
      try {
        dbCats = await prisma.businessCategory.findMany({
          where: { active: true },
          orderBy: { sortOrder: 'asc' },
          include: {
            _count: { select: { types: true } }
          }
        });
      } catch {
        // Fallback to built-in categories
      }
      const categories = dbCats.length > 0
        ? dbCats.map((c) => ({ ...c, typeCount: c._count?.types || 0 }))
        : BUSINESS_CATEGORIES.map((c) => ({ ...c, typeCount: 0 }));
      return res.status(200).json({ categories, count: categories.length });
    } catch (e) {
      return handleApiError(res, e, 'Failed to load business categories');
    }
  }

  if (req.method === 'POST' || req.method === 'PATCH') {
    const authCtx = await requireApiAuth(req, res, { allowedRoles: ['SUPER_ADMIN'] });
    if (!authCtx) return;

    const { id, code, name, urduName, description, icon, sortOrder, active } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Category name is required' });
    }
    const resolvedCode = String(code || id || `CAT-${Date.now().toString().slice(-4)}`).toUpperCase().trim();
    const resolvedId = String(id || resolvedCode).trim();

    try {
      const category = await prisma.businessCategory.upsert({
        where: { id: resolvedId },
        update: {
          name: String(name).trim(),
          urduName: urduName ? String(urduName).trim() : null,
          description: description ? String(description).trim() : null,
          icon: icon ? String(icon).trim() : '🏪',
          ...(sortOrder !== undefined ? { sortOrder: Number(sortOrder) } : {}),
          ...(active !== undefined ? { active: Boolean(active) } : {})
        },
        create: {
          id: resolvedId,
          code: resolvedCode,
          name: String(name).trim(),
          urduName: urduName ? String(urduName).trim() : null,
          description: description ? String(description).trim() : null,
          icon: icon ? String(icon).trim() : '🏪',
          sortOrder: Number(sortOrder || 99),
          active: active !== undefined ? Boolean(active) : true
        }
      });
      return res.status(200).json({ category });
    } catch (e) {
      return handleApiError(res, e, 'Failed to save business category');
    }
  }

  return res.status(405).json({ error: 'Method Not Allowed' });
}

import { prisma, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import { applyAdminCors } from '../../../lib/cors.js';
import { BUSINESS_TYPES, SPECIALIZED_MODULES } from '../../../data/businessTaxonomy.js';

export default async function handler(req, res) {
  if (applyAdminCors(req, res)) return;

  if (req.method === 'GET') {
    const categoryId = req.query.categoryId ? String(req.query.categoryId).trim() : null;
    try {
      const where = { active: true, ...(categoryId ? { categoryId } : {}) };
      let dbTypes = [];
      let dbModules = [];
      try {
        [dbTypes, dbModules] = await Promise.all([
          prisma.businessType.findMany({ where, orderBy: [{ categoryId: 'asc' }, { name: 'asc' }] }),
          prisma.businessModule.findMany({ where: { active: true } })
        ]);
      } catch {
        // Fallback to built-in types & modules
      }

      const types = dbTypes.length > 0
        ? dbTypes
        : (categoryId ? BUSINESS_TYPES.filter((t) => t.categoryId === categoryId) : BUSINESS_TYPES);
      const modules = dbModules.length > 0 ? dbModules : SPECIALIZED_MODULES;
      return res.status(200).json({ types, modules, count: types.length });
    } catch (e) {
      return handleApiError(res, e, 'Failed to load business types');
    }
  }

  if (req.method === 'POST' || req.method === 'PATCH') {
    const authCtx = await requireApiAuth(req, res, { allowedRoles: ['SUPER_ADMIN'] });
    if (!authCtx) return;

    const {
      id,
      code,
      categoryId,
      name,
      description,
      icon,
      defaultUnits = ['pcs'],
      enabledModules = [],
      fieldSchema = [],
      dashboardConfig = null,
      aiContextPrompt = null,
      receiptConfig = null,
      active = true
    } = req.body || {};

    if (!categoryId || !name) {
      return res.status(400).json({ error: 'categoryId and name are required' });
    }
    const slug = String(name).toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
    const resolvedCode = String(code || id || `BT_${String(categoryId).replace('-', '')}_${slug}`).trim();
    const resolvedId = String(id || resolvedCode).trim();

    try {
      const saved = await prisma.businessType.upsert({
        where: { id: resolvedId },
        update: {
          categoryId: String(categoryId),
          name: String(name).trim(),
          description: description ? String(description).trim() : null,
          icon: icon ? String(icon) : '🏪',
          defaultUnits,
          enabledModules,
          fieldSchema,
          dashboardConfig,
          aiContextPrompt,
          receiptConfig,
          active: Boolean(active),
          version: { increment: 1 }
        },
        create: {
          id: resolvedId,
          code: resolvedCode,
          categoryId: String(categoryId),
          name: String(name).trim(),
          description: description ? String(description).trim() : `${name} store`,
          icon: icon ? String(icon) : '🏪',
          defaultUnits,
          enabledModules,
          fieldSchema,
          dashboardConfig,
          aiContextPrompt: aiContextPrompt || `Business Type: ${name}. Modules: ${enabledModules.join(', ')}`,
          receiptConfig,
          active: Boolean(active),
          version: 1
        }
      });
      return res.status(200).json({ businessType: saved });
    } catch (e) {
      return handleApiError(res, e, 'Failed to save business type');
    }
  }

  return res.status(405).json({ error: 'Method Not Allowed' });
}

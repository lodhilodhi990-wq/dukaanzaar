import { prisma, handleApiError } from '../../../lib/prisma.js';
import { applyAdminCors } from '../../../lib/cors.js';
import { SPECIALIZED_MODULES } from '../../../lib/businessRegistry.js';

export default async function handler(req, res) {
  if (applyAdminCors(req, res)) return;
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method Not Allowed' });

  try {
    let dbModules = [];
    try {
      dbModules = await prisma.businessModule.findMany({ where: { active: true } });
    } catch {
      // Fallback to built-in modules
    }
    const modules = dbModules.length > 0 ? dbModules : SPECIALIZED_MODULES;
    return res.status(200).json({ modules, count: modules.length });
  } catch (e) {
    return handleApiError(res, e, 'Failed to load business modules');
  }
}

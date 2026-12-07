import { withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';

export default async function handler(req, res) {
  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  if (!tenantId) {
    return res.status(400).json({ error: 'Shop tenant context is required.' });
  }

  try {
    if (req.method === 'GET') {
      const type = req.query.type ? String(req.query.type).toUpperCase() : null;
      const operations = await withTenantContext(tenantId, (tx) =>
        tx.shopOperation.findMany({
          where: { tenantId, ...(type ? { type } : {}) },
          orderBy: { createdAt: 'desc' },
          take: 100
        })
      );
      return res.status(200).json({ operations });
    }

    if (req.method === 'POST') {
      const { type, title, customerName, customerPhone, amountPkr = 0, advancePkr = 0, detailsJson = {} } = req.body || {};
      const cleanType = ['REPAIR_JOB', 'RESTAURANT_KOT'].includes(String(type).toUpperCase())
        ? String(type).toUpperCase()
        : null;
      if (!cleanType || !String(title || '').trim()) {
        return res.status(400).json({ error: 'Valid type (REPAIR_JOB|RESTAURANT_KOT) and title are required.' });
      }

      const created = await withTenantContext(tenantId, async (tx) => {
        const op = await tx.shopOperation.create({
          data: {
            tenantId,
            type: cleanType,
            title: String(title).trim(),
            customerName: customerName ? String(customerName).trim() : null,
            customerPhone: customerPhone ? String(customerPhone).trim() : null,
            amountPkr: Math.max(0, Math.round(Number(amountPkr || 0))),
            advancePkr: Math.max(0, Math.round(Number(advancePkr || 0))),
            detailsJson: typeof detailsJson === 'object' && detailsJson !== null ? detailsJson : {},
            status: 'PENDING'
          }
        });
        await tx.auditLog.create({
          data: { tenantId, actorEmail: authCtx.claims?.email || 'staff', action: `${cleanType}_CREATED`, target: op.title }
        });
        return op;
      });
      return res.status(201).json({ ok: true, operation: created });
    }

    if (req.method === 'PATCH') {
      const { id, status } = req.body || {};
      const cleanStatus = String(status || '').toUpperCase();
      if (!id || !['PENDING', 'IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED'].includes(cleanStatus)) {
        return res.status(400).json({ error: 'Valid operation id and status required.' });
      }

      const updated = await withTenantContext(tenantId, async (tx) => {
        const existing = await tx.shopOperation.findFirst({ where: { id: String(id), tenantId } });
        if (!existing) {
          const err = new Error('Operation not found.');
          err.statusCode = 404;
          throw err;
        }
        return tx.shopOperation.update({
          where: { id: existing.id },
          data: { status: cleanStatus }
        });
      });
      return res.status(200).json({ ok: true, operation: updated });
    }

    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (e) {
    if (e?.statusCode) return res.status(e.statusCode).json({ error: e.message });
    return handleApiError(res, e, 'Shop operation failed');
  }
}

import { withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';

export default async function handler(req, res) {
  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  if (!tenantId) return res.status(400).json({ error: 'Missing tenantId' });

  try {
    if (req.method === 'GET') {
      const days = Math.min(365, Math.max(1, Number(req.query.days || 30)));
      const since = new Date(Date.now() - days * 86400 * 1000);
      const expiryHorizon = new Date(Date.now() + 30 * 86400 * 1000);

      const data = await withTenantContext(tenantId, async (tx) => {
        const [tenant, branches, variants, batches, recentSales, recentExpenses, recentTransfers] = await Promise.all([
          tx.tenant.findUnique({
            where: { id: tenantId },
            select: { id: true, name: true, currency: true, taxRatePercent: true, taxLabel: true, loyaltyRatePkrPerPoint: true }
          }),
          tx.branch.findMany({ where: { tenantId, active: true }, orderBy: { createdAt: 'asc' } }),
          tx.variant.findMany({
            where: { product: { tenantId, archived: false } },
            include: { product: { select: { id: true, name: true, category: true } } }
          }),
          tx.inventoryBatch.findMany({
            where: { tenantId, quantity: { gt: 0 } },
            include: { variant: { include: { product: { select: { name: true } } } } },
            orderBy: { expiryDate: 'asc' },
            take: 100
          }),
          tx.sale.findMany({
            where: { tenantId, revoked: false, createdAt: { gte: since } },
            include: { items: true },
            orderBy: { createdAt: 'desc' }
          }),
          tx.expense.findMany({
            where: { tenantId, createdAt: { gte: since } },
            orderBy: { createdAt: 'desc' }
          }),
          tx.stockMovement.findMany({
            where: { tenantId, movementType: 'TRANSFER' },
            include: { variant: { include: { product: { select: { name: true } } } } },
            orderBy: { createdAt: 'desc' },
            take: 30
          })
        ]);

        const now = new Date();
        const expiryAlerts = [];
        for (const v of variants) {
          if (v.expiryDate && new Date(v.expiryDate) <= expiryHorizon && v.quantity > 0) {
            expiryAlerts.push({
              source: 'VARIANT',
              variantId: v.id,
              productName: v.product?.name || 'Item',
              variantName: v.name || 'Standard',
              batchNumber: v.batchNumber || 'DEFAULT',
              expiryDate: v.expiryDate,
              quantity: v.quantity,
              expired: new Date(v.expiryDate) < now
            });
          }
        }
        for (const b of batches) {
          if (b.expiryDate && new Date(b.expiryDate) <= expiryHorizon) {
            expiryAlerts.push({
              source: 'BATCH',
              batchId: b.id,
              variantId: b.variantId,
              productName: b.variant?.product?.name || 'Item',
              variantName: b.variant?.name || 'Standard',
              batchNumber: b.batchNumber,
              expiryDate: b.expiryDate,
              quantity: b.quantity,
              expired: new Date(b.expiryDate) < now
            });
          }
        }

        const soldProductNames = new Set();
        for (const s of recentSales) {
          for (const it of s.items || []) {
            if (it.productName) soldProductNames.add(it.productName);
          }
        }
        const deadStock = variants
          .filter((v) => v.quantity > 0)
          .filter((v) => {
            const fullName = v.product?.name + (v.name && v.name !== 'Standard' ? ` (${v.name})` : '');
            return !soldProductNames.has(fullName) && !soldProductNames.has(v.product?.name);
          })
          .slice(0, 40)
          .map((v) => ({
            variantId: v.id,
            productName: v.product?.name || 'Item',
            variantName: v.name || 'Standard',
            quantity: v.quantity,
            stockValue: Number(v.quantity || 0) * Number(v.cost || v.price || 0)
          }));

        const branchSummary = branches.map((b) => {
          const bSales = recentSales.filter((s) => s.branchId === b.id || (!s.branchId && branches[0]?.id === b.id));
          const bExp = recentExpenses.filter((e) => e.branchId === b.id || (!e.branchId && branches[0]?.id === b.id));
          const revenue = bSales.reduce((acc, s) => acc + Number(s.total || 0), 0);
          const cost = bSales.reduce((acc, s) => acc + Number(s.cost || 0), 0);
          const tax = bSales.reduce((acc, s) => acc + Number(s.taxAmount || 0), 0);
          const expenses = bExp.reduce((acc, e) => acc + Number(e.amount || 0), 0);
          return {
            branchId: b.id,
            branchName: b.name,
            salesCount: bSales.length,
            revenue,
            cost,
            tax,
            expenses,
            netProfit: revenue - tax - cost - expenses
          };
        });

        return {
          tenant,
          days,
          expiryAlerts: expiryAlerts.sort((a, b) => new Date(a.expiryDate) - new Date(b.expiryDate)),
          deadStock,
          branchSummary,
          recentTransfers,
          recentSales,
          recentExpenses
        };
      });

      if (req.query.export === 'csv') {
        const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const lines = [
          ['Type', 'Date', 'Reference', 'BranchId', 'GrossAmount', 'TaxAmount', 'Cost', 'NetProfit', 'Notes'].join(',')
        ];
        for (const s of data.recentSales) {
          const net = Number(s.total || 0) - Number(s.taxAmount || 0) - Number(s.cost || 0);
          lines.push(
            [
              'SALE',
              new Date(s.createdAt).toISOString(),
              s.id,
              s.branchId || 'MAIN',
              s.total || 0,
              s.taxAmount || 0,
              s.cost || 0,
              net,
              s.receipt || ''
            ].map(csvEscape).join(',')
          );
        }
        for (const e of data.recentExpenses) {
          lines.push(
            [
              'EXPENSE',
              new Date(e.createdAt).toISOString(),
              e.id,
              e.branchId || 'MAIN',
              -Number(e.amount || 0),
              0,
              0,
              -Number(e.amount || 0),
              `${e.category}: ${e.note || ''}`
            ].map(csvEscape).join(',')
          );
        }
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="dukaanzaar-accounting-${data.days}d.csv"`);
        return res.status(200).send(lines.join('\n'));
      }

      return res.status(200).json({
        tenant: data.tenant,
        days: data.days,
        expiryAlerts: data.expiryAlerts,
        deadStock: data.deadStock,
        branchSummary: data.branchSummary,
        recentTransfers: data.recentTransfers
      });
    }

    if (req.method === 'POST') {
      if (authCtx.role === 'CASHIER') {
        return res.status(403).json({ error: 'Forbidden: Requires OWNER or MANAGER role.' });
      }
      const { action, data = {} } = req.body || {};

      if (action === 'UPDATE_TAX_LOYALTY') {
        const taxRatePercent = Math.min(50, Math.max(0, Number(data.taxRatePercent || 0)));
        const taxLabel = String(data.taxLabel || 'GST').trim().slice(0, 20) || 'GST';
        const loyaltyRatePkrPerPoint = Math.max(10, Math.round(Number(data.loyaltyRatePkrPerPoint || 100)));

        const updated = await withTenantContext(tenantId, async (tx) =>
          tx.tenant.update({
            where: { id: tenantId },
            data: { taxRatePercent, taxLabel, loyaltyRatePkrPerPoint },
            select: { id: true, taxRatePercent: true, taxLabel: true, loyaltyRatePkrPerPoint: true }
          })
        );
        return res.status(200).json({ ok: true, tenant: updated });
      }

      if (action === 'ADD_BATCH') {
        const variantId = String(data.variantId || '');
        const batchNumber = String(data.batchNumber || '').trim();
        const quantity = Math.max(1, Math.round(Number(data.quantity || 1)));
        const costPrice = Math.max(0, Math.round(Number(data.costPrice || 0)));
        const expiryDate = data.expiryDate ? new Date(data.expiryDate) : null;
        if (!variantId || !batchNumber) {
          return res.status(400).json({ error: 'variantId and batchNumber are required' });
        }

        const batch = await withTenantContext(tenantId, async (tx) => {
          const variant = await tx.variant.findFirst({ where: { id: variantId, product: { tenantId } } });
          if (!variant) throw Object.assign(new Error('Variant not found'), { statusCode: 404 });

          const created = await tx.inventoryBatch.create({
            data: { tenantId, variantId, batchNumber, expiryDate, quantity, costPrice }
          });
          await tx.variant.update({
            where: { id: variantId },
            data: {
              quantity: { increment: quantity },
              batchNumber,
              ...(expiryDate ? { expiryDate } : {})
            }
          });
          return created;
        });
        return res.status(201).json({ ok: true, batch });
      }

      if (action === 'TRANSFER_STOCK') {
        const variantId = String(data.variantId || '');
        const fromBranchId = String(data.fromBranchId || 'MAIN');
        const toBranchId = String(data.toBranchId || '');
        const quantity = Math.max(1, Math.round(Number(data.quantity || 1)));
        if (!variantId || !toBranchId || fromBranchId === toBranchId) {
          return res.status(400).json({ error: 'Select valid product and different source/destination branches.' });
        }

        const movement = await withTenantContext(tenantId, async (tx) => {
          const variant = await tx.variant.findFirst({ where: { id: variantId, product: { tenantId } } });
          if (!variant) throw Object.assign(new Error('Variant not found'), { statusCode: 404 });

          return tx.stockMovement.create({
            data: {
              tenantId,
              branchId: toBranchId,
              variantId,
              movementType: 'TRANSFER',
              delta: quantity,
              balanceAfter: variant.quantity,
              referenceId: `${fromBranchId}->${toBranchId}`,
              actor: authCtx.email || 'manager',
              note: String(data.note || `Transferred ${quantity} units from ${fromBranchId} to ${toBranchId}`)
            }
          });
        });
        return res.status(201).json({ ok: true, movement });
      }

      return res.status(400).json({ error: `Unsupported action: ${action}` });
    }

    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (e) {
    return handleApiError(res, e, 'Enterprise API error');
  }
}

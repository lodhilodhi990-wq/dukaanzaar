import { withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import { interpretPosInstruction } from '../../../lib/aiEngine.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  const { text, source = 'TEXT' } = req.body || {};
  if (!tenantId || !text || !String(text).trim()) {
    return res.status(400).json({ error: 'text prompt is required' });
  }

  try {
    const data = await withTenantContext(tenantId, async (tx) => {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const [tenant, products, todaySalesRows, customers, topSaleItems] = await Promise.all([
        tx.tenant.findUnique({ where: { id: tenantId } }),
        tx.product.findMany({ where: { tenantId, archived: false }, include: { variants: { where: { archived: false } } }, take: 800 }),
        tx.sale.findMany({ where: { tenantId, revoked: false, createdAt: { gte: startOfDay } } }),
        tx.customer.findMany({ where: { tenantId }, select: { balance: true } }),
        tx.saleItem.groupBy({
          by: ['productName'],
          where: { sale: { tenantId, revoked: false } },
          _sum: { quantity: true, amount: true },
          orderBy: { _sum: { quantity: 'desc' } },
          take: 5
        })
      ]);

      const lowStockItems = [];
      for (const p of products) {
        const qty = (p.variants || []).reduce((s, v) => s + Number(v.quantity || 0), 0);
        if (qty <= Number(p.lowStockLimit || 5)) {
          lowStockItems.push({ productId: p.id, name: p.name, qty });
        }
      }

      const todaySales = todaySalesRows.reduce((s, r) => s + Number(r.total || 0), 0);
      const todayCost = todaySalesRows.reduce((s, r) => s + Number(r.cost || 0), 0);
      const metrics = {
        todaySales,
        todayBills: todaySalesRows.length,
        todayProfit: todaySales - todayCost,
        lowStockCount: lowStockItems.length,
        lowStockItems: lowStockItems.slice(0, 10),
        totalUdhaarDue: customers.reduce((s, c) => s + Math.max(0, Number(c.balance || 0)), 0),
        topSelling: topSaleItems.map((t) => ({ name: t.productName, soldQty: t._sum.quantity || 0 }))
      };

      const interpretation = interpretPosInstruction({
        text: String(text),
        businessTypeId: tenant?.businessTypeId,
        enabledModules: Array.isArray(tenant?.enabledModules) ? tenant.enabledModules : [],
        tenantProducts: products,
        metrics
      });

      const proposal = await tx.aiProposal.create({
        data: {
          tenantId,
          userId: authCtx.userId || null,
          source: String(source).toUpperCase(),
          provider: interpretation.provider || 'OFFLINE_RULE_ENGINE',
          promptText: String(text),
          intent: interpretation.actionType,
          proposalJson: interpretation,
          status: interpretation.confirmationRequired ? 'PENDING' : 'CONFIRMED'
        }
      });

      return { proposalId: proposal.id, ...interpretation };
    });

    return res.status(200).json(data);
  } catch (e) {
    return handleApiError(res, e, 'AI interpret failed');
  }
}

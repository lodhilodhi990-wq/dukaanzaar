import { withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method Not Allowed' });

  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  if (!tenantId) return res.status(400).json({ error: 'Missing tenantId' });

  const days = Math.min(365, Math.max(1, Number(req.query.days || 30)));
  const since = new Date(Date.now() - days * 24 * 3600 * 1000);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  try {
    const summary = await withTenantContext(tenantId, async (tx) => {
      const [sales, expenses, returns, products, customers, recentMovements, suppliers] = await Promise.all([
        tx.sale.findMany({
          where: { tenantId, revoked: false, createdAt: { gte: since } },
          include: { items: true, tenders: true }
        }),
        tx.expense.findMany({ where: { tenantId, createdAt: { gte: since } } }),
        tx.saleReturn.findMany({ where: { tenantId, createdAt: { gte: since } } }),
        tx.product.findMany({
          where: { tenantId, archived: false },
          include: { variants: { where: { archived: false } } }
        }),
        tx.customer.findMany({ where: { tenantId } }),
        tx.stockMovement.findMany({ where: { tenantId }, orderBy: { createdAt: 'desc' }, take: 30 }),
        tx.purchaseOrder.findMany({ where: { tenantId, createdAt: { gte: since } } })
      ]);

      let periodRevenue = 0;
      let periodCost = 0;
      let todayRevenue = 0;
      let todayCost = 0;
      let todayBills = 0;
      const tenderTotals = {};
      const itemSalesMap = {};

      for (const s of sales) {
        const rev = Number(s.total || 0);
        const cst = Number(s.cost || 0);
        periodRevenue += rev;
        periodCost += cst;
        if (new Date(s.createdAt) >= startOfToday) {
          todayRevenue += rev;
          todayCost += cst;
          todayBills++;
        }
        for (const t of s.tenders || []) {
          tenderTotals[t.method] = (tenderTotals[t.method] || 0) + Number(t.amount || 0);
        }
        for (const it of s.items || []) {
          itemSalesMap[it.productName] = (itemSalesMap[it.productName] || 0) + Number(it.quantity || 0);
        }
      }

      const periodExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
      const periodRefunds = returns.reduce((s, r) => s + Number(r.totalRefund || 0), 0);
      const grossProfit = periodRevenue - periodCost - periodRefunds;
      const netProfit = grossProfit - periodExpenses;

      let inventoryRetailValue = 0;
      let inventoryCostValue = 0;
      const lowStockItems = [];
      const expiringSoon = [];
      const now = Date.now();
      const thirtyDaysMs = 30 * 24 * 3600 * 1000;

      for (const p of products) {
        let pQty = 0;
        for (const v of p.variants || []) {
          const q = Number(v.quantity || 0);
          pQty += q;
          inventoryRetailValue += q * Number(v.price || 0);
          inventoryCostValue += q * Number(v.cost || 0);
          if (v.expiryDate) {
            const expMs = new Date(v.expiryDate).getTime();
            if (expMs - now <= thirtyDaysMs) {
              expiringSoon.push({
                productId: p.id,
                name: p.name,
                batchNumber: v.batchNumber,
                expiryDate: v.expiryDate,
                expired: expMs < now,
                qty: q
              });
            }
          }
        }
        if (pQty <= Number(p.lowStockLimit || 5)) {
          lowStockItems.push({ productId: p.id, name: p.name, qty: pQty, limit: p.lowStockLimit || 5 });
        }
      }

      const totalUdhaarDue = customers.reduce((s, c) => s + Math.max(0, Number(c.balance || 0)), 0);
      const topSelling = Object.entries(itemSalesMap)
        .map(([name, soldQty]) => ({ name, soldQty }))
        .sort((a, b) => b.soldQty - a.soldQty)
        .slice(0, 10);

      return {
        days,
        todayRevenue,
        todayProfit: todayRevenue - todayCost,
        todayBills,
        periodRevenue,
        periodCost,
        periodExpenses,
        periodRefunds,
        grossProfit,
        netProfit,
        totalProducts: products.length,
        inventoryRetailValue,
        inventoryCostValue,
        lowStockCount: lowStockItems.length,
        lowStockItems: lowStockItems.slice(0, 20),
        expiringSoon: expiringSoon.slice(0, 20),
        totalUdhaarDue,
        customerCount: customers.length,
        purchaseOrderCount: suppliers.length,
        tenderTotals,
        topSelling,
        recentMovements
      };
    });

    return res.status(200).json(summary);
  } catch (e) {
    return handleApiError(res, e, 'Failed to generate financial summary');
  }
}

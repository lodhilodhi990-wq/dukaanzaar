import { prisma, withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import { DEMO_TENANT_ID, ensureDemoSandboxFresh } from '../../../lib/demoSandbox.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method Not Allowed' });

  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  if (!tenantId) {
    return res.status(400).json({ error: 'Tenant ID is required for Merchant Portal.' });
  }

  const branchId = req.query.branchId && req.query.branchId !== 'ALL' ? String(req.query.branchId) : null;
  const fromDate = req.query.from ? new Date(String(req.query.from)) : null;
  const toDate = req.query.to ? new Date(String(req.query.to)) : null;

  const dateFilter = {};
  if (fromDate && !isNaN(fromDate.getTime())) dateFilter.gte = fromDate;
  if (toDate && !isNaN(toDate.getTime())) {
    const end = new Date(toDate);
    end.setHours(23, 59, 59, 999);
    dateFilter.lte = end;
  }
  const hasDateFilter = Object.keys(dateFilter).length > 0;

  try {
    if (tenantId === DEMO_TENANT_ID) {
      await ensureDemoSandboxFresh(prisma, tenantId);
    }
    const payload = await withTenantContext(tenantId, async (tx) => {
      const [
        tenant,
        branches,
        sales,
        returns,
        expenses,
        products,
        customers,
        tenantSuppliers,
        purchaseOrders,
        invoices,
        supplierPayments,
        staff,
        rentPayments,
        notifications
      ] = await Promise.all([
        tx.tenant.findUnique({ where: { id: tenantId } }),
        tx.branch.findMany({ where: { tenantId }, orderBy: { createdAt: 'asc' } }),
        tx.sale.findMany({
          where: {
            tenantId,
            ...(branchId ? { branchId } : {}),
            ...(hasDateFilter ? { createdAt: dateFilter } : {})
          },
          include: { items: true, tenders: true, branch: true },
          orderBy: { createdAt: 'desc' },
          take: 200
        }),
        tx.saleReturn.findMany({
          where: {
            tenantId,
            ...(hasDateFilter ? { createdAt: dateFilter } : {})
          },
          orderBy: { createdAt: 'desc' },
          take: 100
        }),
        tx.expense.findMany({
          where: {
            tenantId,
            ...(branchId ? { branchId } : {}),
            ...(hasDateFilter ? { createdAt: dateFilter } : {})
          },
          orderBy: { createdAt: 'desc' },
          take: 100
        }),
        tx.product.findMany({
          where: { tenantId, archived: false },
          include: { variants: { where: { archived: false } } },
          orderBy: { name: 'asc' }
        }),
        tx.customer.findMany({
          where: { tenantId },
          include: { ledgers: { orderBy: { createdAt: 'desc' }, take: 5 } },
          orderBy: { balance: 'desc' }
        }),
        tx.tenantSupplier.findMany({
          where: { tenantId },
          include: { supplier: true }
        }),
        tx.purchaseOrder.findMany({
          where: {
            tenantId,
            ...(branchId ? { branchId } : {})
          },
          include: { items: true, supplier: true },
          orderBy: { createdAt: 'desc' },
          take: 100
        }),
        tx.supplierInvoice.findMany({
          where: { tenantId },
          include: { supplier: true },
          orderBy: { createdAt: 'desc' }
        }),
        tx.supplierPayment.findMany({
          where: { tenantId },
          include: { supplier: true },
          orderBy: { createdAt: 'desc' },
          take: 100
        }),
        tx.user.findMany({
          where: { tenantId },
          select: { id: true, email: true, name: true, phone: true, role: true, active: true, createdAt: true },
          orderBy: { createdAt: 'asc' }
        }),
        tx.rentPayment.findMany({
          where: { tenantId },
          orderBy: { paidAt: 'desc' },
          take: 20
        }),
        tx.notification.findMany({
          where: { tenantId },
          orderBy: { createdAt: 'desc' },
          take: 30
        })
      ]);

      const grossSales = sales.reduce((s, x) => s + x.total, 0);
      const totalCost = sales.reduce((s, x) => s + x.cost, 0);
      const returnsTotal = returns.reduce((s, x) => s + x.totalRefund, 0);
      const expensesTotal = expenses.reduce((s, x) => s + x.amount, 0);
      const netSales = grossSales - returnsTotal;
      const grossProfit = netSales - totalCost;
      const netProfit = grossProfit - expensesTotal;

      const tenderBreakdown = { CASH: 0, EASYPAISA: 0, JAZZCASH: 0, UDHAAR: 0 };
      const tenders = [];
      for (const s of sales) {
        for (const t of s.tenders) {
          tenderBreakdown[t.method] = (tenderBreakdown[t.method] || 0) + t.amount;
          tenders.push({ ...t, localSaleId: s.localSaleId, saleCreatedAt: s.createdAt });
        }
      }

      const lowStockCount = products.reduce(
        (cnt, p) => cnt + p.variants.filter((v) => v.quantity <= 5).length,
        0
      );

      return {
        tenant,
        userRole: authCtx.role,
        branches,
        kpis: {
          grossSales,
          returnsTotal,
          netSales,
          totalCost,
          grossProfit,
          expensesTotal,
          netProfit,
          tenderBreakdown,
          lowStockCount,
          totalUdhaarOutstanding: customers.reduce((s, c) => s + c.balance, 0)
        },
        sales,
        tenders,
        returns,
        expenses,
        products,
        customers,
        suppliers: tenantSuppliers.map((ts) => ({ ...ts.supplier, linkStatus: ts.status })),
        purchaseOrders,
        invoices,
        supplierPayments,
        staff,
        rentPayments,
        notifications
      };
    });

    return res.status(200).json(payload);
  } catch (err) {
    return handleApiError(res, err, 'Failed to load Merchant Portal data');
  }
}

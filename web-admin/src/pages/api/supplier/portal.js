import { prisma, handleApiError } from '../../../lib/prisma.js';
import { extractBearerToken, verifyFirebaseIdToken, SUPER_ADMIN_EMAILS } from '../../../lib/auth.js';

async function resolveSupplierAuth(req, res) {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Missing Bearer token.' });
    return null;
  }

  let claims;
  try {
    claims = await verifyFirebaseIdToken(token);
  } catch (err) {
    res.status(401).json({ error: `Unauthorized: ${err.message}` });
    return null;
  }

  const email = (claims.email || '').toLowerCase();
  const isSuperAdmin = Boolean(claims.email_verified) && SUPER_ADMIN_EMAILS.has(email);

  let supplier = await prisma.supplier.findFirst({
    where: { OR: [{ userId: claims.sub }, ...(email ? [{ email }] : [])] }
  });

  if (supplier && !supplier.userId) {
    // Auto-bind pre-invited supplier email to authenticated Firebase UID
    const existingUser = await prisma.user.findUnique({ where: { id: claims.sub } });
    if (existingUser) {
      supplier = await prisma.supplier.update({
        where: { id: supplier.id },
        data: { userId: existingUser.id }
      });
    }
  }

  return { claims, email, isSuperAdmin, supplier };
}

export default async function handler(req, res) {
  try {
    const ctx = await resolveSupplierAuth(req, res);
    if (!ctx) return;

    // Self-registration for newly signed-up Suppliers
    if (req.method === 'POST' && req.body?.action === 'REGISTER_SUPPLIER') {
      const name = String(req.body.name || ctx.claims.name || ctx.email.split('@')[0] || 'Supplier').trim();
      const phone = req.body.phone ? String(req.body.phone).trim() : null;
      if (!ctx.email) {
        return res.status(400).json({ error: 'Authenticated email is required to register as a supplier.' });
      }
      if (ctx.supplier) {
        return res.status(200).json({ ok: true, supplier: ctx.supplier });
      }

      const created = await prisma.$transaction(async (tx) => {
        // Create supplier-scoped User only if not already assigned to another shop
        const existingUser = await tx.user.findUnique({ where: { id: ctx.claims.sub } });
        if (!existingUser) {
          let poolTenant = await tx.tenant.findFirst({ where: { id: 'SUPPLIER-POOL' } });
          if (!poolTenant) {
            poolTenant = await tx.tenant.create({
              data: { id: 'SUPPLIER-POOL', name: 'DukaanZaar Supplier Network', plan: 'LIFETIME', status: 'ACTIVE' }
            });
          }
          await tx.user.create({
            data: {
              id: ctx.claims.sub,
              tenantId: poolTenant.id,
              email: ctx.email,
              name,
              phone,
              role: 'SUPPLIER'
            }
          });
        }

        return tx.supplier.upsert({
          where: { email: ctx.email },
          update: { userId: ctx.claims.sub, name, ...(phone ? { phone } : {}) },
          create: { email: ctx.email, userId: ctx.claims.sub, name, phone }
        });
      });

      return res.status(200).json({ ok: true, supplier: created });
    }

    if (!ctx.supplier && !ctx.isSuperAdmin) {
      return res.status(403).json({
        error: 'Supplier profile not found for this email. Complete supplier registration or ask a merchant to invite your email.',
        needsRegistration: true
      });
    }

    const supplierId = ctx.isSuperAdmin && req.query.supplierId
      ? String(req.query.supplierId)
      : ctx.supplier?.id;

    if (req.method === 'GET') {
      if (!supplierId) {
        const allSuppliers = await prisma.supplier.findMany({ take: 50 });
        return res.status(200).json({ supplier: null, allSuppliers, shops: [], purchaseOrders: [], invoices: [], payments: [], notifications: [] });
      }

      const [links, purchaseOrders, invoices, payments, notifications] = await Promise.all([
        prisma.tenantSupplier.findMany({
          where: { supplierId },
          include: { tenant: { select: { id: true, name: true, city: true, mode: true } } }
        }),
        prisma.purchaseOrder.findMany({
          where: { supplierId },
          include: { items: true, tenant: { select: { id: true, name: true, city: true } } },
          orderBy: { createdAt: 'desc' }
        }),
        prisma.supplierInvoice.findMany({
          where: { supplierId },
          include: { tenant: { select: { id: true, name: true } }, purchaseOrder: { select: { poNumber: true } } },
          orderBy: { createdAt: 'desc' }
        }),
        prisma.supplierPayment.findMany({
          where: { supplierId },
          include: { tenant: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'desc' }
        }),
        prisma.notification.findMany({
          where: { supplierId },
          orderBy: { createdAt: 'desc' },
          take: 30
        })
      ]);

      const totalSupplied = purchaseOrders
        .filter((po) => po.status === 'DELIVERED')
        .reduce((s, po) => s + po.totalCost, 0);
      const totalInvoiced = invoices.reduce((s, inv) => s + inv.totalAmount, 0);
      const totalPaid = invoices.reduce((s, inv) => s + inv.paidAmount, 0);

      return res.status(200).json({
        supplier: ctx.supplier,
        kpis: {
          linkedShops: links.length,
          totalSupplied,
          outstandingReceivables: Math.max(0, totalInvoiced - totalPaid),
          pendingOrders: purchaseOrders.filter((po) => po.status === 'PENDING').length
        },
        shops: links.map((l) => ({ ...l.tenant, linkStatus: l.status })),
        purchaseOrders,
        invoices,
        payments,
        notifications
      });
    }

    if (req.method === 'PATCH' || req.method === 'POST') {
      const { action, data = {} } = req.body || {};
      if (!supplierId) return res.status(403).json({ error: 'Forbidden: Missing supplier scope.' });

      if (action === 'UPDATE_PO_STATUS') {
        const po = await prisma.purchaseOrder.findFirst({
          where: { id: String(data.purchaseOrderId), supplierId }
        });
        if (!po) {
          return res.status(404).json({ error: 'Purchase order not found or unauthorized for this supplier.' });
        }
        const allowedStatuses = [
          'SUBMITTED',
          'ACCEPTED',
          'PROCESSING',
          'DISPATCHED',
          'PARTIALLY_DELIVERED',
          'DELIVERED',
          'COMPLETED',
          'REJECTED',
          'CANCELLED',
          'IN_TRANSIT'
        ];
        if (!allowedStatuses.includes(data.status)) {
          return res.status(400).json({ error: 'Invalid status transition' });
        }

        const updated = await prisma.$transaction(async (tx) => {
          const nextPo = await tx.purchaseOrder.update({
            where: { id: po.id },
            data: {
              status: data.status,
              ...(data.trackingNote ? { trackingNote: String(data.trackingNote) } : {})
            }
          });

          if (data.status === 'DELIVERED') {
            const existingInv = await tx.supplierInvoice.findFirst({ where: { purchaseOrderId: po.id } });
            if (!existingInv) {
              await tx.supplierInvoice.create({
                data: {
                  invoiceNo: `INV-${po.poNumber}`,
                  tenantId: po.tenantId,
                  supplierId,
                  purchaseOrderId: po.id,
                  totalAmount: po.totalCost,
                  status: 'UNPAID'
                }
              });
            }
          }

          await tx.notification.create({
            data: {
              tenantId: po.tenantId,
              supplierId,
              title: `PO ${po.poNumber} marked ${data.status}`,
              message: data.trackingNote
                ? `Supplier updated status to ${data.status}: ${data.trackingNote}`
                : `Supplier updated order ${po.poNumber} to ${data.status}.`
            }
          });
          return nextPo;
        });

        return res.status(200).json({ ok: true, purchaseOrder: updated });
      }

      if (action === 'RECONCILE_PAYMENT') {
        const payment = await prisma.supplierPayment.findFirst({
          where: { id: String(data.paymentId), supplierId }
        });
        if (!payment) return res.status(404).json({ error: 'Payment not found for this supplier.' });
        const updated = await prisma.supplierPayment.update({
          where: { id: payment.id },
          data: { reconciled: true }
        });
        return res.status(200).json({ ok: true, payment: updated });
      }

      if (action === 'MARK_NOTIFICATION_READ') {
        const notif = await prisma.notification.findFirst({
          where: { id: String(data.notificationId), supplierId }
        });
        if (!notif) return res.status(404).json({ error: 'Notification not found' });
        await prisma.notification.update({ where: { id: notif.id }, data: { read: true } });
        return res.status(200).json({ ok: true });
      }

      return res.status(400).json({ error: `Unsupported supplier action: ${action}` });
    }

    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (err) {
    return handleApiError(res, err, 'Supplier Portal request failed');
  }
}

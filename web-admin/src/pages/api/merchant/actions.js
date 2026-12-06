import crypto from 'crypto';
import { withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth, hashPin } from '../../../lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  if (!tenantId) return res.status(400).json({ error: 'Missing tenantId' });

  const { action, data = {} } = req.body || {};
  if (!action) return res.status(400).json({ error: 'Action is required' });

  const ownerOnlyActions = new Set([
    'ADD_BRANCH',
    'ADD_STAFF',
    'TOGGLE_STAFF',
    'REVOKE_RECEIPT',
    'RECONCILE_TENDER',
    'RECORD_SUPPLIER_PAYMENT'
  ]);
  if (ownerOnlyActions.has(action) && authCtx.role === 'CASHIER') {
    return res.status(403).json({ error: `Forbidden: Action ${action} requires OWNER or MANAGER role.` });
  }

  try {
    const result = await withTenantContext(tenantId, async (tx) => {
      const tenant = await tx.tenant.findUnique({ where: { id: tenantId } });
      if (!tenant) throw Object.assign(new Error('Tenant not found'), { statusCode: 404 });

      if (action === 'ADD_BRANCH') {
        const currentCount = await tx.branch.count({ where: { tenantId, active: true } });
        if (currentCount >= tenant.maxBranches) {
          throw Object.assign(
            new Error(`Branch limit reached (${tenant.maxBranches}) for plan ${tenant.plan}. Upgrade your plan to add more branches.`),
            { statusCode: 403 }
          );
        }
        return tx.branch.create({
          data: {
            tenantId,
            name: String(data.name || '').trim(),
            address: data.address ? String(data.address).trim() : null,
            phone: data.phone ? String(data.phone).trim() : null
          }
        });
      }

      if (action === 'UPSERT_PRODUCT') {
        const name = String(data.name || '').trim();
        if (!name) throw Object.assign(new Error('Product name is required'), { statusCode: 400 });

        if (data.productId) {
          const existing = await tx.product.findFirst({ where: { id: String(data.productId), tenantId } });
          if (!existing) throw Object.assign(new Error('Product not found for this tenant'), { statusCode: 404 });
          await tx.product.update({
            where: { id: existing.id },
            data: {
              name,
              category: data.category || null,
              ...(data.imagePath ? { imagePath: String(data.imagePath) } : {})
            }
          });
          if (data.variantId) {
            await tx.variant.update({
              where: { id: String(data.variantId) },
              data: {
                name: data.variantName || null,
                skuBarcode: data.skuBarcode || null,
                price: Number(data.price || 0),
                cost: Number(data.cost || 0),
                basis: Number(data.basis) === 1000 ? 1000 : 1,
                quantity: Math.max(0, Number(data.quantity || 0))
              }
            });
          }
          return { updated: true, id: existing.id };
        }

        const existingCount = await tx.product.count({ where: { tenantId, archived: false } });
        if (tenant.plan === 'TRIAL' && existingCount >= 100) {
          throw Object.assign(
            new Error('Trial plan limit reached (100 active products). Upgrade your plan to add more products.'),
            { statusCode: 403 }
          );
        }

        return tx.product.create({
          data: {
            tenantId,
            name,
            category: data.category || null,
            imagePath: data.imagePath || null,
            variants: {
              create: [{
                name: data.variantName || null,
                skuBarcode: data.skuBarcode || null,
                price: Number(data.price || 0),
                cost: Number(data.cost || 0),
                basis: Number(data.basis) === 1000 ? 1000 : 1,
                quantity: Math.max(0, Number(data.quantity || 0))
              }]
            }
          },
          include: { variants: true }
        });
      }

      if (action === 'ADD_EXPENSE') {
        const amount = Number(data.amount || 0);
        if (amount <= 0) throw Object.assign(new Error('Expense amount must be positive'), { statusCode: 400 });
        return tx.expense.create({
          data: {
            tenantId,
            branchId: data.branchId || null,
            category: String(data.category || 'General'),
            amount,
            reference: data.reference || null,
            actor: authCtx.claims.email || 'merchant'
          }
        });
      }

      if (action === 'ADD_CUSTOMER') {
        const name = String(data.name || '').trim();
        if (!name) throw Object.assign(new Error('Customer name is required'), { statusCode: 400 });
        return tx.customer.create({
          data: {
            tenantId,
            name,
            phone: data.phone ? String(data.phone).trim() : null,
            creditLimit: Number(data.creditLimit || 0),
            balance: Number(data.balance || 0),
            optInWhatsapp: data.optInWhatsapp !== false,
            dueDate: data.dueDate || null
          }
        });
      }

      if (action === 'COLLECT_UDHAAR') {
        const customer = await tx.customer.findFirst({ where: { id: String(data.customerId), tenantId } });
        if (!customer) throw Object.assign(new Error('Customer not found'), { statusCode: 404 });
        const amount = Number(data.amount || 0);
        if (amount <= 0) throw Object.assign(new Error('Collection amount must be positive'), { statusCode: 400 });

        await tx.customer.update({
          where: { id: customer.id },
          data: { balance: Math.max(0, customer.balance - amount) }
        });
        return tx.udhaarLedger.create({
          data: {
            tenantId,
            customerId: customer.id,
            amount: -amount,
            type: 'COLLECTION',
            reference: data.reference || 'Web Portal Collection'
          }
        });
      }

      if (action === 'CREATE_SUPPLIER') {
        const email = String(data.email || '').trim().toLowerCase();
        const name = String(data.name || '').trim();
        if (!email || !name) throw Object.assign(new Error('Supplier name and email are required'), { statusCode: 400 });

        let supplier = await tx.supplier.findUnique({ where: { email } });
        if (!supplier) {
          supplier = await tx.supplier.create({
            data: { name, email, phone: data.phone || null }
          });
        }
        await tx.tenantSupplier.upsert({
          where: { tenantId_supplierId: { tenantId, supplierId: supplier.id } },
          update: { status: 'ACTIVE' },
          create: { tenantId, supplierId: supplier.id, status: 'ACTIVE' }
        });
        return supplier;
      }

      if (action === 'CREATE_PO') {
        const link = await tx.tenantSupplier.findFirst({
          where: { tenantId, supplierId: String(data.supplierId) }
        });
        if (!link) throw Object.assign(new Error('Supplier is not linked to this shop'), { statusCode: 403 });

        const items = Array.isArray(data.items) ? data.items : [];
        if (items.length === 0) throw Object.assign(new Error('At least one PO item is required'), { statusCode: 400 });

        const totalCost = items.reduce((s, it) => s + Number(it.quantity) * Number(it.unitCost), 0);
        const poNumber = `PO-${Date.now().toString().slice(-6)}`;
        const po = await tx.purchaseOrder.create({
          data: {
            poNumber,
            tenantId,
            branchId: data.branchId || null,
            supplierId: String(data.supplierId),
            status: 'PENDING',
            totalCost,
            notes: data.notes || null,
            items: {
              create: items.map((it) => ({
                productId: it.productId || null,
                itemName: String(it.itemName),
                quantity: Number(it.quantity),
                unitCost: Number(it.unitCost),
                totalCost: Number(it.quantity) * Number(it.unitCost)
              }))
            }
          },
          include: { items: true }
        });

        await tx.notification.create({
          data: {
            tenantId,
            supplierId: String(data.supplierId),
            title: `New Purchase Order ${poNumber}`,
            message: `${tenant.name} requested ${items.length} item(s) totaling Rs. ${(totalCost / 100).toFixed(2)}.`
          }
        });
        return po;
      }

      if (action === 'RECEIVE_PO') {
        const po = await tx.purchaseOrder.findFirst({
          where: { id: String(data.purchaseOrderId), tenantId },
          include: { items: true }
        });
        if (!po) throw Object.assign(new Error('Purchase order not found'), { statusCode: 404 });
        if (['DELIVERED', 'COMPLETED', 'REJECTED', 'CANCELLED'].includes(po.status)) {
          throw Object.assign(
            new Error(`Purchase order ${po.poNumber} is already ${po.status}; duplicate goods receipt blocked.`),
            { statusCode: 409 }
          );
        }

        const customQuantities = data.receivedQuantities && typeof data.receivedQuantities === 'object'
          ? data.receivedQuantities
          : null;

        let anyRemaining = false;
        let totalDeltaReceived = 0;

        for (const it of po.items) {
          const remaining = Math.max(0, it.quantity - it.receivedQty);
          const requestedDelta = customQuantities && customQuantities[it.id] !== undefined
            ? Math.max(0, Math.min(remaining, Number(customQuantities[it.id])))
            : remaining;

          if (requestedDelta > 0) {
            totalDeltaReceived += requestedDelta;
            await tx.purchaseOrderItem.update({
              where: { id: it.id },
              data: { receivedQty: it.receivedQty + requestedDelta }
            });
            if (it.productId) {
              await tx.variant.updateMany({
                where: { productId: it.productId },
                data: { quantity: { increment: requestedDelta } }
              });
            }
          }
          if (it.receivedQty + requestedDelta < it.quantity) {
            anyRemaining = true;
          }
        }

        if (totalDeltaReceived === 0) {
          throw Object.assign(new Error('No remaining unreceived quantities on this purchase order.'), { statusCode: 409 });
        }

        const nextStatus = anyRemaining ? 'PARTIALLY_DELIVERED' : 'DELIVERED';
        await tx.purchaseOrder.update({
          where: { id: po.id },
          data: { status: nextStatus }
        });

        if (nextStatus === 'DELIVERED') {
          const existingInv = await tx.supplierInvoice.findFirst({ where: { purchaseOrderId: po.id } });
          if (!existingInv) {
            await tx.supplierInvoice.create({
              data: {
                invoiceNo: `INV-${po.poNumber}`,
                tenantId,
                supplierId: po.supplierId,
                purchaseOrderId: po.id,
                totalAmount: po.totalCost,
                paidAmount: 0,
                status: 'UNPAID'
              }
            });
          }
        }
        return { received: true, poNumber: po.poNumber, status: nextStatus, deltaQty: totalDeltaReceived };
      }

      if (action === 'RECORD_SUPPLIER_PAYMENT') {
        const amount = Number(data.amount || 0);
        if (amount <= 0) throw Object.assign(new Error('Payment amount must be positive'), { statusCode: 400 });
        const link = await tx.tenantSupplier.findFirst({
          where: { tenantId, supplierId: String(data.supplierId) }
        });
        if (!link) throw Object.assign(new Error('Supplier not linked to this shop'), { statusCode: 403 });

        const payment = await tx.supplierPayment.create({
          data: {
            tenantId,
            supplierId: String(data.supplierId),
            invoiceId: data.invoiceId || null,
            amount,
            method: String(data.method || 'BANK'),
            reference: data.reference || null
          }
        });

        if (data.invoiceId) {
          const inv = await tx.supplierInvoice.findFirst({ where: { id: String(data.invoiceId), tenantId } });
          if (inv) {
            const newPaid = inv.paidAmount + amount;
            await tx.supplierInvoice.update({
              where: { id: inv.id },
              data: {
                paidAmount: newPaid,
                status: newPaid >= inv.totalAmount ? 'PAID' : 'PARTIAL'
              }
            });
          }
        }
        return payment;
      }

      if (action === 'RECONCILE_TENDER') {
        const tender = await tx.tender.findFirst({
          where: { id: String(data.tenderId), sale: { tenantId } }
        });
        if (!tender) throw Object.assign(new Error('Tender record not found for tenant'), { statusCode: 404 });
        return tx.tender.update({
          where: { id: tender.id },
          data: { reconciled: true }
        });
      }

      if (action === 'RECORD_RETURN') {
        const sale = await tx.sale.findFirst({ where: { id: String(data.saleId), tenantId } });
        if (!sale) throw Object.assign(new Error('Sale not found for tenant'), { statusCode: 404 });
        const totalRefund = Number(data.totalRefund || 0);
        if (totalRefund <= 0 || totalRefund > sale.total) {
          throw Object.assign(new Error('Invalid refund amount'), { statusCode: 400 });
        }

        if (data.restockVariantId) {
          const restockQty = Math.max(1, Math.round(Number(data.restockQty || 1)));
          const variant = await tx.variant.findFirst({
            where: { id: String(data.restockVariantId), product: { tenantId } }
          });
          if (variant) {
            const updatedVar = await tx.variant.update({
              where: { id: variant.id },
              data: { quantity: { increment: restockQty }, version: { increment: 1 } }
            });
            await tx.stockMovement.create({
              data: {
                tenantId,
                variantId: variant.id,
                movementType: 'RETURN',
                delta: restockQty,
                balanceAfter: updatedVar.quantity,
                referenceId: sale.id,
                actor: authCtx.email || 'cashier',
                note: String(data.reason || 'Customer return restock')
              }
            });
          }
        }

        return tx.saleReturn.create({
          data: {
            tenantId,
            saleId: sale.id,
            returnAttemptId: `RET-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
            reason: String(data.reason || 'Customer return'),
            totalRefund,
            ownerApproved: true
          }
        });
      }

      if (action === 'PROCESS_EXCHANGE') {
        const sale = await tx.sale.findFirst({ where: { id: String(data.saleId), tenantId } });
        if (!sale) throw Object.assign(new Error('Original sale not found for exchange'), { statusCode: 404 });

        const returnVariantId = String(data.returnVariantId || '');
        const exchangeVariantId = String(data.exchangeVariantId || '');
        const returnQty = Math.max(1, Math.round(Number(data.returnQty || 1)));
        const exchangeQty = Math.max(1, Math.round(Number(data.exchangeQty || 1)));
        if (!returnVariantId || !exchangeVariantId) {
          throw Object.assign(new Error('Select both returned item and replacement item.'), { statusCode: 400 });
        }

        const [retVar, exVar] = await Promise.all([
          tx.variant.findFirst({ where: { id: returnVariantId, product: { tenantId } }, include: { product: true } }),
          tx.variant.findFirst({ where: { id: exchangeVariantId, product: { tenantId } }, include: { product: true } })
        ]);
        if (!retVar || !exVar) {
          throw Object.assign(new Error('Selected item not found in shop inventory.'), { statusCode: 404 });
        }
        if (exVar.quantity < exchangeQty) {
          throw Object.assign(new Error(`Insufficient replacement stock for "${exVar.product.name}".`), { statusCode: 409 });
        }

        const updatedRet = await tx.variant.update({
          where: { id: retVar.id },
          data: { quantity: { increment: returnQty }, version: { increment: 1 } }
        });
        const updatedEx = await tx.variant.update({
          where: { id: exVar.id },
          data: { quantity: { decrement: exchangeQty }, version: { increment: 1 } }
        });

        await tx.stockMovement.createMany({
          data: [
            {
              tenantId,
              variantId: retVar.id,
              movementType: 'RETURN',
              delta: returnQty,
              balanceAfter: updatedRet.quantity,
              referenceId: sale.id,
              actor: authCtx.email || 'cashier',
              note: `Exchange returned: ${retVar.product.name} x${returnQty}`
            },
            {
              tenantId,
              variantId: exVar.id,
              movementType: 'SALE',
              delta: -exchangeQty,
              balanceAfter: updatedEx.quantity,
              referenceId: sale.id,
              actor: authCtx.email || 'cashier',
              note: `Exchange issued: ${exVar.product.name} x${exchangeQty}`
            }
          ]
        });

        const retVal = Number(retVar.price || 0) * returnQty;
        const exVal = Number(exVar.price || 0) * exchangeQty;
        const diff = exVal - retVal;
        const retRecord = await tx.saleReturn.create({
          data: {
            tenantId,
            saleId: sale.id,
            returnAttemptId: `EXC-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
            reason: `EXCHANGE: ${retVar.product.name} x${returnQty} -> ${exVar.product.name} x${exchangeQty} (Diff: PKR ${diff}) | ${data.reason || ''}`,
            totalRefund: diff < 0 ? Math.abs(diff) : 0,
            ownerApproved: true
          }
        });

        return { exchange: retRecord, differencePkr: diff, returnedItem: retVar.product.name, issuedItem: exVar.product.name };
      }

      if (action === 'REVOKE_RECEIPT') {
        const sale = await tx.sale.findFirst({ where: { id: String(data.saleId), tenantId } });
        if (!sale) throw Object.assign(new Error('Sale not found'), { statusCode: 404 });
        return tx.sale.update({ where: { id: sale.id }, data: { revoked: true } });
      }

      if (action === 'ADD_STAFF') {
        const email = String(data.email || '').trim().toLowerCase();
        if (!email) throw Object.assign(new Error('Staff email required'), { statusCode: 400 });
        const role = ['OWNER', 'MANAGER', 'CASHIER'].includes(data.role) ? data.role : 'CASHIER';
        const existingStaff = await tx.user.count({ where: { tenantId, active: true } });
        if (existingStaff >= tenant.maxDevices) {
          throw Object.assign(
            new Error(`Device/staff limit reached (${tenant.maxDevices}) for plan ${tenant.plan}.`),
            { statusCode: 403 }
          );
        }
        return tx.user.create({
          data: {
            id: data.firebaseUid || `staff_${crypto.randomUUID()}`,
            tenantId,
            email,
            name: data.name || null,
            phone: data.phone || null,
            role,
            pinHash: data.pin ? hashPin(data.pin) : null
          },
          select: { id: true, email: true, name: true, role: true, active: true }
        });
      }

      if (action === 'TOGGLE_STAFF') {
        const staffUser = await tx.user.findFirst({ where: { id: String(data.userId), tenantId } });
        if (!staffUser) throw Object.assign(new Error('Staff member not found'), { statusCode: 404 });
        return tx.user.update({
          where: { id: staffUser.id },
          data: { active: !staffUser.active },
          select: { id: true, email: true, role: true, active: true }
        });
      }

      if (action === 'CREATE_SALE') {
        const total = Number(data.total || 0);
        const method = String(data.method || 'CASH');
        const opId = `WEB-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
        const items = Array.isArray(data.items) ? data.items : [];

        for (const item of items) {
          const qty = Math.max(0, Number(item.quantity || 1));
          if (qty <= 0) continue;
          if (item.variantId) {
            const deducted = await tx.variant.updateMany({
              where: { id: String(item.variantId), product: { tenantId }, quantity: { gte: qty } },
              data: { quantity: { decrement: qty } }
            });
            if (deducted.count === 0) {
              throw Object.assign(
                new Error(`Insufficient stock for ${item.productName || 'item'}`),
                { statusCode: 409 }
              );
            }
          } else if (item.productId) {
            const firstVariant = await tx.variant.findFirst({
              where: { productId: String(item.productId), product: { tenantId }, archived: false }
            });
            if (firstVariant) {
              const deducted = await tx.variant.updateMany({
                where: { id: firstVariant.id, quantity: { gte: qty } },
                data: { quantity: { decrement: qty } }
              });
              if (deducted.count === 0) {
                throw Object.assign(
                  new Error(`Insufficient stock for ${item.productName || 'item'}`),
                  { statusCode: 409 }
                );
              }
            }
          }
        }

        return tx.sale.create({
          data: {
            tenantId,
            branchId: data.branchId || null,
            operationId: opId,
            total,
            cost: Number(data.cost || 0),
            items: {
              create: items.map((i) => ({
                productId: i.productId || null,
                productName: String(i.productName || 'Item'),
                quantity: Number(i.quantity || 1),
                basis: Number(i.basis || 1),
                price: Number(i.price || 0),
                cost: Number(i.cost || 0),
                amount: Number(i.amount || 0)
              }))
            },
            tenders: {
              create: [{
                method,
                amount: total,
                reference: data.reference || null,
                customerName: data.customerName || null,
                customerPhone: data.customerPhone || null
              }]
            }
          }
        });
      }

      throw Object.assign(new Error(`Unsupported action: ${action}`), { statusCode: 400 });
    });

    return res.status(200).json({ ok: true, result });
  } catch (err) {
    if (err?.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return handleApiError(res, err, 'Merchant action failed');
  }
}

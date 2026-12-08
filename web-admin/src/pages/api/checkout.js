import crypto from 'node:crypto';
import { withTenantContext, handleApiError } from '../../lib/prisma.js';
import { requireApiAuth } from '../../lib/auth.js';
import { generateServerSignedToken } from '../../lib/receiptToken.js';

const PUBLIC_ORIGIN = process.env.PUBLIC_ORIGIN || 'https://dukaanzaarr.vercel.app';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  if (!tenantId) return res.status(400).json({ error: 'Missing tenantId' });

  const {
    operationId,
    branchId = null,
    items = [],       // [{ variantId, productId, name, qty, basis, price, cost, isService, serialNumber }]
    tenders = [],     // [{ method: CASH|EASYPAISA|JAZZCASH|UDHAAR|CARD, amount, reference, customerName, customerPhone }]
    discount = 0,
    redeemLoyaltyPoints = 0,
    customerId = null,
    receiptNote = null,
    allowExpiredOverride = false
  } = req.body || {};

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Cart is empty' });
  }

  const finalOpId = String(operationId || `WEB-POS-${crypto.randomUUID()}`);

  try {
    const out = await withTenantContext(tenantId, async (tx) => {
      const existing = await tx.sale.findUnique({ where: { operationId: finalOpId } });
      if (existing) {
        if (existing.tenantId !== tenantId) {
          throw Object.assign(new Error('Cross-tenant operation conflict'), { statusCode: 403 });
        }
        const expiresAt = Date.now() + 7 * 24 * 3600 * 1000;
        const token = generateServerSignedToken(existing.id, expiresAt);
        return {
          alreadyProcessed: true,
          sale: existing,
          publicBillUrl: `${PUBLIC_ORIGIN}/bill/${existing.id}?token=${token}`
        };
      }

      const tenant = await tx.tenant.findUnique({ where: { id: tenantId } });
      if (tenant?.status === 'SUSPENDED') {
        throw Object.assign(new Error('Shop subscription is suspended.'), { statusCode: 403 });
      }

      let subtotal = 0;
      let totalCost = 0;
      const resolvedItems = [];
      const now = new Date();

      // Batch-fetch all requested inventory variants in 1 query (instead of N sequential round-trips)
      const variantIds = [
        ...new Set(
          items
            .filter((it) => it.variantId && !it.isService)
            .map((it) => String(it.variantId))
        )
      ];
      const fetchedVariants = variantIds.length > 0
        ? await tx.variant.findMany({
            where: { id: { in: variantIds }, product: { tenantId } },
            include: { product: true }
          })
        : [];
      const variantMap = new Map(fetchedVariants.map((v) => [v.id, v]));
      const stockMovementsToCreate = [];
      const stockUpdates = [];

      for (const rawItem of items) {
        const qty = Math.max(1, Math.round(Number(rawItem.qty || 1)));
        const basis = Math.max(1, Math.round(Number(rawItem.basis || 1)));
        const stockUnits = basis === 1000 ? Math.max(1, Math.round(qty / 1000)) : qty;
        let unitPrice = Math.max(0, Number(rawItem.price || 0));
        let unitCost = Math.max(0, Number(rawItem.cost || 0));
        let name = String(rawItem.name || 'Item').trim();
        let productId = rawItem.productId || null;

        if (rawItem.variantId && !rawItem.isService) {
          const variant = variantMap.get(String(rawItem.variantId));
          if (!variant) {
            throw Object.assign(new Error(`Item "${name}" not found in shop inventory`), { statusCode: 404 });
          }

          if (!allowExpiredOverride && variant.expiryDate && new Date(variant.expiryDate) < now) {
            throw Object.assign(
              new Error(`Blocked expired batch: "${variant.product.name}" expired on ${new Date(variant.expiryDate).toISOString().slice(0, 10)}`),
              { statusCode: 409 }
            );
          }

          if (variant.quantity < stockUnits) {
            throw Object.assign(
              new Error(`Insufficient stock for "${variant.product.name}" (available: ${variant.quantity}, requested: ${stockUnits})`),
              { statusCode: 409 }
            );
          }

          variant.quantity -= stockUnits; // track running balance across duplicate lines
          stockUpdates.push({ variantId: variant.id, productName: variant.product.name, qty: stockUnits });
          stockMovementsToCreate.push({
            tenantId,
            branchId,
            variantId: variant.id,
            movementType: 'SALE',
            delta: -stockUnits,
            balanceAfter: variant.quantity,
            referenceId: finalOpId,
            actor: authCtx.email || 'cashier',
            note: 'Web POS atomic checkout'
          });

          if (rawItem.serialNumber) {
            await tx.serialItem.updateMany({
              where: { tenantId, variantId: variant.id, serialNumber: String(rawItem.serialNumber), status: 'IN_STOCK' },
              data: { status: 'SOLD', saleId: finalOpId }
            });
          }

          name = variant.product.name + (variant.name && variant.name !== 'Standard' ? ` (${variant.name})` : '');
          productId = variant.productId;
          if (!rawItem.overridePrice) unitPrice = variant.price;
          unitCost = variant.cost;
        }

        const lineAmount = Math.round((unitPrice * qty) / basis);
        const lineCost = Math.round((unitCost * qty) / basis);
        subtotal += lineAmount;
        totalCost += lineCost;

        resolvedItems.push({
          productId,
          productName: name,
          quantity: qty,
          basis,
          price: unitPrice,
          cost: unitCost,
          amount: lineAmount
        });
      }

      // Execute atomic stock decrements in parallel + batch StockMovement insert
      if (stockUpdates.length > 0) {
        const updateResults = await Promise.all(
          stockUpdates.map((u) =>
            tx.variant.updateMany({
              where: { id: u.variantId, quantity: { gte: u.qty } },
              data: { quantity: { decrement: u.qty }, version: { increment: 1 } }
            })
          )
        );
        const failedIdx = updateResults.findIndex((r) => r.count === 0);
        if (failedIdx !== -1) {
          throw Object.assign(
            new Error(`Concurrent stock conflict on "${stockUpdates[failedIdx].productName}". Retry checkout.`),
            { statusCode: 409 }
          );
        }
        await tx.stockMovement.createMany({ data: stockMovementsToCreate });
      }

      const discountAmount = Math.max(0, Math.round(Number(discount || 0)));
      const afterDiscount = Math.max(0, subtotal - discountAmount);

      let customerRecord = null;
      if (customerId) {
        customerRecord = await tx.customer.findFirst({
          where: { id: String(customerId), tenantId }
        });
      }

      const requestedLoyalty = Math.max(0, Math.round(Number(redeemLoyaltyPoints || 0)));
      const loyaltyRedeemed = customerRecord
        ? Math.min(requestedLoyalty, Number(customerRecord.loyaltyPoints || 0), afterDiscount)
        : 0;
      const taxableBase = Math.max(0, afterDiscount - loyaltyRedeemed);
      const taxRate = Math.max(0, Number(tenant?.taxRatePercent || 0));
      const taxAmount = taxRate > 0 ? Math.round((taxableBase * taxRate) / 100) : 0;
      const finalTotal = taxableBase + taxAmount;
      const loyaltyRate = Math.max(1, Number(tenant?.loyaltyRatePkrPerPoint || 100));
      const loyaltyEarned = customerRecord ? Math.floor(finalTotal / loyaltyRate) : 0;

      const normalizedTenders = Array.isArray(tenders) && tenders.length > 0
        ? tenders.map((t) => ({
            method: String(t.method || 'CASH').toUpperCase(),
            amount: Math.max(0, Math.round(Number(t.amount || 0))),
            reference: t.reference || null,
            customerName: t.customerName || null,
            customerPhone: t.customerPhone || null
          }))
        : [{ method: 'CASH', amount: finalTotal, reference: null, customerName: null, customerPhone: null }];

      const tenderSum = normalizedTenders.reduce((s, t) => s + t.amount, 0);
      if (tenderSum < finalTotal) {
        throw Object.assign(new Error(`Paid amount (${tenderSum}) is less than total (${finalTotal})`), { statusCode: 400 });
      }

      const maxSale = await tx.sale.aggregate({
        where: { tenantId },
        _max: { localSaleId: true }
      });
      const nextSerial = Math.max(1000, Number(maxSale._max?.localSaleId || 1000)) + 1;

      const receiptText = receiptNote ||
        `Bill #INV-${nextSerial} | ${resolvedItems.map((i) => `${i.productName} x${i.quantity}=${i.amount}`).join(', ')} | Discount: ${discountAmount} | Total: ${finalTotal}`;

      const sale = await tx.sale.create({
        data: {
          tenantId,
          branchId,
          operationId: finalOpId,
          localSaleId: nextSerial,
          total: finalTotal,
          cost: totalCost,
          taxAmount,
          loyaltyRedeemed,
          loyaltyEarned,
          receipt: receiptText,
          items: { create: resolvedItems },
          tenders: { create: normalizedTenders }
        },
        include: { items: true, tenders: true }
      });

      // Handle UDHAAR tender balance charge + Loyalty Points update
      const udhaarTotal = normalizedTenders
        .filter((t) => t.method === 'UDHAAR')
        .reduce((s, t) => s + t.amount, 0);
      if (customerRecord) {
        const netLoyaltyDelta = loyaltyEarned - loyaltyRedeemed;
        if (udhaarTotal > 0 || netLoyaltyDelta !== 0) {
          await tx.customer.update({
            where: { id: customerRecord.id },
            data: {
              ...(udhaarTotal > 0 ? { balance: { increment: udhaarTotal } } : {}),
              ...(netLoyaltyDelta !== 0 ? { loyaltyPoints: { increment: netLoyaltyDelta } } : {})
            }
          });
        }
        if (udhaarTotal > 0) {
          await tx.udhaarLedger.create({
            data: {
              tenantId,
              customerId: customerRecord.id,
              amount: udhaarTotal,
              type: 'CHARGE',
              reference: sale.id
            }
          });
        }
      }

      await tx.outboxEvent.create({
        data: {
          operationId: finalOpId,
          tenantId,
          branchId,
          eventType: 'SALE',
          payload: {
            operation_id: finalOpId,
            server_sale_id: sale.id,
            total: finalTotal,
            cost: totalCost,
            items: resolvedItems,
            tenders: normalizedTenders
          }
        }
      });

      const expiresAt = Date.now() + 7 * 24 * 3600 * 1000;
      const token = generateServerSignedToken(sale.id, expiresAt);
      const publicBillUrl = `${PUBLIC_ORIGIN}/bill/${sale.id}?token=${token}`;

      if (customerRecord?.phone && customerRecord.optInWhatsapp) {
        const msgIdempotency = `RECEIPT-${sale.id}`;
        await tx.whatsAppMessageLog.upsert({
          where: { idempotencyKey: msgIdempotency },
          update: {},
          create: {
            tenantId,
            recipientType: 'CUSTOMER',
            recipientId: customerRecord.id,
            phone: customerRecord.phone,
            templateType: 'RECEIPT',
            messageBody: `Shukriya ${customerRecord.name}! Aapka bill ${tenant?.currency || 'PKR'} ${finalTotal.toLocaleString()} tayyar hai. Loyalty: +${loyaltyEarned} pts. Digital Receipt: ${publicBillUrl}`,
            status: 'QUEUED',
            idempotencyKey: msgIdempotency
          }
        }).catch(() => {});
      }

      return {
        ok: true,
        sale,
        serialNumber: nextSerial,
        taxAmount,
        taxLabel: tenant?.taxLabel || 'GST',
        loyaltyRedeemed,
        loyaltyEarned,
        publicBillUrl
      };
    });

    return res.status(200).json(out);
  } catch (e) {
    return handleApiError(res, e, 'Atomic checkout failed');
  }
}

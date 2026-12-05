import crypto from 'node:crypto';
import { withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import { generateProductSku, buildPermanentQrPayload } from '../../../lib/identifiers.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  const { proposalId, actionType, payload = {} } = req.body || {};
  if (!tenantId) return res.status(400).json({ error: 'Missing tenantId' });

  try {
    const out = await withTenantContext(tenantId, async (tx) => {
      let resolvedAction = actionType;
      let resolvedPayload = { ...payload };

      if (proposalId) {
        const prop = await tx.aiProposal.findFirst({ where: { id: String(proposalId), tenantId } });
        if (!prop) throw Object.assign(new Error('AI proposal not found for tenant'), { statusCode: 404 });
        if (prop.status === 'CONFIRMED') {
          return { alreadyExecuted: true, actionType: prop.intent };
        }
        resolvedAction = resolvedAction || prop.intent;
        resolvedPayload = { ...(prop.proposalJson?.proposedPayload || {}), ...resolvedPayload };
      }

      // Permission check: Cashiers cannot mutate stock prices or bulk inventory without Owner/Manager
      if (['ADD_PRODUCT_STOCK', 'RESTOCK_EXISTING', 'UPDATE_PRICE'].includes(resolvedAction) && authCtx.role === 'CASHIER') {
        throw Object.assign(new Error('Forbidden: Cashiers cannot modify stock or prices via AI.'), { statusCode: 403 });
      }

      let executionResult = null;

      if (resolvedAction === 'RESTOCK_EXISTING' && resolvedPayload.productId) {
        const v = await tx.variant.findFirst({
          where: { productId: String(resolvedPayload.productId), product: { tenantId }, archived: false }
        });
        if (!v) throw Object.assign(new Error('Target product not found for restock'), { statusCode: 404 });
        const addQty = Math.max(1, Math.round(Number(resolvedPayload.qty || 1)));
        const updated = await tx.variant.update({
          where: { id: v.id },
          data: {
            quantity: { increment: addQty },
            ...(Number(resolvedPayload.price) > 0 ? { price: Math.round(Number(resolvedPayload.price)) } : {}),
            ...(Number(resolvedPayload.cost) > 0 ? { cost: Math.round(Number(resolvedPayload.cost)) } : {})
          }
        });
        await tx.stockMovement.create({
          data: {
            tenantId,
            variantId: updated.id,
            movementType: 'RESTOCK',
            delta: addQty,
            balanceAfter: updated.quantity,
            actor: authCtx.email || 'ai-confirm',
            note: 'Confirmed AI restock (QR preserved)'
          }
        });
        executionResult = { restocked: true, qrPreserved: true, variant: updated };
      } else if (resolvedAction === 'ADD_PRODUCT_STOCK') {
        const name = String(resolvedPayload.name || '').trim();
        if (!name) throw Object.assign(new Error('Product name missing in proposal'), { statusCode: 400 });
        const productId = crypto.randomUUID();
        const variantId = crypto.randomUUID();
        const sku = generateProductSku(resolvedPayload.category || 'AI');
        const qrPayload = buildPermanentQrPayload(tenantId, variantId, sku);
        const qty = Math.max(0, Math.round(Number(resolvedPayload.qty || 1)));

        const product = await tx.product.create({
          data: {
            id: productId,
            tenantId,
            name,
            brand: resolvedPayload.brand || null,
            model: resolvedPayload.model || null,
            aiSuggested: true,
            variants: {
              create: {
                id: variantId,
                name: resolvedPayload.variantName || 'Standard',
                skuBarcode: sku,
                qrPayload,
                barcodeCode128: sku,
                price: Math.max(0, Math.round(Number(resolvedPayload.price || 0))),
                cost: Math.max(0, Math.round(Number(resolvedPayload.cost || 0))),
                basis: 1,
                unit: resolvedPayload.unit || 'pcs',
                quantity: qty
              }
            },
            identifiers: {
              create: {
                tenantId,
                variantId,
                identifierType: 'PRODUCT_QR',
                identifierValue: qrPayload,
                sku
              }
            }
          },
          include: { variants: true }
        });
        if (qty > 0) {
          await tx.stockMovement.create({
            data: {
              tenantId,
              variantId,
              movementType: 'PURCHASE',
              delta: qty,
              balanceAfter: qty,
              actor: authCtx.email || 'ai-confirm',
              note: 'Confirmed AI new stock entry'
            }
          });
        }
        executionResult = { created: true, product };
      } else if (resolvedAction === 'UPDATE_PRICE' && resolvedPayload.productId) {
        const v = await tx.variant.findFirst({
          where: { productId: String(resolvedPayload.productId), product: { tenantId }, archived: false }
        });
        if (!v) throw Object.assign(new Error('Product not found for price update'), { statusCode: 404 });
        const newPrice = Math.max(0, Math.round(Number(resolvedPayload.newPrice || 0)));
        const updated = await tx.variant.update({ where: { id: v.id }, data: { price: newPrice, version: { increment: 1 } } });
        executionResult = { priceUpdated: true, newPrice, qrPreserved: true, variant: updated };
      } else if (resolvedAction === 'DIGITAL_SERVICE_TXN') {
        const amount = Math.max(0, Math.round(Number(resolvedPayload.amount || 0)));
        const commission = Math.max(0, Math.round(Number(resolvedPayload.commission || 0)));
        const op = String(resolvedPayload.operator || 'EasyPaisa');
        const kind = String(resolvedPayload.txnKind || 'CASH_IN');
        const sale = await tx.sale.create({
          data: {
            tenantId,
            operationId: `AI-DIGI-${crypto.randomUUID()}`,
            total: commission > 0 ? commission : amount,
            cost: 0,
            receipt: `${op} ${kind} PKR ${amount} (Commission PKR ${commission})`,
            tenders: { create: [{ method: 'CASH', amount: commission > 0 ? commission : amount, reference: op }] }
          }
        });
        executionResult = { digitalRecorded: true, sale };
      } else {
        executionResult = { noted: true, actionType: resolvedAction };
      }

      if (proposalId) {
        await tx.aiProposal.update({
          where: { id: String(proposalId) },
          data: { status: 'CONFIRMED', executedRef: String(resolvedAction || 'EXECUTED') }
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          actorEmail: authCtx.claims?.email || 'ai-confirm',
          action: 'AI_PROPOSAL_CONFIRMED',
          target: `Action=${resolvedAction}; Proposal=${proposalId || 'direct'}`
        }
      });

      return { ok: true, actionType: resolvedAction, result: executionResult };
    });

    return res.status(200).json(out);
  } catch (e) {
    return handleApiError(res, e, 'AI proposal execution failed');
  }
}

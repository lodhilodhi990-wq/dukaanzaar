import { withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  const { productId, variantId, addQuantity, cost, price, batchNumber, expiryDate, note = 'Restock' } = req.body || {};
  const delta = Math.round(Number(addQuantity || 0));

  if (!tenantId || (!productId && !variantId) || delta <= 0) {
    return res.status(400).json({ error: 'tenantId, productId or variantId, and positive addQuantity are required' });
  }

  try {
    const out = await withTenantContext(tenantId, async (tx) => {
      let targetVar = null;
      if (variantId) {
        targetVar = await tx.variant.findFirst({
          where: { id: String(variantId), product: { tenantId } }
        });
      } else {
        targetVar = await tx.variant.findFirst({
          where: { productId: String(productId), product: { tenantId }, archived: false }
        });
      }
      if (!targetVar) throw Object.assign(new Error('Product variant not found for tenant'), { statusCode: 404 });

      const updated = await tx.variant.update({
        where: { id: targetVar.id },
        data: {
          quantity: { increment: delta },
          ...(price !== undefined && Number(price) >= 0 ? { price: Number(price) } : {}),
          ...(cost !== undefined && Number(cost) >= 0 ? { cost: Number(cost) } : {}),
          ...(batchNumber ? { batchNumber: String(batchNumber) } : {}),
          ...(expiryDate ? { expiryDate: new Date(expiryDate) } : {}),
          version: { increment: 1 }
        }
      });

      if (batchNumber || expiryDate) {
        await tx.inventoryBatch.create({
          data: {
            tenantId,
            variantId: updated.id,
            batchNumber: String(batchNumber || `BATCH-${Date.now()}`),
            expiryDate: expiryDate ? new Date(expiryDate) : null,
            quantity: delta,
            costPrice: Number(cost ?? updated.cost ?? 0)
          }
        });
      }

      await tx.stockMovement.create({
        data: {
          tenantId,
          variantId: updated.id,
          movementType: 'RESTOCK',
          delta,
          balanceAfter: updated.quantity,
          actor: authCtx.email || 'pos-user',
          note: String(note)
        }
      });

      return {
        ok: true,
        variant: updated,
        qrPayload: updated.qrPayload,
        qrPreserved: true,
        newBalance: updated.quantity
      };
    });

    return res.status(200).json(out);
  } catch (e) {
    return handleApiError(res, e, 'Restock failed');
  }
}

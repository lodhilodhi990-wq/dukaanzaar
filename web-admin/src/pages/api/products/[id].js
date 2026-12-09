import { withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';

export default async function handler(req, res) {
  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  const productId = String(req.query.id || '').trim();
  if (!tenantId || !productId) return res.status(400).json({ error: 'Missing tenantId or product id' });

  if (req.method === 'GET') {
    try {
      const product = await withTenantContext(tenantId, (tx) =>
        tx.product.findFirst({
          where: { id: productId, tenantId },
          include: { variants: true, identifiers: true }
        })
      );
      if (!product) return res.status(404).json({ error: 'Product not found' });
      return res.status(200).json({ product });
    } catch (e) {
      return handleApiError(res, e, 'Failed to load product');
    }
  }

  if (req.method === 'PATCH') {
    const {
      name,
      category,
      subcategory,
      brand,
      model,
      lowStockLimit,
      warrantyMonths,
      customAttributes,
      imagePath,
      variantId,
      variantName,
      price,
      cost,
      wholesalePrice,
      unit,
      quantity,
      quantityDelta,
      note = 'Manual edit'
    } = req.body || {};

    try {
      const result = await withTenantContext(tenantId, async (tx) => {
        const existing = await tx.product.findFirst({
          where: { id: productId, tenantId },
          include: { variants: { where: { archived: false } } }
        });
        if (!existing) throw Object.assign(new Error('Product not found for tenant'), { statusCode: 404 });

        const updatedProduct = await tx.product.update({
          where: { id: existing.id },
          data: {
            ...(name ? { name: String(name).trim() } : {}),
            ...(category !== undefined ? { category } : {}),
            ...(subcategory !== undefined ? { subcategory } : {}),
            ...(brand !== undefined ? { brand } : {}),
            ...(model !== undefined ? { model } : {}),
            ...(lowStockLimit !== undefined ? { lowStockLimit: Number(lowStockLimit) } : {}),
            ...(warrantyMonths !== undefined ? { warrantyMonths: warrantyMonths ? Number(warrantyMonths) : null } : {}),
            ...(customAttributes !== undefined ? { customAttributes } : {}),
            ...(imagePath !== undefined ? { imagePath: imagePath ? String(imagePath).trim() : null } : {}),
            version: { increment: 1 }
          }
        });

        const targetVar = variantId
          ? existing.variants.find((v) => v.id === variantId)
          : existing.variants[0];

        let priceChanged = false;
        let updatedVariant = targetVar || null;

        if (targetVar && (variantName !== undefined || price !== undefined || cost !== undefined || wholesalePrice !== undefined || unit !== undefined || quantity !== undefined || quantityDelta !== undefined)) {
          const newPrice = price !== undefined ? Math.max(0, Number(price)) : targetVar.price;
          priceChanged = newPrice !== targetVar.price;
          const computedDelta = quantity !== undefined
            ? Math.round(Number(quantity)) - Number(targetVar.quantity || 0)
            : (quantityDelta !== undefined ? Math.round(Number(quantityDelta)) : 0);

          // Permanent QR payload NEVER changes on price/cost/stock update!
          updatedVariant = await tx.variant.update({
            where: { id: targetVar.id },
            data: {
              ...(variantName !== undefined ? { name: variantName ? String(variantName).trim() : 'Standard' } : {}),
              price: newPrice,
              ...(cost !== undefined ? { cost: Math.max(0, Number(cost)) } : {}),
              ...(wholesalePrice !== undefined ? { wholesalePrice: Math.max(0, Number(wholesalePrice)) } : {}),
              ...(unit ? { unit: String(unit) } : {}),
              ...(quantity !== undefined
                ? { quantity: Math.max(0, Math.round(Number(quantity))) }
                : (quantityDelta !== undefined ? { quantity: { increment: Math.round(Number(quantityDelta)) } } : {})),
              version: { increment: 1 }
            }
          });

          if (computedDelta !== 0) {
            await tx.stockMovement.create({
              data: {
                tenantId,
                variantId: updatedVariant.id,
                movementType: 'ADJUSTMENT',
                delta: computedDelta,
                balanceAfter: updatedVariant.quantity,
                actor: authCtx.email || 'pos-user',
                note: String(note)
              }
            });
          }
        }

        const refreshed = await tx.product.findUnique({
          where: { id: existing.id },
          include: { variants: true, identifiers: true }
        });
        return {
          product: refreshed,
          updatedVariant,
          priceChanged,
          qrPreserved: true,
          reprintRecommended: priceChanged
        };
      });

      return res.status(200).json(result);
    } catch (e) {
      return handleApiError(res, e, 'Failed to update product');
    }
  }

  if (req.method === 'DELETE') {
    if (authCtx.role === 'CASHIER') {
      return res.status(403).json({ error: 'Only Owner or Manager can archive products' });
    }
    try {
      await withTenantContext(tenantId, async (tx) => {
        const existing = await tx.product.findFirst({ where: { id: productId, tenantId } });
        if (!existing) throw Object.assign(new Error('Product not found'), { statusCode: 404 });
        await tx.product.update({ where: { id: existing.id }, data: { archived: true } });
        await tx.variant.updateMany({ where: { productId: existing.id }, data: { archived: true } });
      });
      return res.status(200).json({ ok: true, archived: true });
    } catch (e) {
      return handleApiError(res, e, 'Failed to archive product');
    }
  }

  return res.status(405).json({ error: 'Method Not Allowed' });
}

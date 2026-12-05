import { withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import {
  generateProductSku,
  buildPermanentQrPayload,
  generateQrSvg,
  generateQrPngDataUrl,
  generateCode128Svg
} from '../../../lib/identifiers.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  const { productId, variantId } = req.body || {};
  if (!tenantId || (!productId && !variantId)) {
    return res.status(400).json({ error: 'productId or variantId is required' });
  }

  try {
    const out = await withTenantContext(tenantId, async (tx) => {
      const variant = variantId
        ? await tx.variant.findFirst({ where: { id: String(variantId), product: { tenantId } }, include: { product: true } })
        : await tx.variant.findFirst({ where: { productId: String(productId), product: { tenantId }, archived: false }, include: { product: true } });

      if (!variant) throw Object.assign(new Error('Product variant not found for tenant'), { statusCode: 404 });

      const sku = variant.skuBarcode || generateProductSku(variant.product?.category || 'PRD');
      const qrPayload = variant.qrPayload || buildPermanentQrPayload(tenantId, variant.id, sku);

      if (!variant.qrPayload || !variant.skuBarcode || !variant.barcodeCode128) {
        await tx.variant.update({
          where: { id: variant.id },
          data: { skuBarcode: sku, qrPayload, barcodeCode128: sku }
        });
        await tx.productIdentifier.upsert({
          where: { identifierValue: qrPayload },
          update: { active: true, sku },
          create: {
            tenantId,
            productId: variant.productId,
            variantId: variant.id,
            identifierType: 'PRODUCT_QR',
            identifierValue: qrPayload,
            sku
          }
        });
      }

      const [qrSvg, qrDataUrl] = await Promise.all([
        generateQrSvg(qrPayload, 160),
        generateQrPngDataUrl(qrPayload, 220)
      ]);
      const barcodeSvg = generateCode128Svg(sku);

      return {
        productId: variant.productId,
        variantId: variant.id,
        productName: variant.product?.name,
        price: variant.price,
        sku,
        qrPayload,
        qrSvg,
        qrDataUrl,
        barcodeSvg
      };
    });

    return res.status(200).json(out);
  } catch (e) {
    return handleApiError(res, e, 'Identifier generation failed');
  }
}

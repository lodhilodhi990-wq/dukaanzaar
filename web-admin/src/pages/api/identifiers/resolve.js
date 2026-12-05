import { withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import { parseAndVerifyQrPayload } from '../../../lib/identifiers.js';

export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  const code = String(req.body?.code || req.query?.code || '').trim();
  if (!tenantId || !code) return res.status(400).json({ error: 'Scanned code is required' });

  const parsed = parseAndVerifyQrPayload(code, tenantId);
  if (parsed.crossTenantBlocked) {
    return res.status(403).json({
      error: parsed.error,
      crossTenantBlocked: true,
      scannedTenantId: parsed.tenantId
    });
  }
  if (!parsed.valid) {
    return res.status(400).json({ error: parsed.error });
  }

  try {
    const resolved = await withTenantContext(tenantId, async (tx) => {
      if (parsed.format === 'DZ1') {
        const variant = await tx.variant.findFirst({
          where: { id: parsed.variantId, product: { tenantId, archived: false }, archived: false },
          include: { product: true }
        });
        if (variant) return variant;

        const ident = await tx.productIdentifier.findFirst({
          where: { tenantId, active: true, OR: [{ identifierValue: code }, { sku: parsed.sku }] },
          include: { variant: { include: { product: true } } }
        });
        return ident?.variant || null;
      }

      // Standard barcode / SKU scan
      return tx.variant.findFirst({
        where: {
          archived: false,
          product: { tenantId, archived: false },
          OR: [{ skuBarcode: code }, { barcodeCode128: code }, { qrPayload: code }]
        },
        include: { product: true }
      });
    });

    if (!resolved) {
      return res.status(404).json({ error: 'Scanned QR or barcode does not match any active product in your shop' });
    }

    const now = new Date();
    const isExpired = resolved.expiryDate ? new Date(resolved.expiryDate) < now : false;

    return res.status(200).json({
      found: true,
      format: parsed.format,
      productId: resolved.productId,
      variantId: resolved.id,
      name: resolved.product.name,
      brand: resolved.product.brand,
      variantName: resolved.name,
      sku: resolved.skuBarcode,
      qrPayload: resolved.qrPayload,
      price: resolved.price,
      cost: resolved.cost,
      quantity: resolved.quantity,
      unit: resolved.unit,
      basis: resolved.basis,
      batchNumber: resolved.batchNumber,
      expiryDate: resolved.expiryDate,
      isExpired
    });
  } catch (e) {
    return handleApiError(res, e, 'Identifier resolve failed');
  }
}

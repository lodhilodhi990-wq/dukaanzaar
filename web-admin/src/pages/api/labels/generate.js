import { withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import {
  generateProductSku,
  buildPermanentQrPayload,
  generateQrSvg,
  generateCode128Svg
} from '../../../lib/identifiers.js';

function escHtml(v) {
  return String(v || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default async function handler(req, res) {
  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  if (!tenantId) return res.status(400).json({ error: 'Missing tenantId' });

  if (req.method === 'GET') {
    try {
      const jobs = await withTenantContext(tenantId, (tx) =>
        tx.labelPrintJob.findMany({
          where: { tenantId },
          orderBy: { createdAt: 'desc' },
          take: 50
        })
      );
      return res.status(200).json({ jobs });
    } catch (e) {
      return handleApiError(res, e, 'Failed to load label print history');
    }
  }

  if (req.method === 'POST') {
    const {
      items = [], // [{ productId, variantId, copies }]
      format = 'THERMAL_50x30', // THERMAL_50x30, THERMAL_40x25, THERMAL_58, THERMAL_80, A4_30_UP, A4_21_UP
      layout = 'FULL_LABEL',    // FULL_LABEL, QR_ONLY, BARCODE_ONLY
      includeShopName = true,
      includePrice = true,
      currency = 'PKR'
    } = req.body || {};

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Provide at least one item { variantId/productId, copies }' });
    }

    try {
      const result = await withTenantContext(tenantId, async (tx) => {
        const tenant = await tx.tenant.findUnique({ where: { id: tenantId } });
        const shopName = tenant?.name || 'DukaanZaar Store';
        const resolvedStickers = [];
        let totalLabels = 0;

        for (const reqItem of items) {
          const copies = Math.min(200, Math.max(1, Number(reqItem.copies || 1)));
          const variant = reqItem.variantId
            ? await tx.variant.findFirst({ where: { id: String(reqItem.variantId), product: { tenantId } }, include: { product: true } })
            : await tx.variant.findFirst({ where: { productId: String(reqItem.productId), product: { tenantId }, archived: false }, include: { product: true } });

          if (!variant) continue;

          const sku = variant.skuBarcode || generateProductSku(variant.product?.category || 'PRD');
          const qrPayload = variant.qrPayload || buildPermanentQrPayload(tenantId, variant.id, sku);

          if (!variant.qrPayload || !variant.skuBarcode) {
            await tx.variant.update({
              where: { id: variant.id },
              data: { skuBarcode: sku, qrPayload, barcodeCode128: sku }
            });
          }

          const qrSvg = layout !== 'BARCODE_ONLY' ? await generateQrSvg(qrPayload, 92) : '';
          const barcodeSvg = layout !== 'QR_ONLY' ? generateCode128Svg(sku, { height: 28, moduleWidth: 1.15, showText: false }) : '';

          resolvedStickers.push({
            productId: variant.productId,
            variantId: variant.id,
            name: variant.product.name,
            variantName: variant.name && variant.name !== 'Standard' ? variant.name : '',
            price: variant.price,
            sku,
            qrPayload,
            copies,
            qrSvg,
            barcodeSvg
          });
          totalLabels += copies;
        }

        if (resolvedStickers.length === 0) {
          throw Object.assign(new Error('No valid products found for label generation'), { statusCode: 404 });
        }

        const job = await tx.labelPrintJob.create({
          data: {
            tenantId,
            format: String(format),
            layout: String(layout),
            totalLabels,
            items: resolvedStickers.map((s) => ({ productId: s.productId, variantId: s.variantId, sku: s.sku, price: s.price, copies: s.copies })),
            printedBy: authCtx.email || 'pos-user'
          }
        });

        const isA4 = String(format).startsWith('A4');
        const labelCssSize = format === 'THERMAL_40x25'
          ? 'width: 40mm; height: 25mm;'
          : format === 'A4_21_UP'
            ? 'width: 63.5mm; height: 38.1mm;'
            : format === 'A4_30_UP'
              ? 'width: 63.5mm; height: 29.6mm;'
              : 'width: 50mm; height: 30mm;';

        const cardsHtml = resolvedStickers.flatMap((st) =>
          Array.from({ length: st.copies }).map(() => `
            <div class="label-card" style="${labelCssSize}">
              <div class="label-top">
                ${includeShopName ? `<div class="shop">${escHtml(shopName)}</div>` : ''}
                <div class="title">${escHtml(st.name)}${st.variantName ? ` (${escHtml(st.variantName)})` : ''}</div>
              </div>
              <div class="codes">
                ${st.qrSvg ? `<div class="qr">${st.qrSvg}</div>` : ''}
                <div class="meta">
                  ${includePrice ? `<div class="price">${escHtml(currency)} ${Number(st.price).toLocaleString()}</div>` : ''}
                  <div class="sku">${escHtml(st.sku)}</div>
                  ${st.barcodeSvg ? `<div class="bc">${st.barcodeSvg}</div>` : ''}
                </div>
              </div>
            </div>
          `)
        ).join('');

        const printableHtml = `<!doctype html><html><head><meta charset="utf-8"/><title>DukaanZaar Labels (${totalLabels})</title><style>
          @page { size: ${isA4 ? 'A4 portrait' : '50mm 30mm'}; margin: ${isA4 ? '8mm' : '1mm'}; }
          body { font-family: Arial, sans-serif; margin: 0; padding: 0; background: #fff; color: #000; }
          .sheet { display: flex; flex-wrap: wrap; gap: ${isA4 ? '3mm' : '1mm'}; }
          .label-card { border: 1px dashed #cbd5e1; box-sizing: border-box; padding: 1.5mm 2mm; display: flex; flex-direction: column; justify-content: space-between; page-break-inside: avoid; overflow: hidden; }
          .shop { font-size: 7pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.3px; color: #334155; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .title { font-size: 8pt; font-weight: 700; line-height: 1.1; max-height: 18pt; overflow: hidden; }
          .codes { display: flex; align-items: center; gap: 2mm; }
          .qr svg { width: 15mm; height: 15mm; display: block; }
          .meta { flex: 1; min-width: 0; }
          .price { font-size: 10pt; font-weight: 800; color: #000; }
          .sku { font-size: 6.5pt; font-family: monospace; color: #475569; }
          .bc svg { max-width: 100%; height: 6mm; display: block; margin-top: 1px; }
          @media print { .label-card { border-color: transparent; } }
        </style></head><body><div class="sheet">${cardsHtml}</div></body></html>`;

        return {
          ok: true,
          jobId: job.id,
          totalLabels,
          format,
          layout,
          stickers: resolvedStickers,
          printableHtml
        };
      });

      return res.status(200).json(result);
    } catch (e) {
      return handleApiError(res, e, 'Label generation failed');
    }
  }

  return res.status(405).json({ error: 'Method Not Allowed' });
}

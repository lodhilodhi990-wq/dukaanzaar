import crypto from 'node:crypto';
import { withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import { generateProductSku, buildPermanentQrPayload } from '../../../lib/identifiers.js';
import { findDuplicateCandidates } from '../../../lib/catalogueEngine.js';

function parseCsvText(csvText) {
  const lines = String(csvText || '').split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, '').toLowerCase());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = lines[i].split(',').map((v) => v.trim().replace(/^"|"$/g, ''));
    const obj = { _rowNumber: i + 1 };
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    rows.push(obj);
  }
  return rows;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  const { rows: jsonRows, csvText, dryRun = false, restockOnDuplicate = true } = req.body || {};

  const rawRows = Array.isArray(jsonRows) ? jsonRows : (csvText ? parseCsvText(csvText) : []);
  if (rawRows.length === 0) {
    return res.status(400).json({ error: 'Provide either non-empty rows array or csvText with header + rows' });
  }
  if (rawRows.length > 500) {
    return res.status(400).json({ error: 'Bulk import limit is 500 rows per batch' });
  }

  const errors = [];
  const validRows = [];
  rawRows.forEach((r, idx) => {
    const rowNo = r._rowNumber || idx + 1;
    const name = String(r.name || r.product || r['product name'] || '').trim();
    const price = Number(r.price ?? r['selling price'] ?? 0);
    const cost = Number(r.cost ?? r['purchase cost'] ?? 0);
    const qty = Math.round(Number(r.qty ?? r.quantity ?? r.stock ?? 0));
    if (!name) {
      errors.push({ row: rowNo, error: 'Missing product name' });
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      errors.push({ row: rowNo, name, error: 'Invalid selling price' });
      return;
    }
    validRows.push({
      rowNo,
      name,
      brand: r.brand ? String(r.brand).trim() : null,
      model: r.model ? String(r.model).trim() : null,
      category: r.category ? String(r.category).trim() : null,
      variantName: r.variant || r.variantname || 'Standard',
      skuBarcode: r.sku || r.barcode || r.skubarcode || null,
      unit: r.unit ? String(r.unit).trim() : 'pcs',
      price: Math.round(price),
      cost: Math.max(0, Math.round(Number.isFinite(cost) ? cost : 0)),
      qty: Math.max(0, Number.isFinite(qty) ? qty : 0)
    });
  });

  if (dryRun) {
    return res.status(200).json({
      dryRun: true,
      totalRows: rawRows.length,
      validCount: validRows.length,
      errorCount: errors.length,
      errors,
      preview: validRows.slice(0, 20)
    });
  }

  try {
    const summary = await withTenantContext(tenantId, async (tx) => {
      const existingProducts = await tx.product.findMany({
        where: { tenantId, archived: false },
        include: { variants: { where: { archived: false } } }
      });

      let createdCount = 0;
      let restockedCount = 0;
      let skippedCount = 0;

      for (const row of validRows) {
        const dups = findDuplicateCandidates({
          name: row.name,
          brand: row.brand,
          model: row.model,
          variantName: row.variantName,
          skuBarcode: row.skuBarcode,
          existingProducts
        });

        if (dups.length > 0) {
          if (restockOnDuplicate && row.qty > 0) {
            const targetVar = await tx.variant.update({
              where: { id: dups[0].variantId },
              data: { quantity: { increment: row.qty }, version: { increment: 1 } }
            });
            await tx.stockMovement.create({
              data: {
                tenantId,
                variantId: targetVar.id,
                movementType: 'RESTOCK',
                delta: row.qty,
                balanceAfter: targetVar.quantity,
                actor: authCtx.email || 'bulk-import',
                note: 'Bulk CSV restock'
              }
            });
            restockedCount++;
          } else {
            skippedCount++;
          }
          continue;
        }

        const productId = crypto.randomUUID();
        const variantId = crypto.randomUUID();
        const sku = String(row.skuBarcode || '').trim() || generateProductSku(row.category || 'BLK');
        const qrPayload = buildPermanentQrPayload(tenantId, variantId, sku);

        const created = await tx.product.create({
          data: {
            id: productId,
            tenantId,
            name: row.name,
            brand: row.brand,
            model: row.model,
            category: row.category,
            variants: {
              create: {
                id: variantId,
                name: String(row.variantName || 'Standard'),
                skuBarcode: sku,
                qrPayload,
                barcodeCode128: sku,
                price: row.price,
                cost: row.cost,
                basis: 1,
                unit: row.unit,
                quantity: row.qty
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

        if (row.qty > 0) {
          await tx.stockMovement.create({
            data: {
              tenantId,
              variantId,
              movementType: 'PURCHASE',
              delta: row.qty,
              balanceAfter: row.qty,
              actor: authCtx.email || 'bulk-import',
              note: 'Bulk CSV import'
            }
          });
        }
        existingProducts.push(created);
        createdCount++;
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          actorEmail: authCtx.claims?.email || 'bulk-import',
          action: 'BULK_INVENTORY_IMPORT',
          target: `Created=${createdCount}, Restocked=${restockedCount}, Skipped=${skippedCount}, Errors=${errors.length}`
        }
      });

      return { createdCount, restockedCount, skippedCount, errorCount: errors.length, errors };
    });

    return res.status(200).json({ ok: true, ...summary });
  } catch (e) {
    return handleApiError(res, e, 'Bulk product import failed');
  }
}

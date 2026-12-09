import crypto from 'node:crypto';
import { withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import { findDuplicateCandidates } from '../../../lib/catalogueEngine.js';
import { generateProductSku, buildPermanentQrPayload } from '../../../lib/identifiers.js';

export default async function handler(req, res) {
  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  if (!tenantId) return res.status(400).json({ error: 'Missing tenantId' });

  if (req.method === 'GET') {
    const includeArchived = req.query.archived === 'true';
    try {
      const products = await withTenantContext(tenantId, (tx) =>
        tx.product.findMany({
          where: { tenantId, ...(includeArchived ? {} : { archived: false }) },
          include: {
            variants: { where: includeArchived ? {} : { archived: false } },
            identifiers: { where: { active: true } }
          },
          orderBy: { updatedAt: 'desc' },
          take: 500
        })
      );
      return res.status(200).json({ products, count: products.length });
    } catch (e) {
      return handleApiError(res, e, 'Failed to load products');
    }
  }

  if (req.method === 'POST') {
    const {
      name,
      category,
      subcategory,
      businessTypeId,
      brand,
      model,
      description,
      variantName,
      skuBarcode,
      price,
      cost = 0,
      wholesalePrice = 0,
      quantity = 0,
      unit = 'pcs',
      basis = 1,
      lowStockLimit = 5,
      warrantyMonths = null,
      batchNumber = null,
      expiryDate = null,
      serialRequired = false,
      customAttributes = null,
      imagePath = null,
      aiSuggested = false,
      actionOnDuplicate = null // null -> check & reject 409 | 'RESTOCK' | 'ADD_VARIANT' | 'FORCE_CREATE'
    } = req.body || {};

    const cleanName = String(name || '').trim();
    if (!cleanName) return res.status(400).json({ error: 'Product name is required' });
    const numericPrice = Math.max(0, Number(price || 0));
    const numericCost = Math.max(0, Number(cost || 0));
    const numericQty = Math.max(0, Math.round(Number(quantity || 0)));

    try {
      const out = await withTenantContext(tenantId, async (tx) => {
        const existingProducts = await tx.product.findMany({
          where: { tenantId, archived: false },
          include: { variants: { where: { archived: false } } }
        });

        const duplicates = findDuplicateCandidates({
          name: cleanName,
          brand,
          model,
          variantName,
          skuBarcode,
          existingProducts
        });

        if (duplicates.length > 0 && !actionOnDuplicate) {
          return { duplicateBlocked: true, duplicates };
        }

        // Restock existing product keeping its permanent QR & SKU intact
        if (duplicates.length > 0 && actionOnDuplicate === 'RESTOCK') {
          const targetDup = duplicates[0];
          if (imagePath) {
            await tx.product.update({
              where: { id: targetDup.productId },
              data: { imagePath: String(imagePath).trim() }
            });
          }
          const updatedVariant = await tx.variant.update({
            where: { id: targetDup.variantId },
            data: {
              quantity: { increment: numericQty },
              ...(numericPrice > 0 ? { price: numericPrice } : {}),
              ...(numericCost > 0 ? { cost: numericCost } : {}),
              version: { increment: 1 }
            }
          });
          if (batchNumber) {
            await tx.inventoryBatch.create({
              data: {
                tenantId,
                variantId: updatedVariant.id,
                batchNumber: String(batchNumber),
                expiryDate: expiryDate ? new Date(expiryDate) : null,
                quantity: numericQty,
                costPrice: numericCost
              }
            });
          }
          await tx.stockMovement.create({
            data: {
              tenantId,
              variantId: updatedVariant.id,
              movementType: 'RESTOCK',
              delta: numericQty,
              balanceAfter: updatedVariant.quantity,
              actor: authCtx.email || 'pos-user',
              note: 'Restocked via duplicate-safe workflow (QR preserved)'
            }
          });
          const refreshed = await tx.product.findUnique({
            where: { id: targetDup.productId },
            include: { variants: true, identifiers: true }
          });
          return { restocked: true, qrPreserved: true, product: refreshed, variant: updatedVariant };
        }

        // Add new Variant to existing Product
        if (duplicates.length > 0 && actionOnDuplicate === 'ADD_VARIANT') {
          const parentId = duplicates[0].productId;
          const variantId = crypto.randomUUID();
          const finalSku = String(skuBarcode || '').trim() || generateProductSku(category || 'VAR');
          const qrPayload = buildPermanentQrPayload(tenantId, variantId, finalSku);

          const variant = await tx.variant.create({
            data: {
              id: variantId,
              productId: parentId,
              name: String(variantName || 'New Variant').trim(),
              skuBarcode: finalSku,
              qrPayload,
              barcodeCode128: finalSku,
              price: numericPrice,
              cost: numericCost,
              wholesalePrice: Math.max(0, Number(wholesalePrice || 0)),
              basis: Number(basis || 1),
              unit: String(unit || 'pcs'),
              quantity: numericQty,
              batchNumber: batchNumber ? String(batchNumber) : null,
              expiryDate: expiryDate ? new Date(expiryDate) : null,
              serialRequired: Boolean(serialRequired)
            }
          });
          await tx.productIdentifier.create({
            data: {
              tenantId,
              productId: parentId,
              variantId: variant.id,
              identifierType: 'VARIANT_QR',
              identifierValue: qrPayload,
              sku: finalSku
            }
          });
          await tx.stockMovement.create({
            data: {
              tenantId,
              variantId: variant.id,
              movementType: 'PURCHASE',
              delta: numericQty,
              balanceAfter: numericQty,
              actor: authCtx.email || 'pos-user',
              note: 'New variant created'
            }
          });
          const refreshed = await tx.product.findUnique({
            where: { id: parentId },
            include: { variants: true, identifiers: true }
          });
          return { variantAdded: true, product: refreshed, variant };
        }

        // Create brand new Product + default Variant + Permanent QR + Code 128 SKU
        const productId = crypto.randomUUID();
        const variantId = crypto.randomUUID();
        const finalSku = String(skuBarcode || '').trim() || generateProductSku(category || businessTypeId || 'PRD');
        const qrPayload = buildPermanentQrPayload(tenantId, variantId, finalSku);

        const created = await tx.product.create({
          data: {
            id: productId,
            tenantId,
            name: cleanName,
            category: category ? String(category) : null,
            subcategory: subcategory ? String(subcategory) : null,
            businessTypeId: businessTypeId ? String(businessTypeId) : null,
            brand: brand ? String(brand).trim() : null,
            model: model ? String(model).trim() : null,
            description: description ? String(description).trim() : null,
            lowStockLimit: Number(lowStockLimit || 5),
            warrantyMonths: warrantyMonths ? Number(warrantyMonths) : null,
            customAttributes,
            imagePath: imagePath ? String(imagePath).trim() : null,
            aiSuggested: Boolean(aiSuggested),
            variants: {
              create: {
                id: variantId,
                name: variantName ? String(variantName).trim() : 'Standard',
                skuBarcode: finalSku,
                qrPayload,
                barcodeCode128: finalSku,
                price: numericPrice,
                cost: numericCost,
                wholesalePrice: Math.max(0, Number(wholesalePrice || 0)),
                basis: Number(basis || 1),
                unit: String(unit || 'pcs'),
                quantity: numericQty,
                batchNumber: batchNumber ? String(batchNumber) : null,
                expiryDate: expiryDate ? new Date(expiryDate) : null,
                serialRequired: Boolean(serialRequired)
              }
            },
            identifiers: {
              create: {
                tenantId,
                variantId,
                identifierType: 'PRODUCT_QR',
                identifierValue: qrPayload,
                sku: finalSku,
                batchNumber: batchNumber ? String(batchNumber) : null
              }
            }
          },
          include: { variants: true, identifiers: true }
        });

        if (batchNumber) {
          await tx.inventoryBatch.create({
            data: {
              tenantId,
              variantId,
              batchNumber: String(batchNumber),
              expiryDate: expiryDate ? new Date(expiryDate) : null,
              quantity: numericQty,
              costPrice: numericCost
            }
          });
        }

        if (numericQty > 0) {
          await tx.stockMovement.create({
            data: {
              tenantId,
              variantId,
              movementType: 'PURCHASE',
              delta: numericQty,
              balanceAfter: numericQty,
              actor: authCtx.email || 'pos-user',
              note: 'Initial product entry'
            }
          });
        }

        return { created: true, product: created };
      });

      if (out.duplicateBlocked) {
        return res.status(409).json({
          duplicateDetected: true,
          message: 'Similar or identical product already exists in your shop inventory. Choose Restock Existing (keeps QR), Add Variant, or Force Create.',
          candidates: out.duplicates
        });
      }

      return res.status(out.created ? 201 : 200).json(out);
    } catch (e) {
      return handleApiError(res, e, 'Failed to save product');
    }
  }

  return res.status(405).json({ error: 'Method Not Allowed' });
}

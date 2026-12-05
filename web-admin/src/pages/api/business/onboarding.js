import { prisma, withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import { getBusinessTypeById } from '../../../data/businessTaxonomy.js';

// Configures or switches a shop's Business Category, Business Type, Modules, Language, Currency & Printer
// Safety guarantee: NEVER deletes or wipes existing Products, Variants, Sales, Customers, or UdhaarLedgers.
export default async function handler(req, res) {
  if (req.method === 'GET') {
    const authCtx = await requireApiAuth(req, res, {
      allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
    });
    if (!authCtx) return;
    if (!authCtx.tenantId) return res.status(400).json({ error: 'Missing tenantId' });

    try {
      const tenant = await withTenantContext(authCtx.tenantId, (tx) =>
        tx.tenant.findUnique({ where: { id: authCtx.tenantId } })
      );
      if (!tenant) return res.status(404).json({ error: 'Shop not found' });

      const activeType = tenant.businessTypeId
        ? (await prisma.businessType.findUnique({ where: { id: tenant.businessTypeId } })) || getBusinessTypeById(tenant.businessTypeId)
        : null;

      return res.status(200).json({
        tenant: {
          id: tenant.id,
          name: tenant.name,
          whatsapp: tenant.whatsapp,
          city: tenant.city,
          businessCategoryId: tenant.businessCategoryId,
          businessTypeId: tenant.businessTypeId,
          mode: tenant.mode,
          enabledModules: Array.isArray(tenant.enabledModules) ? tenant.enabledModules : [],
          currency: tenant.currency,
          language: tenant.language,
          theme: tenant.theme,
          uiScale: tenant.uiScale,
          receiptHeader: tenant.receiptHeader,
          receiptFooter: tenant.receiptFooter,
          printerPaperWidth: tenant.printerPaperWidth,
          onboardingCompleted: tenant.onboardingCompleted
        },
        businessType: activeType
      });
    } catch (e) {
      return handleApiError(res, e, 'Failed to read shop configuration');
    }
  }

  if (req.method === 'POST') {
    const authCtx = await requireApiAuth(req, res, {
      allowedRoles: ['OWNER', 'MANAGER', 'SUPER_ADMIN']
    });
    if (!authCtx) return;
    if (!authCtx.tenantId) return res.status(400).json({ error: 'Missing tenantId' });

    const {
      shopName,
      whatsapp,
      city,
      businessCategoryId,
      businessTypeId,
      enabledModules,
      currency,
      language,
      theme,
      uiScale,
      receiptHeader,
      receiptFooter,
      printerPaperWidth,
      onboardingCompleted = true
    } = req.body || {};

    try {
      let resolvedType = null;
      if (businessTypeId) {
        resolvedType =
          (await prisma.businessType.findUnique({ where: { id: String(businessTypeId) } })) ||
          getBusinessTypeById(businessTypeId);
        if (!resolvedType) {
          return res.status(400).json({ error: `Invalid businessTypeId: ${businessTypeId}` });
        }
      }

      const finalCategoryId = businessCategoryId || resolvedType?.categoryId || undefined;
      const finalModules = Array.isArray(enabledModules)
        ? [...new Set(enabledModules.map((m) => String(m).toUpperCase()))]
        : resolvedType
          ? resolvedType.enabledModules
          : undefined;

      const updated = await withTenantContext(authCtx.tenantId, async (tx) => {
        const before = await tx.tenant.findUnique({ where: { id: authCtx.tenantId } });
        const modeMap = {
          TECHNOLOGY: 'TECH',
          GROCERY: 'GENERAL',
          PHARMACY: 'MEDICAL',
          CLOTHING: 'GARMENTS',
          BAKERY: 'BAKERY',
          RESTAURANT: 'RESTAURANT'
        };
        const mappedMode = resolvedType
          ? modeMap[resolvedType.enabledModules?.[0]] || 'CUSTOM'
          : before?.mode || 'GENERAL';

        const nextTenant = await tx.tenant.update({
          where: { id: authCtx.tenantId },
          data: {
            ...(shopName ? { name: String(shopName).trim() } : {}),
            ...(whatsapp !== undefined ? { whatsapp: whatsapp ? String(whatsapp).trim() : null } : {}),
            ...(city !== undefined ? { city: city ? String(city).trim() : null } : {}),
            ...(finalCategoryId ? { businessCategoryId: finalCategoryId } : {}),
            ...(resolvedType ? { businessTypeId: resolvedType.id, mode: mappedMode } : {}),
            ...(finalModules ? { enabledModules: finalModules } : {}),
            ...(currency ? { currency: String(currency).toUpperCase().slice(0, 8) } : {}),
            ...(language ? { language: String(language) } : {}),
            ...(theme ? { theme: String(theme) } : {}),
            ...(uiScale !== undefined ? { uiScale: Math.min(150, Math.max(75, Number(uiScale))) } : {}),
            ...(receiptHeader !== undefined ? { receiptHeader: receiptHeader ? String(receiptHeader) : null } : {}),
            ...(receiptFooter !== undefined ? { receiptFooter: receiptFooter ? String(receiptFooter) : null } : {}),
            ...(printerPaperWidth !== undefined ? { printerPaperWidth: Number(printerPaperWidth) } : {}),
            onboardingCompleted: Boolean(onboardingCompleted)
          }
        });

        await tx.auditLog.create({
          data: {
            tenantId: authCtx.tenantId,
            actorEmail: authCtx.claims?.email || 'owner@dukaanzaar.pk',
            action: 'BUSINESS_CONFIG_UPDATED',
            target: `Type=${nextTenant.businessTypeId}; Modules=${JSON.stringify(nextTenant.enabledModules)}; DataPreserved=true`
          }
        });

        const counts = {
          products: await tx.product.count({ where: { tenantId: authCtx.tenantId } }),
          sales: await tx.sale.count({ where: { tenantId: authCtx.tenantId } })
        };

        return { tenant: nextTenant, preservedRecords: counts };
      });

      return res.status(200).json({
        ok: true,
        tenant: updated.tenant,
        businessType: resolvedType,
        preservedRecords: updated.preservedRecords
      });
    } catch (e) {
      return handleApiError(res, e, 'Failed to update business onboarding configuration');
    }
  }

  return res.status(405).json({ error: 'Method Not Allowed' });
}

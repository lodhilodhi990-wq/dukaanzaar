import { prisma, withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import { searchSmartAutocomplete } from '../../../lib/catalogueEngine.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method Not Allowed' });

  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const q = String(req.query.q || '').trim();
  if (q.length < 2) {
    return res.status(200).json({ query: q, suggestions: [], elapsedMs: 0, note: 'Enter at least 2 characters' });
  }

  const limit = Math.min(40, Math.max(1, Number(req.query.limit || 15)));
  const overrideBusinessTypeId = req.query.businessTypeId ? String(req.query.businessTypeId) : null;
  const overrideModules = req.query.modules
    ? String(req.query.modules).split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
    : null;

  try {
    let tenant = null;
    let tenantProducts = [];

    if (authCtx.tenantId) {
      const scoped = await withTenantContext(authCtx.tenantId, async (tx) => {
        const [t, prods] = await Promise.all([
          tx.tenant.findUnique({ where: { id: authCtx.tenantId } }),
          tx.product.findMany({
            where: { tenantId: authCtx.tenantId, archived: false },
            include: { variants: { where: { archived: false } } },
            take: 1500
          })
        ]);
        return { t, prods };
      });
      tenant = scoped.t;
      tenantProducts = scoped.prods;
    }

    // Also include any newly admin-verified GlobalProducts added after static build
    const dbCustomGlobals = await prisma.globalProduct.findMany({
      where: { dataSource: { not: 'CURATED_PK_RETAIL' }, verificationStatus: 'VERIFIED' },
      take: 300
    });
    const normalizedDbCustom = dbCustomGlobals.map((gp) => ({
      globalSku: gp.globalSku,
      name: gp.name,
      brand: gp.brand || '',
      model: gp.model || '',
      variantName: Array.isArray(gp.variants) && gp.variants[0]?.name ? gp.variants[0].name : '',
      categoryCode: gp.categoryCode,
      categoryName: gp.productCategory,
      subcategoryName: gp.subcategory || '',
      businessTypeIds: Array.isArray(gp.businessTypeIds) ? gp.businessTypeIds : [],
      moduleCodes: Array.isArray(gp.attributes?.moduleCodes) ? gp.attributes.moduleCodes : [],
      defaultUnit: gp.defaultUnit || 'pcs',
      suggestedPrice: Number(gp.attributes?.suggestedPrice || gp.variants?.[0]?.price || 0),
      suggestedCost: Number(gp.attributes?.suggestedCost || gp.variants?.[0]?.cost || 0),
      aliases: Array.isArray(gp.romanUrduAliases) ? gp.romanUrduAliases : [],
      verified: true
    }));

    const LEGACY_MAP = {
      TECH: 'BT_CAT02_MOBILE_ACCESSORIES_SHOP',
      GENERAL: 'BT_CAT01_GENERAL_STORE',
      MEDICAL: 'BT_CAT03_MEDICAL_STORE',
      GARMENTS: 'BT_CAT06_GARMENTS_SHOP',
      BAKERY: 'BT_CAT04_BAKERY',
      RESTAURANT: 'BT_CAT05_RESTAURANT'
    };
    const effectiveBt = overrideBusinessTypeId || tenant?.businessTypeId || LEGACY_MAP[String(tenant?.mode || '').toUpperCase()] || null;
    const effectiveAdditionalBts = Array.isArray(tenant?.additionalBusinessTypeIds) ? tenant.additionalBusinessTypeIds : [];
    const effectiveModules = overrideModules || (Array.isArray(tenant?.enabledModules) ? tenant.enabledModules : []);

    const result = searchSmartAutocomplete({
      query: q,
      tenantProducts,
      extraGlobalTemplates: normalizedDbCustom,
      businessTypeId: effectiveBt,
      additionalBusinessTypeIds: effectiveAdditionalBts,
      enabledModules: effectiveModules,
      limit
    });

    return res.status(200).json({
      ...result,
      scopedBusinessTypeId: effectiveBt,
      scopedModules: effectiveModules
    });
  } catch (e) {
    return handleApiError(res, e, 'Catalogue autocomplete search failed');
  }
}

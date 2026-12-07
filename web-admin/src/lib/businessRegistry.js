import {
  BUSINESS_CATEGORIES,
  BUSINESS_TYPES,
  SPECIALIZED_MODULES,
  getBusinessTypeById
} from '../data/businessTaxonomy.js';

export const REGISTRY_VERSION = '3.0.0';

export function getCategoryById(id) {
  return BUSINESS_CATEGORIES.find((c) => c.id === id || c.code === id) || null;
}

export {
  BUSINESS_CATEGORIES,
  BUSINESS_TYPES,
  SPECIALIZED_MODULES,
  getBusinessTypeById
};

const CATEGORY_TO_LEGACY_MODE = {
  'CAT-01': 'GENERAL',
  'CAT-02': 'TECH',
  'CAT-03': 'MEDICAL',
  'CAT-04': 'BAKERY',
  'CAT-05': 'RESTAURANT',
  'CAT-06': 'GARMENTS',
  'CAT-07': 'GARMENTS'
};

/**
 * Resolves unified multi-business configuration from a primary business type
 * plus optional secondary categories/types and explicit module overrides.
 */
export function resolveMultiBusinessConfig({
  primaryCategoryId = null,
  primaryBusinessTypeId = null,
  additionalCategoryIds = [],
  additionalBusinessTypeIds = [],
  explicitModules = null
} = {}) {
  const primaryBt = primaryBusinessTypeId ? getBusinessTypeById(primaryBusinessTypeId) : null;
  const resolvedPrimaryCatId = primaryCategoryId || primaryBt?.categoryId || 'CAT-01';

  const allTypeIds = Array.from(
    new Set([primaryBt?.id || primaryBusinessTypeId, ...(additionalBusinessTypeIds || [])].filter(Boolean))
  );
  const allCategoryIds = Array.from(
    new Set([
      resolvedPrimaryCatId,
      ...(additionalCategoryIds || []),
      ...allTypeIds.map((id) => getBusinessTypeById(id)?.categoryId).filter(Boolean)
    ])
  );

  const recommendedModulesSet = new Set();
  const unitsSet = new Set();

  for (const tid of allTypeIds) {
    const bt = getBusinessTypeById(tid);
    if (!bt) continue;
    for (const m of bt.enabledModules || []) recommendedModulesSet.add(m);
    for (const u of bt.defaultUnits || []) unitsSet.add(u);
  }
  for (const cid of allCategoryIds) {
    const cat = getCategoryById(cid);
    if (!cat) continue;
    for (const m of cat.modules || []) recommendedModulesSet.add(m);
    for (const u of cat.defaultUnits || []) unitsSet.add(u);
    if (!cat.modules || cat.modules.length === 0) {
      for (const bt of BUSINESS_TYPES.filter((t) => t.categoryId === cid)) {
        for (const m of bt.enabledModules || []) recommendedModulesSet.add(m);
        for (const u of bt.defaultUnits || []) unitsSet.add(u);
      }
    }
  }

  const recommendedModules = Array.from(recommendedModulesSet);
  const effectiveModules = Array.isArray(explicitModules) && explicitModules.length > 0
    ? Array.from(new Set(explicitModules.map((m) => String(m).trim().toUpperCase()).filter(Boolean)))
    : recommendedModules;

  const legacyMode = CATEGORY_TO_LEGACY_MODE[resolvedPrimaryCatId] || 'CUSTOM';

  return {
    registryVersion: REGISTRY_VERSION,
    primaryCategoryId: resolvedPrimaryCatId,
    primaryBusinessTypeId: primaryBt?.id || primaryBusinessTypeId || null,
    additionalCategoryIds: allCategoryIds.filter((id) => id !== resolvedPrimaryCatId),
    additionalBusinessTypeIds: allTypeIds.filter((id) => id !== (primaryBt?.id || primaryBusinessTypeId)),
    allCategoryIds,
    allTypeIds,
    recommendedModules,
    enabledModules: effectiveModules,
    supportedUnits: unitsSet.size > 0 ? Array.from(unitsSet) : ['pcs'],
    legacyMode
  };
}

export function searchRegistryCategoriesAndTypes(query = '', categories = BUSINESS_CATEGORIES, types = BUSINESS_TYPES) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return { categories, types };

  const matchingTypes = types.filter((t) => {
    const hay = `${t.name} ${t.code || ''} ${t.description || ''} ${(t.urduName || '')}`.toLowerCase();
    return hay.includes(q);
  });
  const matchedCatIdsFromTypes = new Set(matchingTypes.map((t) => t.categoryId));

  const matchingCategories = categories.filter((c) => {
    const hay = `${c.name} ${c.code || ''} ${c.urduName || ''} ${c.description || ''}`.toLowerCase();
    return hay.includes(q) || matchedCatIdsFromTypes.has(c.id);
  });

  return { categories: matchingCategories, types: matchingTypes };
}

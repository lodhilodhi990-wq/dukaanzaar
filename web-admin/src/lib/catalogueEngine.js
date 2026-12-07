// Universal Product Knowledge Engine & Smart 2-Character Token Search Engine
// Strict Ranking:
// 1. Exact existing merchant product match
// 2. Exact product phrase match
// 3. All-token relevant match (no unrelated family bleed like "fast" -> handsfree)
// 4. Relevant word-prefix match (name / model ahead of brand)
// 5. Verified alias match
// 6. Relevant brand / model match
// 7. Controlled single-token fuzzy fallback (never overrides multi-word intent)

import { buildUniversalCatalogue } from '../data/catalogueBuilder.js';
import { getBusinessTypeById } from '../data/businessTaxonomy.js';

let _cachedCatalogue = null;

export function normalizeText(str) {
  return String(str || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s.\-\/]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getInMemoryCatalogue() {
  if (!_cachedCatalogue) {
    _cachedCatalogue = buildUniversalCatalogue().map((it) => {
      const _nName = normalizeText(it.name);
      const _nBrand = normalizeText(it.brand);
      const _nModel = normalizeText(it.model);
      const _nVariant = normalizeText(it.variantName);
      const _nSub = normalizeText(it.subcategoryName);
      const _nSku = normalizeText(it.globalSku);
      const _nAliases = (it.aliases || []).map(normalizeText).filter(Boolean);
      const _tokens = `${_nName} ${_nBrand} ${_nModel} ${_nVariant} ${_nSub} ${_nAliases.join(' ')}`.split(' ').filter(Boolean);
      const _nameWords = `${_nName} ${_nModel}`.split(' ').filter(Boolean);
      return {
        ...it,
        _nName,
        _nBrand,
        _nModel,
        _nVariant,
        _nSub,
        _nSku,
        _nAliases,
        _tokens,
        _nameWords
      };
    });
  }
  return _cachedCatalogue;
}

export function resetCatalogueCacheForTests() {
  _cachedCatalogue = null;
}

export function boundedLevenshtein(a, b, maxDist = 1) {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  let prev = Array.from({ length: lb + 1 }, (_, j) => j);
  for (let i = 1; i <= la; i++) {
    const curr = [i];
    let minRow = i;
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr.push(val);
      if (val < minRow) minRow = val;
    }
    if (minRow > maxDist) return maxDist + 1;
    prev = curr;
  }
  return prev[lb];
}

// Scores a candidate strictly with multi-token AND integrity + minimum relevance threshold
export function scoreCandidateMatch(queryNorm, candidate) {
  if (!queryNorm || queryNorm.length < 2) return 0;

  const nameNorm = candidate._nName ?? normalizeText(candidate.name);
  const brandNorm = candidate._nBrand ?? normalizeText(candidate.brand);
  const modelNorm = candidate._nModel ?? normalizeText(candidate.model);
  const variantNorm = candidate._nVariant ?? normalizeText(candidate.variantName);
  const subNorm = candidate._nSub ?? normalizeText(candidate.subcategoryName);
  const skuNorm = candidate._nSku ?? normalizeText(candidate.sku || candidate.globalSku || candidate.skuBarcode);
  const aliasNorms = candidate._nAliases ?? (candidate.aliases || []).map(normalizeText).filter(Boolean);
  const nameWords = candidate._nameWords ?? `${nameNorm} ${modelNorm}`.split(' ').filter(Boolean);
  const fullPhraseText = `${nameNorm} ${variantNorm}`.trim();

  // Exact SKU / Barcode or exact full name match
  if (skuNorm && skuNorm === queryNorm) return 600;
  if (nameNorm === queryNorm || modelNorm === queryNorm) return 560;

  const qTokens = queryNorm.split(' ').filter((t) => t.length >= 1);

  // Single-token or prefix query path
  if (qTokens.length === 1) {
    const qt = qTokens[0];
    let s = 0;
    if (modelNorm.startsWith(qt)) s = Math.max(s, 420);
    if (nameNorm.startsWith(qt)) s = Math.max(s, 400);
    if (nameWords.some((w) => w.startsWith(qt))) s = Math.max(s, 360);
    if (aliasNorms.some((a) => a.startsWith(qt))) s = Math.max(s, 290);
    if (brandNorm.startsWith(qt)) s = Math.max(s, 260);
    if (variantNorm.startsWith(qt)) s = Math.max(s, 230);
    if (s === 0) {
      if (nameNorm.includes(qt) || modelNorm.includes(qt)) s = 210;
      else if (aliasNorms.some((a) => a.includes(qt))) s = 180;
      else if (variantNorm.includes(qt)) s = 160;
      else if (skuNorm && skuNorm.includes(qt)) s = 240;
    }
    // Controlled fuzzy fallback ONLY on single words >= 5 chars (min 2 chars prefix shared), NEVER on 2-4 char words like "data" -> "dany"!
    if (s === 0 && qt.length >= 5) {
      const tokens = candidate._tokens ?? `${nameNorm} ${modelNorm} ${brandNorm}`.split(' ').filter(Boolean);
      for (const ht of tokens) {
        if (ht.length >= 5 && ht.slice(0, 2) === qt.slice(0, 2) && Math.abs(ht.length - qt.length) <= 1) {
          const d = boundedLevenshtein(qt, ht, 1);
          if (d === 1) {
            s = Math.max(s, modelNorm.includes(ht) || nameNorm.includes(ht) ? 140 : 110);
          }
        }
      }
    }
    return s;
  }

  // Multi-word query path (e.g. "data cable fast", "charger 65w", "tapal danedar")
  // EVERY token must genuinely match inside name/model/variant/brand/subcategory/aliases.
  const combinedHaystack = `${nameNorm} ${modelNorm} ${variantNorm} ${brandNorm} ${subNorm} ${aliasNorms.join(' ')}`;
  const allTokensWordPool = combinedHaystack.split(' ').filter(Boolean);

  let matchedCount = 0;
  let coreNameHits = 0;
  let totalWeight = 0;

  for (const qt of qTokens) {
    let bestTokenWeight = 0;
    let hitInCoreName = false;

    for (const w of nameWords) {
      if (w === qt) { bestTokenWeight = Math.max(bestTokenWeight, 95); hitInCoreName = true; }
      else if (w.startsWith(qt)) { bestTokenWeight = Math.max(bestTokenWeight, 80); hitInCoreName = true; }
      else if (qt.length >= 3 && w.includes(qt)) { bestTokenWeight = Math.max(bestTokenWeight, 60); hitInCoreName = true; }
    }

    for (const w of allTokensWordPool) {
      if (w === qt) bestTokenWeight = Math.max(bestTokenWeight, 75);
      else if (w.startsWith(qt)) bestTokenWeight = Math.max(bestTokenWeight, 62);
      else if (qt.length >= 3 && w.includes(qt)) bestTokenWeight = Math.max(bestTokenWeight, 45);
    }

    if (bestTokenWeight > 0) {
      matchedCount++;
      if (hitInCoreName) coreNameHits++;
      totalWeight += bestTokenWeight;
    }
  }

  // Strictly reject candidates missing any required query token
  if (matchedCount < qTokens.length) {
    return 0;
  }

  // Also ensure multi-word product queries hit at least one core product name/model token (prevent alias-only false positives)
  if (coreNameHits === 0 && !aliasNorms.some((a) => a.includes(queryNorm))) {
    return 0;
  }

  let finalScore = 250 + totalWeight;
  if (nameNorm.includes(queryNorm) || modelNorm.includes(queryNorm)) finalScore += 180;
  else if (fullPhraseText.includes(queryNorm)) finalScore += 130;
  else if (aliasNorms.some((a) => a === queryNorm)) finalScore += 100;
  if (nameNorm.startsWith(qTokens[0]) || modelNorm.startsWith(qTokens[0])) finalScore += 45;

  return finalScore;
}

export function resolveShopScope(businessTypeId, enabledModules = [], additionalBusinessTypeIds = []) {
  const allBtIds = Array.from(new Set([businessTypeId, ...(additionalBusinessTypeIds || [])].filter(Boolean)));
  const resolvedBts = allBtIds.map((id) => getBusinessTypeById(id)).filter(Boolean);
  const bt = resolvedBts[0] || (businessTypeId ? getBusinessTypeById(businessTypeId) : null);
  if (resolvedBts.some((b) => b.code === 'BT_CAT25_MULTI_CATEGORY_STORE' || b.code === 'BT_CAT25_CUSTOM_SHOP')) {
    return { unrestricted: true, requiresSetup: false, bt, btCode: bt.code, btCodes: new Set(), catCodes: new Set(), activeModules: new Set(), explicitModules: new Set() };
  }
  const activeModules = new Set(
    [
      ...(enabledModules || []),
      ...resolvedBts.flatMap((b) => b.enabledModules || [])
    ].map((m) => String(m).toUpperCase()).filter(Boolean)
  );
  const explicitModules = new Set((enabledModules || []).map((m) => String(m).toUpperCase()).filter(Boolean));
  const btCodes = new Set(
    [
      ...resolvedBts.map((b) => b.code),
      ...allBtIds.map((id) => String(id).toUpperCase())
    ].filter(Boolean)
  );
  const catCodes = new Set(resolvedBts.map((b) => b.categoryCode).filter(Boolean));
  if (!bt && activeModules.size === 0) {
    return { unrestricted: false, requiresSetup: true, bt: null, btCode: '', btCodes, catCodes, activeModules, explicitModules };
  }
  return {
    unrestricted: false,
    requiresSetup: false,
    bt,
    btCode: bt?.code || String(businessTypeId || '').toUpperCase(),
    btCodes,
    catCodes,
    activeModules,
    explicitModules
  };
}

export function isTemplateAllowedForScope(template, scope) {
  if (scope.requiresSetup) return false;
  if (scope.unrestricted) return true;
  if (Array.isArray(template.businessTypeIds)) {
    for (const id of template.businessTypeIds) {
      if (scope.btCodes?.has(id) || id === scope.btCode) return true;
    }
  }
  if (Array.isArray(template.moduleCodes)) {
    for (const mc of template.moduleCodes) {
      if (!scope.activeModules.has(mc)) continue;
      if (!scope.bt) return true;
      if (scope.catCodes?.has(template.categoryCode) || template.categoryCode === scope.bt.categoryCode) return true;
      if (scope.explicitModules.has(mc) && ['DIGITAL_SERVICES', 'REPAIR_SHOP', 'SALON', 'RENTAL', 'WHOLESALE'].includes(mc)) {
        return true;
      }
    }
  }
  return false;
}

export function isTemplateAllowedForShop(template, businessTypeId, enabledModules = []) {
  return isTemplateAllowedForScope(template, resolveShopScope(businessTypeId, enabledModules));
}

export function searchSmartAutocomplete({
  query,
  tenantProducts = [],
  extraGlobalTemplates = [],
  businessTypeId = null,
  additionalBusinessTypeIds = [],
  enabledModules = [],
  limit = 15
}) {
  const qNorm = normalizeText(query);
  if (qNorm.length < 2) {
    return { query: qNorm, suggestions: [], elapsedMs: 0 };
  }
  const t0 = Date.now();
  const ranked = [];
  const seenKeys = new Set();

  // Tier 1: Shop's own inventory products (actual saved prices & stock!)
  for (const prod of tenantProducts) {
    if (prod.archived || prod.isArchived) continue;
    const variantList = Array.isArray(prod.variants) && prod.variants.length > 0 ? prod.variants : [null];
    for (const v of variantList) {
      if (v?.archived) continue;
      const candidate = {
        source: 'MERCHANT',
        productId: prod.id,
        variantId: v?.id || prod.id,
        sku: v?.skuBarcode || prod.skuBarcode || '',
        globalSku: prod.customAttributes?.globalSku || null,
        name: prod.name,
        brand: prod.brand || '',
        model: prod.model || '',
        variantName: v?.name || prod.variantName || '',
        categoryCode: prod.category || prod.categoryCode || '',
        subcategoryName: prod.subcategory || '',
        defaultUnit: v?.unit || prod.unit || 'pcs',
        // Real saved merchant prices & stock (NEVER fabricated!)
        suggestedPrice: Number(v?.price ?? prod.price ?? 0),
        suggestedCost: Number(v?.cost ?? prod.cost ?? 0),
        currentQty: Number(v?.quantity ?? v?.stockQty ?? prod.qty ?? 0),
        qrPayload: v?.qrPayload || v?.qrCode || prod.qrCode || '',
        aliases: prod.tags || []
      };
      const matchScore = scoreCandidateMatch(qNorm, candidate);
      if (matchScore > 0) {
        const freqBoost = Math.min(40, Number(prod.saleFrequency || 0));
        const key = `M|${prod.id}|${candidate.variantName}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          ranked.push({ ...candidate, score: 2000 + matchScore + freqBoost });
        }
      }
    }
  }

  // Tier 2: Verified Universal Catalogue strictly scoped to Business Type & Enabled Modules
  // Zero fabricated global prices (`suggestedPrice: null`, `suggestedCost: null`)!
  const shopScope = resolveShopScope(businessTypeId, enabledModules, additionalBusinessTypeIds);
  if (!shopScope.requiresSetup) {
    const memCat = getInMemoryCatalogue();
    const universalPool = extraGlobalTemplates.length > 0 ? [...extraGlobalTemplates, ...memCat] : memCat;

    for (const tpl of universalPool) {
      if (!isTemplateAllowedForScope(tpl, shopScope)) continue;
      const matchScore = scoreCandidateMatch(qNorm, tpl);
      if (matchScore >= 110) {
        const dedupeKey = `G|${normalizeText(tpl.name)}|${normalizeText(tpl.variantName)}`;
        if (seenKeys.has(dedupeKey)) continue;
        seenKeys.add(dedupeKey);
        ranked.push({
          source: 'GLOBAL_CATALOGUE',
          globalSku: tpl.globalSku || tpl.id,
          name: tpl.name,
          brand: tpl.brand || '',
          model: tpl.model || '',
          variantName: tpl.variantName || '',
          productFamily: tpl.productFamily || 'GENERAL_UNIT',
          attributeKeys: tpl.attributeKeys || [],
          categoryCode: tpl.categoryCode,
          categoryName: tpl.categoryName,
          subcategoryName: tpl.subcategoryName,
          defaultUnit: tpl.defaultUnit || 'pcs',
          suggestedPrice: null,
          suggestedCost: null,
          moduleCodes: tpl.moduleCodes || [],
          verified: tpl.verified !== false,
          score: 500 + matchScore
        });
      }
    }
  }

  ranked.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return {
    query: qNorm,
    requiresBusinessSetup: shopScope.requiresSetup,
    suggestions: ranked.slice(0, Math.max(1, Math.min(50, limit))),
    elapsedMs: Date.now() - t0
  };
}

export function findDuplicateCandidates({ name, brand, model, variantName, skuBarcode, existingProducts = [] }) {
  const nName = normalizeText(name);
  const nBrand = normalizeText(brand);
  const nModel = normalizeText(model);
  const nVar = normalizeText(variantName);
  const nSku = normalizeText(skuBarcode);

  const duplicates = [];
  for (const p of existingProducts) {
    if (p.archived || p.isArchived) continue;
    const firstVar = Array.isArray(p.variants) && p.variants.length > 0 ? p.variants[0] : null;
    const pName = normalizeText(p.name);
    const pBrand = normalizeText(p.brand);
    const pModel = normalizeText(p.model);
    const pVar = normalizeText(firstVar?.name || p.variantName);
    const pSku = normalizeText(firstVar?.skuBarcode || p.skuBarcode);

    const exactSku = nSku && pSku && nSku === pSku;
    const exactName = nName && pName === nName;
    const similarName = nName.length >= 5 && pName.length >= 5 && (pName === nName || boundedLevenshtein(nName, pName, 1) <= 1);
    const sameBrandModel = nBrand && pBrand === nBrand && nModel && pModel === nModel;

    if (exactSku || exactName || similarName || sameBrandModel) {
      duplicates.push({
        productId: p.id,
        variantId: firstVar?.id || p.id,
        name: p.name,
        brand: p.brand || '',
        model: p.model || '',
        variantName: firstVar?.name || p.variantName || '',
        skuBarcode: firstVar?.skuBarcode || p.skuBarcode || '',
        qrCode: firstVar?.qrPayload || p.qrCode || '',
        qty: Number(firstVar?.quantity ?? p.qty ?? 0),
        price: Number(firstVar?.price ?? p.price ?? 0),
        cost: Number(firstVar?.cost ?? p.cost ?? 0),
        matchReason: exactSku
          ? 'EXACT_BARCODE'
          : exactName && (!nVar || nVar === pVar)
            ? 'EXACT_NAME_VARIANT'
            : sameBrandModel
              ? 'SAME_BRAND_MODEL_DIFF_VARIANT'
              : 'SIMILAR_NAME'
      });
    }
  }
  return duplicates.slice(0, 5);
}

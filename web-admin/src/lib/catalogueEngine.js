// Universal Product Knowledge Engine & Smart 2-Character Autocomplete
// Business-type + enabled-module scoped, multilingual (English, Urdu, Roman Urdu),
// deterministic ranking (<50ms on server), and duplicate product detection.

import { buildUniversalCatalogue } from '../data/catalogueBuilder.js';
import { getBusinessTypeById } from '../data/businessTaxonomy.js';

let _cachedCatalogue = null;

export function getInMemoryCatalogue() {
  if (!_cachedCatalogue) {
    _cachedCatalogue = buildUniversalCatalogue().map((it) => {
      const _nName = normalizeText(it.name);
      const _nBrand = normalizeText(it.brand);
      const _nModel = normalizeText(it.model);
      const _nVariant = normalizeText(it.variantName);
      const _nSku = normalizeText(it.globalSku);
      const _nAliases = (it.aliases || []).map(normalizeText).filter(Boolean);
      const _tokens = `${_nName} ${_nBrand} ${_nModel} ${_nVariant} ${_nAliases.join(' ')}`.split(' ').filter(Boolean);
      const _quickHay = `${_nName} ${_nBrand} ${_nModel} ${_nVariant} ${_nSku} ${_nAliases.join(' ')}`;
      return {
        ...it,
        _nName,
        _nBrand,
        _nModel,
        _nVariant,
        _nSku,
        _nAliases,
        _tokens,
        _quickHay
      };
    });
  }
  return _cachedCatalogue;
}

export function normalizeText(str) {
  return String(str || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s.\-\/]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function boundedLevenshtein(a, b, maxDist = 2) {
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

export function scoreCandidateMatch(queryNorm, candidate) {
  if (!queryNorm) return 0;
  const nameNorm = candidate._nName ?? normalizeText(candidate.name);
  const brandNorm = candidate._nBrand ?? normalizeText(candidate.brand);
  const modelNorm = candidate._nModel ?? normalizeText(candidate.model);
  const variantNorm = candidate._nVariant ?? normalizeText(candidate.variantName);
  const skuNorm = candidate._nSku ?? normalizeText(candidate.sku || candidate.globalSku || candidate.skuBarcode);
  const aliasNorms = candidate._nAliases ?? (candidate.aliases || []).map(normalizeText).filter(Boolean);

  if (skuNorm && skuNorm === queryNorm) return 220;
  if (nameNorm === queryNorm) return 200;

  let score = 0;
  if (nameNorm.startsWith(queryNorm)) score += 140;
  else if (brandNorm.startsWith(queryNorm) || modelNorm.startsWith(queryNorm)) score += 120;
  else if (aliasNorms.some((a) => a.startsWith(queryNorm))) score += 110;

  if (score === 0) {
    const quickHay = candidate._quickHay;
    if (quickHay && quickHay.includes(queryNorm)) {
      if (nameNorm.includes(queryNorm)) score += 85;
      else if (variantNorm.includes(queryNorm)) score += 72;
      else if (aliasNorms.some((a) => a.includes(queryNorm))) score += 75;
      else score += 80;
    } else if (!quickHay) {
      if (nameNorm.includes(queryNorm)) score += 85;
      else if (variantNorm.includes(queryNorm)) score += 72;
      else if (aliasNorms.some((a) => a.includes(queryNorm))) score += 75;
      else if (skuNorm && skuNorm.includes(queryNorm)) score += 90;
    }
  }

  // Fast skip: if single-token query < 4 chars and didn't hit quickHay substring, skip Levenshtein completely
  const qTokens = queryNorm.split(' ').filter(Boolean);
  if (score === 0 && qTokens.length === 1 && queryNorm.length < 4) {
    return 0;
  }

  // Multi-token match or bounded fuzzy tolerance on tokens >= 4 chars
  if (score > 0 && qTokens.length === 1) return score;

  const haystackTokens = candidate._tokens ?? `${nameNorm} ${brandNorm} ${modelNorm} ${variantNorm} ${aliasNorms.join(' ')}`.split(' ').filter(Boolean);
  let allTokensHit = true;
  let tokenScore = 0;
  for (const qt of qTokens) {
    let bestQt = 0;
    for (const ht of haystackTokens) {
      if (ht.startsWith(qt)) bestQt = Math.max(bestQt, 55);
      else if (ht.includes(qt)) bestQt = Math.max(bestQt, 32);
      else if (qt.length >= 4 && Math.abs(ht.length - qt.length) <= 2 && ht[0] === qt[0]) {
        const d = boundedLevenshtein(qt, ht, 2);
        if (d <= 2) bestQt = Math.max(bestQt, (modelNorm.includes(ht) || nameNorm.includes(ht) ? 40 : 18) - d * 5);
      }
    }
    if (bestQt === 0) allTokensHit = false;
    tokenScore += bestQt;
  }

  if (allTokensHit && tokenScore > 0) {
    score = Math.max(score, 60) + Math.round(tokenScore / Math.max(1, qTokens.length));
  } else if (score === 0 && qTokens.length === 1 && tokenScore > 0) {
    score = tokenScore;
  }

  return score;
}

export function resolveShopScope(businessTypeId, enabledModules = []) {
  if (!businessTypeId && (!enabledModules || enabledModules.length === 0)) {
    return { unrestricted: true, bt: null, btCode: '', activeModules: new Set() };
  }
  const bt = businessTypeId ? getBusinessTypeById(businessTypeId) : null;
  if (bt && (bt.code === 'BT_CAT25_MULTI_CATEGORY_STORE' || bt.code === 'BT_CAT25_CUSTOM_SHOP')) {
    return { unrestricted: true, bt, btCode: bt.code, activeModules: new Set() };
  }
  const activeModules = new Set(
    [...(enabledModules || []), ...(bt?.enabledModules || [])].map((m) => String(m).toUpperCase())
  );
  const explicitModules = new Set((enabledModules || []).map((m) => String(m).toUpperCase()));
  return {
    unrestricted: false,
    bt,
    btCode: bt?.code || String(businessTypeId || '').toUpperCase(),
    activeModules,
    explicitModules
  };
}

export function isTemplateAllowedForScope(template, scope) {
  if (scope.unrestricted) return true;
  if (scope.btCode && Array.isArray(template.businessTypeIds) && template.businessTypeIds.includes(scope.btCode)) {
    return true;
  }
  if (Array.isArray(template.moduleCodes)) {
    for (const mc of template.moduleCodes) {
      if (!scope.activeModules.has(mc)) continue;
      if (!scope.bt) return true;
      if (template.categoryCode === scope.bt.categoryCode) return true;
      if (scope.explicitModules.has(mc) && (mc === 'DIGITAL_SERVICES' || mc === 'REPAIR_SHOP' || mc === 'SALON' || mc === 'RENTAL' || mc === 'WHOLESALE')) {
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

  // Tier 1: Shop's own inventory products (highest priority + frequent items boost)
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
        defaultUnit: v?.unit || prod.unit || 'pcs',
        suggestedPrice: Number(v?.price ?? prod.price ?? 0),
        suggestedCost: Number(v?.cost ?? prod.cost ?? 0),
        currentQty: Number(v?.quantity ?? v?.stockQty ?? prod.qty ?? 0),
        qrPayload: v?.qrPayload || v?.qrCode || prod.qrCode || '',
        aliases: prod.tags || []
      };
      const matchScore = scoreCandidateMatch(qNorm, candidate);
      if (matchScore > 0) {
        const freqBoost = Math.min(40, Number(prod.saleFrequency || 0));
        const totalScore = 1000 + matchScore + freqBoost;
        const key = `M|${prod.id}|${candidate.variantName}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          ranked.push({ ...candidate, score: totalScore });
        }
      }
    }
  }

  // Tier 2: Verified Universal Catalogue + Approved DB GlobalProducts strictly scoped to business + modules
  const shopScope = resolveShopScope(businessTypeId, enabledModules);
  const memCat = getInMemoryCatalogue();
  const universalPool = extraGlobalTemplates.length > 0 ? [...extraGlobalTemplates, ...memCat] : memCat;
  for (const tpl of universalPool) {
    if (!isTemplateAllowedForScope(tpl, shopScope)) continue;
    const matchScore = scoreCandidateMatch(qNorm, tpl);
    if (matchScore > 0) {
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
        categoryCode: tpl.categoryCode,
        categoryName: tpl.categoryName,
        subcategoryName: tpl.subcategoryName,
        defaultUnit: tpl.defaultUnit || 'pcs',
        suggestedPrice: Number(tpl.suggestedPrice || 0),
        suggestedCost: Number(tpl.suggestedCost || 0),
        moduleCodes: tpl.moduleCodes || [],
        verified: tpl.verified !== false,
        score: 400 + matchScore
      });
    }
  }

  ranked.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return {
    query: qNorm,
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
    const similarName = nName && pName && (pName.includes(nName) || nName.includes(pName) || boundedLevenshtein(nName, pName, 2) <= 2);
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

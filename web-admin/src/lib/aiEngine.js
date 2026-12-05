// Provider-Independent AI Assistant & Visual Product Recognition Engine for DukaanZaar
// - Zero mandatory paid API key: works 100% deterministically offline/on-server via rule engine + taxonomy + catalogue
// - Optional external provider support (GEMINI_API_KEY / GROQ_API_KEY / OLLAMA_URL) strictly server-side
// - Always returns structured proposals with `confirmationRequired: true` for mutating actions
// - Read-only financial & inventory queries compute real grounded numbers from DB summaries (never fabricated)

import { searchSmartAutocomplete, findDuplicateCandidates, normalizeText } from './catalogueEngine.js';
import { getBusinessTypeById } from '../data/businessTaxonomy.js';

function extractNumberAfterKeywords(text, keywords) {
  // Check Roman Urdu / English suffix form first: "450 ka khareeda", "650 me bechna"
  for (const kw of keywords) {
    const reBefore = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:ka|ki|ke|me|mein|rs\\.?|pkr)?\\s*(?:${kw})`, 'i');
    const m2 = text.match(reBefore);
    if (m2) return Number(m2[1]);
  }
  for (const kw of keywords) {
    const re = new RegExp(`(?:${kw})\\s*(?:rs\\.?|pkr|rp|=|:|to)?\\s*(\\d+(?:\\.\\d+)?)`, 'i');
    const m = text.match(re);
    if (m) return Number(m[1]);
  }
  return null;
}

function extractQuantityAndUnit(text) {
  const m = text.match(/(\d+(?:\.\d+)?)\s*(pcs|pieces|piece|pc|packets|packet|pack|pkt|strips|strip|kg|kilo|g|gm|ltr|liter|litre|box|boxes|carton|peti|bottles|bottle|bags|bag|sets|set|pairs|pair)?\b/i);
  if (!m) return { qty: null, unit: null };
  const rawUnit = (m[2] || '').toLowerCase();
  const unitMap = {
    piece: 'pcs', pieces: 'pcs', pc: 'pcs', pcs: 'pcs',
    packet: 'pack', packets: 'pack', pkt: 'pack', pack: 'pack',
    strips: 'strip', strip: 'strip',
    kilo: 'kg', kg: 'kg', gm: 'g', g: 'g',
    liter: 'ltr', litre: 'ltr', ltr: 'ltr',
    boxes: 'box', box: 'box',
    carton: 'carton', peti: 'carton',
    bottles: 'bottle', bottle: 'bottle',
    bags: 'bag', bag: 'bag',
    sets: 'set', set: 'set',
    pairs: 'pair', pair: 'pair'
  };
  return { qty: Number(m[1]), unit: unitMap[rawUnit] || null };
}

function extractCleanProductPhrase(text) {
  return text
    .replace(/\b(add|khareeda|khareedi|purchase|buy|stock|mein|me|ka|ki|ke|ko|karo|kar\s*do|please|bana\s*do|nikalo|print|labels?|stickers?|qr|barcodes?|price|bechna\s*hai|sell|becho|sale|sold|update|change|set|to|rs\.?|pkr|hai|aur|rakh\s*do|entry)\b/gi, ' ')
    .replace(/\b\d+(?:\.\d+)?\s*(pcs|pieces|piece|pc|packets|packet|pack|pkt|strips|strip|kg|kilo|g|gm|ltr|liter|litre|box|boxes|carton|peti|bottles|bottle|bags|bag|sets|set|pairs|pair)?\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function interpretPosInstruction({
  text,
  businessTypeId = null,
  enabledModules = [],
  tenantProducts = [],
  metrics = null
}) {
  const raw = String(text || '').trim();
  if (!raw) {
    return { actionType: 'EMPTY', confirmationRequired: false, message: 'Please enter a command or question.', actions: [] };
  }
  const lower = normalizeText(raw);

  // 1. Read-Only Business / Financial Intelligence Queries
  if (
    /\b(aaj\s*ki\s*sale|today\s*sale|kitna\s*munafa|profit|low\s*stock|stock\s*kam|udhaar|credit\s*due|top\s*selling|zyada\s*bikne|summary|report)\b/i.test(lower)
  ) {
    const m = metrics || {};
    const answers = [];
    if (/sale|bikri|revenue|aaj/i.test(lower)) {
      answers.push(`Today's Sales: PKR ${Number(m.todaySales || 0).toLocaleString()} across ${Number(m.todayBills || 0)} bills.`);
    }
    if (/munafa|profit|margin/i.test(lower)) {
      answers.push(`Estimated Net Profit Today: PKR ${Number(m.todayProfit || 0).toLocaleString()}.`);
    }
    if (/kam|low|khatam|stock/i.test(lower)) {
      const lowList = (m.lowStockItems || []).slice(0, 5).map((i) => `${i.name} (${i.qty})`).join(', ');
      answers.push(lowList ? `Low Stock Alerts (${m.lowStockCount || 0}): ${lowList}.` : 'All tracked items are above threshold.');
    }
    if (/udhaar|credit|hisaab|bakaya/i.test(lower)) {
      answers.push(`Total Customer Udhaar Receivable: PKR ${Number(m.totalUdhaarDue || 0).toLocaleString()}.`);
    }
    if (/top|zyada|bikne|best/i.test(lower)) {
      const topList = (m.topSelling || []).slice(0, 5).map((i) => `${i.name} (${i.soldQty})`).join(', ');
      answers.push(topList ? `Top Selling Products: ${topList}.` : 'No sales recorded yet for top ranking.');
    }
    return {
      actionType: 'FINANCIAL_QUERY',
      provider: 'OFFLINE_RULE_ENGINE',
      confidence: 0.96,
      confirmationRequired: false,
      message: answers.join(' ') || `Today's Sales: PKR ${Number(m.todaySales || 0).toLocaleString()} | Udhaar Due: PKR ${Number(m.totalUdhaarDue || 0).toLocaleString()}.`,
      metricsSnapshot: m,
      actions: []
    };
  }

  // 2. Digital / Financial Services shortcut (EasyPaisa / JazzCash / Easyload)
  if (/\b(easypaisa|jazzcash|easyload|mobile\s*load)\b/i.test(lower)) {
    const amountMatch = lower.match(/\b(\d{2,7})\b/);
    const amount = amountMatch ? Number(amountMatch[1]) : 0;
    const op = /jazzcash/i.test(lower) ? 'JazzCash' : /easyload|load/i.test(lower) ? 'Easyload' : 'EasyPaisa';
    const isOut = /\b(nikal|withdraw|cash\s*out|out)\b/i.test(lower);
    return {
      actionType: 'DIGITAL_SERVICE_TXN',
      provider: 'OFFLINE_RULE_ENGINE',
      confidence: 0.92,
      confirmationRequired: true,
      message: `Prepared ${op} ${isOut ? 'Cash-Out' : 'Cash-In / Deposit'} proposal for PKR ${amount.toLocaleString()}. Confirm to record.`,
      proposedPayload: {
        operator: op,
        txnKind: isOut ? 'CASH_OUT' : 'CASH_IN',
        amount,
        commission: Math.round(amount * 0.005)
      },
      actions: []
    };
  }

  const productPhrase = extractCleanProductPhrase(raw);
  const auto = searchSmartAutocomplete({
    query: productPhrase || raw,
    tenantProducts,
    businessTypeId,
    enabledModules,
    limit: 5
  });
  const bestMatch = auto.suggestions[0] || null;
  const duplicates = findDuplicateCandidates({
    name: bestMatch?.name || productPhrase || raw,
    brand: bestMatch?.brand,
    model: bestMatch?.model,
    variantName: bestMatch?.variantName,
    existingProducts: tenantProducts
  });

  // 3. Label / QR Sticker Print Proposal
  if (/\b(qr|label|sticker|barcode|nikalo|print)\b/i.test(lower)) {
    const qtyInfo = extractQuantityAndUnit(raw);
    const copies = Math.min(500, Math.max(1, Number(qtyInfo.qty || 10)));
    return {
      actionType: 'GENERATE_LABELS',
      provider: 'OFFLINE_RULE_ENGINE',
      confidence: bestMatch ? 0.93 : 0.72,
      confirmationRequired: true,
      message: bestMatch
        ? `Ready to generate ${copies} QR & Barcode labels for "${bestMatch.name}".`
        : `Specify or pick the exact product to print ${copies} QR labels.`,
      matchedProduct: bestMatch,
      candidates: auto.suggestions,
      proposedPayload: {
        productId: bestMatch?.productId || null,
        productName: bestMatch?.name || productPhrase,
        copies
      }
    };
  }

  // 4. Price Update Proposal
  if (/\b(price|rate|qeemat|kimat|kar\s*do|update|badha|kam\s*kar)\b/i.test(lower) && !/\b(khareed|add|stock|aaya|nayi|new)\b/i.test(lower)) {
    const newPrice = extractNumberAfterKeywords(lower, ['price', 'rate', 'qeemat', 'to', 'kar\\s*do', 'pe', 'par']) ||
      Number((lower.match(/\b(\d{2,7})\b/) || [])[1] || 0);
    return {
      actionType: 'UPDATE_PRICE',
      provider: 'OFFLINE_RULE_ENGINE',
      confidence: bestMatch && newPrice > 0 ? 0.91 : 0.65,
      confirmationRequired: true,
      message: bestMatch && newPrice > 0
        ? `Propose updating selling price of "${bestMatch.name}" from PKR ${bestMatch.suggestedPrice} to PKR ${newPrice}. Existing QR stickers remain valid.`
        : `Could not confirm target product and new price clearly. Pick a candidate below.`,
      matchedProduct: bestMatch,
      candidates: auto.suggestions,
      proposedPayload: {
        productId: bestMatch?.productId || null,
        productName: bestMatch?.name || productPhrase,
        newPrice
      }
    };
  }

  // 5. Stock Entry / Restock / New Product Proposal
  if (/\b(khareed|purchase|add|stock|entry|rakh|bechna|box|carton|piece|pcs|strip|packet)\b/i.test(lower)) {
    const { qty, unit } = extractQuantityAndUnit(raw);
    const cost = extractNumberAfterKeywords(lower, ['khareeda', 'khareedi', 'cost', 'purchase', 'cp', 'liya']);
    const sellPrice = extractNumberAfterKeywords(lower, ['bechna', 'sell', 'price', 'rate', 'sale', 'sp']);
    const nums = [...raw.matchAll(/\b(\d+(?:\.\d+)?)\b/g)].map((m) => Number(m[1]));

    const resolvedQty = qty || nums[0] || 1;
    const resolvedCost = cost ?? bestMatch?.suggestedCost ?? 0;
    const resolvedPrice = sellPrice ?? (resolvedCost > 0 && nums.length >= 3 ? nums[nums.length - 1] : null) ?? bestMatch?.suggestedPrice ?? 0;

    const existingDuplicate = duplicates[0] || null;
    return {
      actionType: existingDuplicate ? 'RESTOCK_EXISTING' : 'ADD_PRODUCT_STOCK',
      provider: 'OFFLINE_RULE_ENGINE',
      confidence: bestMatch ? 0.9 : 0.74,
      confirmationRequired: true,
      message: existingDuplicate
        ? `Duplicate check matched existing "${existingDuplicate.name}" (current stock ${existingDuplicate.qty}). Propose restocking +${resolvedQty} keeping permanent QR.`
        : `Prepared new stock entry for "${bestMatch?.name || productPhrase}" (+${resolvedQty} ${unit || bestMatch?.defaultUnit || 'pcs'}, Sell PKR ${resolvedPrice}, Cost PKR ${resolvedCost}). Confirm to save.`,
      matchedProduct: bestMatch,
      existingDuplicate,
      candidates: auto.suggestions,
      proposedPayload: {
        productId: existingDuplicate?.productId || null,
        globalSku: bestMatch?.globalSku || null,
        name: existingDuplicate?.name || bestMatch?.name || productPhrase || raw,
        brand: bestMatch?.brand || '',
        model: bestMatch?.model || '',
        variantName: bestMatch?.variantName || '',
        qty: resolvedQty,
        unit: unit || bestMatch?.defaultUnit || 'pcs',
        cost: resolvedCost,
        price: resolvedPrice
      }
    };
  }

  // 6. POS Sale / Quick Billing Proposal
  const qtyInfo = extractQuantityAndUnit(raw);
  if (bestMatch) {
    const sellQty = qtyInfo.qty || 1;
    return {
      actionType: 'ADD_TO_CART',
      provider: 'OFFLINE_RULE_ENGINE',
      confidence: 0.85,
      confirmationRequired: true,
      message: `Add ${sellQty} x "${bestMatch.name}" (PKR ${bestMatch.suggestedPrice}) to checkout cart?`,
      matchedProduct: bestMatch,
      candidates: auto.suggestions,
      proposedPayload: {
        productId: bestMatch.productId || null,
        name: bestMatch.name,
        qty: sellQty,
        price: bestMatch.suggestedPrice
      }
    };
  }

  return {
    actionType: 'AMBIGUOUS',
    provider: 'OFFLINE_RULE_ENGINE',
    confidence: 0.4,
    confirmationRequired: false,
    message: 'Could not identify the exact action. Try: "add 20 Samsung Type-C cable cost 450 price 650" or "Panadol price 50" or "aaj ki sale".',
    candidates: auto.suggestions
  };
}

export async function recognizeProductFromPhoto({
  hints = '',
  extractedText = '',
  filename = '',
  imageBase64 = '',
  businessTypeId = null,
  enabledModules = [],
  tenantProducts = []
}) {
  const combinedQuery = [extractedText, hints, filename.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ')]
    .filter(Boolean)
    .join(' ')
    .trim();

  let aiVisionLabel = '';
  let provider = 'OFFLINE_VISION_MATCHER';

  // Optional Gemini Vision API only when GEMINI_API_KEY exists server-side and base64 image is provided
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey && imageBase64 && imageBase64.length > 64) {
    try {
      const cleanB64 = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
      const bt = businessTypeId ? getBusinessTypeById(businessTypeId) : null;
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              parts: [
                {
                  text: `Identify the retail product brand, model/variant, and pack size concisely in 4-8 words for a ${bt?.name || 'retail'} shop. Return only the product name string.`
                },
                { inline_data: { mime_type: 'image/jpeg', data: cleanB64 } }
              ]
            }]
          })
        }
      );
      if (resp.ok) {
        const json = await resp.json();
        const candidateText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (candidateText.trim()) {
          aiVisionLabel = candidateText.trim();
          provider = 'GEMINI_VISION_WITH_CATALOGUE_GROUNDING';
        }
      }
    } catch {
      // Fallback cleanly to deterministic offline matcher
    }
  }

  const effectiveQuery = [aiVisionLabel, combinedQuery].filter(Boolean).join(' ').trim();
  const searchRes = effectiveQuery.length >= 2
    ? searchSmartAutocomplete({
        query: effectiveQuery,
        tenantProducts,
        businessTypeId,
        enabledModules,
        limit: 8
      })
    : { suggestions: [] };

  return {
    provider,
    recognizedQuery: effectiveQuery,
    confirmationRequired: true,
    candidates: searchRes.suggestions,
    message: searchRes.suggestions.length > 0
      ? `Found ${searchRes.suggestions.length} matching candidate(s) for "${effectiveQuery}". Please select & confirm before adding stock.`
      : 'No exact visual match found in active business catalogue. Enter 2+ characters from packaging or product name.'
  };
}

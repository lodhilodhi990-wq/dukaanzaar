// Browser IndexedDB Offline POS Persistence Layer
// Stores: shopProducts, offlineCatalogue, syncOutbox, heldBills, configMeta
// Provides instant offline 2-char autocomplete, offline QR verify & checkout queueing,
// and automatic replay synchronization on reconnect.

const DB_NAME = 'dukaanzaar_pos_offline_v1';
const DB_VERSION = 1;
const STORES = ['products', 'catalogue', 'outbox', 'heldBills', 'meta'];

const memoryFallback = {
  products: new Map(),
  catalogue: new Map(),
  outbox: new Map(),
  heldBills: new Map(),
  meta: new Map()
};

function openDb() {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      resolve(null);
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) {
        if (!db.objectStoreNames.contains(s)) {
          db.createObjectStore(s, { keyPath: 'id' });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

async function idbGetAll(storeName) {
  const db = await openDb();
  if (!db) return Array.from(memoryFallback[storeName].values());
  return new Promise((resolve) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => resolve([]);
  });
}

async function idbPutMany(storeName, rows) {
  const db = await openDb();
  if (!db) {
    for (const r of rows) memoryFallback[storeName].set(r.id, r);
    return;
  }
  return new Promise((resolve) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const r of rows) store.put(r);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

async function idbClearAndPutMany(storeName, rows) {
  const db = await openDb();
  if (!db) {
    memoryFallback[storeName].clear();
    for (const r of rows) memoryFallback[storeName].set(r.id, r);
    return;
  }
  return new Promise((resolve) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.clear();
    for (const r of rows) store.put(r);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

async function idbDelete(storeName, id) {
  const db = await openDb();
  if (!db) {
    memoryFallback[storeName].delete(id);
    return;
  }
  return new Promise((resolve) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function cacheShopProductsOffline(products = []) {
  await idbClearAndPutMany('products', products.map((p) => ({ ...p, id: String(p.id) })));
}

export async function getOfflineShopProducts() {
  return idbGetAll('products');
}

export async function cacheUniversalCatalogueOffline(items = [], metaInfo = {}) {
  const rows = items.map((it) => ({ ...it, id: String(it.globalSku || it.id) }));
  await idbClearAndPutMany('catalogue', rows);
  await idbPutMany('meta', [{ id: 'catalogueMeta', ...metaInfo, count: rows.length, cachedAt: new Date().toISOString() }]);
}

export async function getOfflineCatalogueStats() {
  const metas = await idbGetAll('meta');
  return metas.find((m) => m.id === 'catalogueMeta') || null;
}

export async function saveHeldBillsOffline(bills = []) {
  await idbClearAndPutMany('heldBills', bills.map((b) => ({ ...b, id: String(b.id) })));
}

export async function loadHeldBillsOffline() {
  return idbGetAll('heldBills');
}

export async function enqueueOfflineOperation(opType, endpoint, method, body) {
  const entry = {
    id: body.operationId || `OP-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    opType,
    endpoint,
    method: method || 'POST',
    body,
    createdAt: new Date().toISOString(),
    retries: 0
  };
  await idbPutMany('outbox', [entry]);
  return entry;
}

export async function getOfflineOutbox() {
  return idbGetAll('outbox');
}

export async function flushOfflineOutbox(apiFetchFn) {
  const queue = await idbGetAll('outbox');
  let synced = 0;
  let failed = 0;
  for (const item of queue) {
    try {
      await apiFetchFn(item.endpoint, {
        method: item.method || 'POST',
        body: item.body
      });
      await idbDelete('outbox', item.id);
      synced++;
    } catch {
      failed++;
      item.retries = (item.retries || 0) + 1;
      await idbPutMany('outbox', [item]);
    }
  }
  return { synced, failed, remaining: failed };
}

export async function offlineSearchAutocomplete(query, businessTypeId = null, enabledModules = [], limit = 15) {
  const q = String(query || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (q.length < 2) return [];
  const qTokens = q.split(' ').filter(Boolean);
  const [products, catalogue] = await Promise.all([idbGetAll('products'), idbGetAll('catalogue')]);

  const matches = [];
  for (const p of products) {
    if (p.archived) continue;
    const v = Array.isArray(p.variants) && p.variants[0] ? p.variants[0] : {};
    const hay = `${p.name} ${p.brand || ''} ${p.model || ''} ${v.name || ''} ${v.skuBarcode || ''}`.toLowerCase();
    if (qTokens.every((t) => hay.includes(t))) {
      matches.push({
        source: 'MERCHANT',
        productId: p.id,
        variantId: v.id || p.id,
        name: p.name,
        brand: p.brand || '',
        variantName: v.name || '',
        sku: v.skuBarcode || '',
        qrPayload: v.qrPayload || '',
        suggestedPrice: Number(v.price || 0),
        suggestedCost: Number(v.cost || 0),
        currentQty: Number(v.quantity || 0),
        defaultUnit: v.unit || 'pcs',
        score: hay.startsWith(q) ? 2400 : 2000
      });
    }
  }

  for (const tpl of catalogue) {
    if (!businessTypeId && (!enabledModules || enabledModules.length === 0)) continue;
    if (businessTypeId && Array.isArray(tpl.businessTypeIds) && tpl.businessTypeIds.length > 0) {
      const modMatch = Array.isArray(tpl.moduleCodes) && tpl.moduleCodes.some((m) => enabledModules.includes(m));
      if (!tpl.businessTypeIds.includes(businessTypeId) && !modMatch) continue;
    }
    const core = `${tpl.name} ${tpl.model || ''}`.toLowerCase();
    const hay = `${core} ${tpl.brand || ''} ${tpl.variantName || ''} ${(tpl.aliases || []).join(' ')}`.toLowerCase();
    if (!qTokens.every((t) => hay.includes(t))) continue;
    if (qTokens.length > 1 && !qTokens.some((t) => core.includes(t))) continue;

    let score = 500;
    if (core.includes(q)) score += 250;
    if (core.startsWith(qTokens[0])) score += 100;

    matches.push({
      source: 'GLOBAL_CATALOGUE',
      globalSku: tpl.globalSku,
      name: tpl.name,
      brand: tpl.brand || '',
      model: tpl.model || '',
      variantName: tpl.variantName || '',
      productFamily: tpl.productFamily || 'GENERAL_UNIT',
      attributeKeys: tpl.attributeKeys || [],
      defaultUnit: tpl.defaultUnit || 'pcs',
      suggestedPrice: null,
      suggestedCost: null,
      score
    });
  }

  matches.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return matches.slice(0, limit);
}

export async function offlineResolveScanCode(rawCode, tenantId = null) {
  const code = String(rawCode || '').trim();
  if (!code) return { error: 'Empty scan code' };
  if (code.startsWith('DZ1|')) {
    const parts = code.split('|');
    if (parts[1] && tenantId && parts[1] !== tenantId) {
      return { crossTenantBlocked: true, error: 'Security block: QR belongs to another shop tenant' };
    }
  }
  const products = await idbGetAll('products');
  for (const p of products) {
    if (p.archived) continue;
    for (const v of p.variants || []) {
      if (v.archived) continue;
      if (v.qrPayload === code || v.skuBarcode === code || v.barcodeCode128 === code) {
        return {
          found: true,
          productId: p.id,
          variantId: v.id,
          name: p.name,
          variantName: v.name,
          sku: v.skuBarcode,
          qrPayload: v.qrPayload,
          price: v.price,
          cost: v.cost,
          quantity: v.quantity,
          unit: v.unit,
          basis: v.basis || 1
        };
      }
    }
  }
  return { found: false, error: 'Item not found in local offline inventory' };
}

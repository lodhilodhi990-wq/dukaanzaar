import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BUSINESS_CATEGORIES,
  BUSINESS_TYPES,
  SPECIALIZED_MODULES
} from '../web-admin/src/data/businessTaxonomy.js';
import { buildUniversalCatalogue, getCatalogueStats } from '../web-admin/src/data/catalogueBuilder.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const stats = getCatalogueStats();
const items = buildUniversalCatalogue();

// 1. Write full JSON to catalogues/universal_catalogue.json
const cataloguesOut = path.join(rootDir, 'catalogues', 'universal_catalogue.json');
fs.writeFileSync(
  cataloguesOut,
  JSON.stringify({
    version: '1.0.0',
    generatedAt: new Date().toISOString(),
    stats,
    items
  })
);

// 2. Write Android assets (compact schema for fast SQLite ingest & slim APK)
const assetsDir = path.join(rootDir, 'app', 'src', 'main', 'assets');
fs.mkdirSync(assetsDir, { recursive: true });

fs.writeFileSync(
  path.join(assetsDir, 'business_taxonomy.json'),
  JSON.stringify({
    version: '1.0.0',
    categories: BUSINESS_CATEGORIES.map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      urduName: c.urduName,
      icon: c.icon,
      sortOrder: c.sortOrder
    })),
    modules: SPECIALIZED_MODULES,
    businessTypes: BUSINESS_TYPES.map((t) => ({
      id: t.id,
      code: t.code,
      categoryId: t.categoryId,
      name: t.name,
      defaultUnits: t.defaultUnits,
      enabledModules: t.enabledModules,
      fieldSchema: t.fieldSchema
    }))
  })
);

// Compact tuples keep 13k rows small (~2.4MB) and parse rapidly with org.json on Android
const typesCountByCat = {};
for (const t of BUSINESS_TYPES) {
  typesCountByCat[t.categoryCode] = (typesCountByCat[t.categoryCode] || 0) + 1;
}

const compactCatalogue = items.map((it) => {
  const row = {
    s: it.globalSku,
    n: it.name,
    b: it.brand,
    m: it.model,
    v: it.variantName,
    c: it.categoryCode,
    sc: it.subcategoryName,
    u: it.defaultUnit,
    p: it.suggestedPrice,
    cp: it.suggestedCost,
    mod: it.moduleCodes,
    a: it.aliases
  };
  // Only store explicit bt array when narrowed below full category
  if (it.businessTypeIds.length < (typesCountByCat[it.categoryCode] || 999)) {
    row.bt = it.businessTypeIds;
  }
  return row;
});

const androidCatPath = path.join(assetsDir, 'universal_catalogue.json');
fs.writeFileSync(androidCatPath, JSON.stringify({ version: '1.0.0', count: compactCatalogue.length, items: compactCatalogue }));

const fullBytes = fs.statSync(cataloguesOut).size;
const androidBytes = fs.statSync(androidCatPath).size;
console.log(JSON.stringify({
  ok: true,
  stats,
  cataloguesOutMb: +(fullBytes / (1024 * 1024)).toFixed(2),
  androidAssetMb: +(androidBytes / (1024 * 1024)).toFixed(2)
}, null, 2));

// Idempotent Supabase seed for BusinessCategories (25), BusinessTypes (175),
// BusinessModules (15), CatalogueVersion (v1), and GlobalProduct (13,321 templates).
// Safe: never deletes or alters existing Tenant, Product, Sale, Customer, or SaasPlan data.

import { createRequire } from 'node:module';
import { BUSINESS_CATEGORIES, BUSINESS_TYPES, SPECIALIZED_MODULES } from '../src/data/businessTaxonomy.js';
import { buildUniversalCatalogue } from '../src/data/catalogueBuilder.js';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('1/5 Syncing 15 BusinessModules...');
  await prisma.businessModule.createMany({
    data: SPECIALIZED_MODULES.map((mod) => ({
      id: mod.code,
      code: mod.code,
      name: mod.name,
      description: mod.description,
      icon: mod.icon,
      fields: mod.fields || [],
      active: true
    })),
    skipDuplicates: true
  });

  console.log(`2/5 Syncing ${BUSINESS_CATEGORIES.length} BusinessCategories...`);
  await prisma.businessCategory.createMany({
    data: BUSINESS_CATEGORIES.map((cat) => ({
      id: cat.id,
      code: cat.code,
      name: cat.name,
      urduName: cat.urduName,
      description: cat.description,
      icon: cat.icon,
      sortOrder: cat.sortOrder,
      active: true
    })),
    skipDuplicates: true
  });

  console.log(`3/5 Syncing ${BUSINESS_TYPES.length} BusinessTypes...`);
  await prisma.businessType.createMany({
    data: BUSINESS_TYPES.map((bt) => ({
      id: bt.id,
      code: bt.code,
      categoryId: bt.categoryId,
      name: bt.name,
      description: bt.description,
      icon: bt.icon,
      defaultUnits: bt.defaultUnits,
      enabledModules: bt.enabledModules,
      fieldSchema: bt.fieldSchema,
      dashboardConfig: bt.dashboardConfig,
      aiContextPrompt: bt.aiContextPrompt,
      receiptConfig: bt.receiptConfig,
      active: true
    })),
    skipDuplicates: true
  });

  console.log('4/5 Building & batch-seeding GlobalProduct templates...');
  const items = buildUniversalCatalogue();
  const existingRows = await prisma.globalProduct.findMany({ select: { globalSku: true } });
  const existingSet = new Set(existingRows.map((r) => r.globalSku));
  const missing = items.filter((it) => !existingSet.has(it.globalSku));

  const now = new Date();
  const BATCH_SIZE = 1000;
  for (let i = 0; i < missing.length; i += BATCH_SIZE) {
    const chunk = missing.slice(i, i + BATCH_SIZE).map((it) => ({
      id: it.globalSku,
      globalSku: it.globalSku,
      name: it.name,
      romanUrduAliases: it.aliases,
      altNames: it.tags,
      categoryCode: it.categoryCode,
      businessTypeIds: it.businessTypeIds,
      productCategory: it.categoryName,
      subcategory: it.subcategoryName,
      brand: it.brand,
      model: it.model,
      defaultUnit: it.defaultUnit,
      variants: it.variantName ? [{ name: it.variantName, price: it.suggestedPrice, cost: it.suggestedCost }] : [],
      attributes: {
        ...it.attributes,
        moduleCodes: it.moduleCodes,
        suggestedPrice: it.suggestedPrice,
        suggestedCost: it.suggestedCost
      },
      searchKeywords: [it.name, it.brand, it.model, it.variantName, ...it.aliases].filter(Boolean).join(' ').toLowerCase(),
      dataSource: 'CURATED_PK_RETAIL',
      verificationStatus: 'VERIFIED',
      catalogueVersion: 1,
      updatedAt: now
    }));
    await prisma.globalProduct.createMany({ data: chunk, skipDuplicates: true });
    console.log(`   Inserted batch ${i + chunk.length}/${missing.length}`);
  }

  console.log('5/5 Recording published CatalogueVersion v1...');
  await prisma.catalogueVersion.upsert({
    where: { version: 1 },
    update: {
      totalCategories: BUSINESS_CATEGORIES.length,
      totalTypes: BUSINESS_TYPES.length,
      totalProducts: items.length,
      notes: `Universal Product Knowledge Engine v1 (${items.length} curated templates)`,
      publishedBy: 'system-seed'
    },
    create: {
      version: 1,
      totalCategories: BUSINESS_CATEGORIES.length,
      totalTypes: BUSINESS_TYPES.length,
      totalProducts: items.length,
      notes: `Universal Product Knowledge Engine v1 (${items.length} curated templates)`,
      publishedBy: 'system-seed'
    }
  });

  const dbTotals = {
    categories: await prisma.businessCategory.count(),
    types: await prisma.businessType.count(),
    modules: await prisma.businessModule.count(),
    globalProducts: await prisma.globalProduct.count(),
    existingTenantsPreserved: await prisma.tenant.count()
  };
  console.log('SEED_COMPLETE:', JSON.stringify(dbTotals));
}

main()
  .catch((err) => {
    console.error('SEED_FAILED:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

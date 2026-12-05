// Safe, idempotent v2 Supabase migration/seed for Universal Product Knowledge Engine
// Replaces old v1 Cartesian GlobalProduct entries with clean Product-Family Validated v2 templates (no fabricated prices).
// STRICT GUARANTEE: NEVER touches or alters any Tenant, User, Product, Variant, Sale, Customer, or ProductIdentifier!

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

  console.log('4/5 Safely migrating GlobalProduct table to v2 (Product-Family Validated, zero fabricated prices)...');
  const items = buildUniversalCatalogue();
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    // Delete ONLY seeded core v1 templates (preserve any custom SUPER_ADMIN_ADDED rows!)
    await tx.globalProduct.deleteMany({
      where: { dataSource: 'CURATED_PK_RETAIL' }
    });

    const BATCH_SIZE = 1000;
    for (let i = 0; i < items.length; i += BATCH_SIZE) {
      const chunk = items.slice(i, i + BATCH_SIZE).map((it) => ({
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
        variants: it.variantName ? [{ name: it.variantName, productFamily: it.productFamily, attributeKeys: it.attributeKeys }] : [],
        attributes: {
          ...it.attributes,
          moduleCodes: it.moduleCodes,
          suggestedPrice: null,
          suggestedCost: null
        },
        searchKeywords: [it.name, it.brand, it.model, it.variantName, it.subcategoryName, ...it.aliases].filter(Boolean).join(' ').toLowerCase(),
        dataSource: 'CURATED_PK_RETAIL',
        verificationStatus: 'VERIFIED',
        catalogueVersion: 2,
        updatedAt: now
      }));
      await tx.globalProduct.createMany({ data: chunk, skipDuplicates: true });
      console.log(`   Inserted validated batch ${i + chunk.length}/${items.length}`);
    }
  }, { maxWait: 10000, timeout: 45000 });

  console.log('5/5 Publishing CatalogueVersion v2...');
  await prisma.catalogueVersion.upsert({
    where: { version: 2 },
    update: {
      totalCategories: BUSINESS_CATEGORIES.length,
      totalTypes: BUSINESS_TYPES.length,
      totalProducts: items.length,
      notes: `Universal Catalogue v2 (${items.length} product-family validated templates, zero Cartesian mismatch, zero fabricated prices)`,
      publishedBy: 'system-remediation'
    },
    create: {
      version: 2,
      totalCategories: BUSINESS_CATEGORIES.length,
      totalTypes: BUSINESS_TYPES.length,
      totalProducts: items.length,
      notes: `Universal Catalogue v2 (${items.length} product-family validated templates, zero Cartesian mismatch, zero fabricated prices)`,
      publishedBy: 'system-remediation'
    }
  });

  const dbTotals = {
    categories: await prisma.businessCategory.count(),
    types: await prisma.businessType.count(),
    modules: await prisma.businessModule.count(),
    globalProducts: await prisma.globalProduct.count(),
    tenantsPreserved: await prisma.tenant.count(),
    merchantProductsPreserved: await prisma.product.count()
  };
  console.log('SEED_V2_COMPLETE:', JSON.stringify(dbTotals));
}

main()
  .catch((err) => {
    console.error('SEED_FAILED:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

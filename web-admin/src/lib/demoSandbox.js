import crypto from 'node:crypto';
import { provisionFirebaseEmailUser } from './firebaseProvision.js';

export const DEMO_TENANT_ID = 'DEMO-SANDBOX-TENANT';
export const DEMO_EMAIL = 'demo@dukaanzaar.pk';
export const DEMO_PASSWORD = process.env.DEMO_ACCOUNT_PASSWORD || 'Demo@12345';
export const DEMO_RESET_TTL_MS = 4 * 60 * 60 * 1000; // Auto-reset every 4 hours

const STARTER_PRODUCTS = [
  { name: 'Tapal Danedar Tea 900g', category: 'Grocery & Tea', price: 1450, cost: 1320, qty: 24, sku: 'DEMO-TAPAL-900' },
  { name: 'Dalda Cooking Oil 1L', category: 'Oil & Ghee', price: 540, cost: 495, qty: 40, sku: 'DEMO-DALDA-1L' },
  { name: 'Nestle Milkpak 1L', category: 'Dairy', price: 290, cost: 265, qty: 36, sku: 'DEMO-MILK-1L' },
  { name: 'Samsung 25W PD Adapter', category: 'Mobile Accessories', price: 2200, cost: 1650, qty: 15, sku: 'DEMO-SAM-25W' },
  { name: 'Anker Type-C Fast Cable', category: 'Mobile Accessories', price: 850, cost: 550, qty: 28, sku: 'DEMO-ANKER-C' },
  { name: 'Panadol Extra Strip (10s)', category: 'Pharmacy', price: 45, cost: 36, qty: 100, sku: 'DEMO-PAN-10' },
  { name: 'Safeguard Pure White 135g', category: 'Personal Care', price: 140, cost: 115, qty: 50, sku: 'DEMO-SAFE-135' },
  { name: 'Colgate Maximum 150ml', category: 'Personal Care', price: 320, cost: 260, qty: 30, sku: 'DEMO-COLG-150' }
];

export async function resetDemoSandbox(prisma) {
  const nowIso = new Date().toISOString();

  await prisma.tenant.upsert({
    where: { id: DEMO_TENANT_ID },
    update: {
      name: 'Al-Noor Super Mart',
      status: 'ACTIVE',
      plan: 'TRIAL',
      ownerName: 'Demo Shopkeeper',
      ownerEmail: DEMO_EMAIL,
      whatsapp: '0300-1234567',
      city: 'Shop #12, Main Boulevard, Model Town, Lahore',
      businessCategoryId: 'CAT-01',
      businessTypeId: 'BT-001',
      enabledModules: ['REPAIR', 'KOT', 'EXPIRY', 'BARCODE'],
      businessConfig: { demoSandbox: true, demoLastResetAt: nowIso },
      onboardingCompleted: true
    },
    create: {
      id: DEMO_TENANT_ID,
      name: 'Al-Noor Super Mart',
      status: 'ACTIVE',
      plan: 'TRIAL',
      mode: 'GENERAL',
      pricePkr: 0,
      maxBranches: 2,
      maxDevices: 5,
      ownerName: 'Demo Shopkeeper',
      ownerEmail: DEMO_EMAIL,
      whatsapp: '0300-1234567',
      city: 'Shop #12, Main Boulevard, Model Town, Lahore',
      businessCategoryId: 'CAT-01',
      businessTypeId: 'BT-001',
      enabledModules: ['REPAIR', 'KOT', 'EXPIRY', 'BARCODE'],
      businessConfig: { demoSandbox: true, demoLastResetAt: nowIso },
      onboardingCompleted: true
    }
  });

  let mainBranch = await prisma.branch.findFirst({ where: { tenantId: DEMO_TENANT_ID } });
  if (!mainBranch) {
    mainBranch = await prisma.branch.create({
      data: {
        tenantId: DEMO_TENANT_ID,
        name: 'Main Counter',
        address: 'Shop #12, Main Boulevard, Model Town, Lahore',
        phone: '0300-1234567',
        active: true
      }
    });
  }

  await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: { tenantId: DEMO_TENANT_ID, role: 'OWNER', active: true, name: 'Demo Shopkeeper' },
    create: {
      id: `demo_owner_${crypto.randomUUID().slice(0, 8)}`,
      tenantId: DEMO_TENANT_ID,
      email: DEMO_EMAIL,
      name: 'Demo Shopkeeper',
      role: 'OWNER',
      active: true
    }
  });

  // Clear all user-created demo data for DEMO_TENANT_ID only
  await Promise.all([
    prisma.shopOperation.deleteMany({ where: { tenantId: DEMO_TENANT_ID } }),
    prisma.udhaarLedger.deleteMany({ where: { tenantId: DEMO_TENANT_ID } }),
    prisma.saleReturn.deleteMany({ where: { tenantId: DEMO_TENANT_ID } }),
    prisma.expense.deleteMany({ where: { tenantId: DEMO_TENANT_ID } }),
    prisma.stockMovement.deleteMany({ where: { tenantId: DEMO_TENANT_ID } }),
    prisma.inventoryBatch.deleteMany({ where: { tenantId: DEMO_TENANT_ID } }),
    prisma.serialItem.deleteMany({ where: { tenantId: DEMO_TENANT_ID } }),
    prisma.outboxEvent.deleteMany({ where: { tenantId: DEMO_TENANT_ID } }),
    prisma.productIdentifier.deleteMany({ where: { tenantId: DEMO_TENANT_ID } })
  ]);
  await prisma.customer.deleteMany({ where: { tenantId: DEMO_TENANT_ID } });
  await prisma.sale.deleteMany({ where: { tenantId: DEMO_TENANT_ID } });
  await prisma.variant.deleteMany({ where: { product: { tenantId: DEMO_TENANT_ID } } });
  await prisma.product.deleteMany({ where: { tenantId: DEMO_TENANT_ID } });

  // Re-seed clean starter products, customers, and operations
  await Promise.all([
    ...STARTER_PRODUCTS.map((p) =>
      prisma.product.create({
        data: {
          tenantId: DEMO_TENANT_ID,
          name: p.name,
          category: p.category,
          lowStockLimit: 5,
          variants: {
            create: {
              name: 'Standard',
              skuBarcode: p.sku,
              price: p.price,
              cost: p.cost,
              basis: 1,
              quantity: p.qty
            }
          }
        }
      })
    ),
    prisma.customer.createMany({
      data: [
        { tenantId: DEMO_TENANT_ID, name: 'Ali Khan (Demo)', phone: '03001112233', balance: 500, loyaltyPoints: 120 },
        { tenantId: DEMO_TENANT_ID, name: 'Sana Tariq (Demo)', phone: '03214445566', balance: 0, loyaltyPoints: 80 }
      ]
    }),
    prisma.shopOperation.createMany({
      data: [
        {
          tenantId: DEMO_TENANT_ID,
          type: 'REPAIR_JOB',
          title: 'iPhone 13 Screen Replacement',
          customerName: 'Bilal Ahmed',
          customerPhone: '03009998877',
          status: 'IN_PROGRESS',
          amountPkr: 18500,
          advancePkr: 5000,
          detailsJson: { code: 'JOB-DEMO1', fault: 'Cracked Display' }
        },
        {
          tenantId: DEMO_TENANT_ID,
          type: 'RESTAURANT_KOT',
          title: 'Table 2 - Zinger Deal x2',
          customerName: 'Dine-In Guest',
          status: 'PENDING',
          amountPkr: 1400,
          detailsJson: { code: 'TBL-02', items: 'Zinger Deal x2, Mint Margarita x2' }
        }
      ]
    })
  ]);

  const fbResult = await provisionFirebaseEmailUser(DEMO_EMAIL, DEMO_PASSWORD).catch((e) => ({ ok: false, reason: e.message }));
  return { ok: true, tenantId: DEMO_TENANT_ID, email: DEMO_EMAIL, resetAt: nowIso, firebase: fbResult };
}

export async function ensureDemoSandboxFresh(prisma, tenantId) {
  if (tenantId !== DEMO_TENANT_ID) return false;
  const tenant = await prisma.tenant.findUnique({
    where: { id: DEMO_TENANT_ID },
    select: { businessConfig: true }
  });
  const lastReset = tenant?.businessConfig?.demoLastResetAt
    ? new Date(tenant.businessConfig.demoLastResetAt).getTime()
    : 0;
  if (!tenant || !lastReset || Date.now() - lastReset >= DEMO_RESET_TTL_MS) {
    await resetDemoSandbox(prisma);
    return true;
  }
  return false;
}

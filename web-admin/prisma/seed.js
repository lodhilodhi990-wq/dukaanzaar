/**
 * Development / Staging Demo Seed Script ONLY.
 * Refuses to execute when NODE_ENV === 'production' unless --force-demo is explicitly supplied.
 */
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === 'production' && !process.argv.includes('--force-demo')) {
    throw new Error('Refusing to seed demo data in production! Use `node prisma/init-prod.js` for production initialization.');
  }

  const tenant1 = await prisma.tenant.upsert({
    where: { id: 'T-001' },
    update: {},
    create: {
      id: 'T-001',
      name: 'Shop Alpha Electronics',
      plan: 'MONTHLY_RENT',
      status: 'ACTIVE',
      mode: 'TECH',
      pricePkr: 2500,
      maxBranches: 2,
      maxDevices: 4,
      ownerName: 'Umar Hayat',
      ownerEmail: 'owner1@alpha.com',
      whatsapp: '+923001234567',
      city: 'Karachi',
      dueDate: '2026-12-15',
      branches: {
        create: [{ id: 'B-ALPHA-MAIN', name: 'Main Branch', address: 'Saddar, Karachi' }]
      }
    },
    include: { branches: true }
  });

  const tenant2 = await prisma.tenant.upsert({
    where: { id: 'T-002' },
    update: {},
    create: {
      id: 'T-002',
      name: 'Beta Grocery Mart',
      plan: 'TRIAL',
      status: 'TRIAL',
      mode: 'GENERAL',
      pricePkr: 2500,
      maxBranches: 1,
      maxDevices: 2,
      ownerName: 'Ahmed Raza',
      ownerEmail: 'owner2@beta.com',
      whatsapp: '+923217654321',
      city: 'Lahore',
      dueDate: '2026-12-10',
      branches: {
        create: [{ id: 'B-BETA-MAIN', name: 'Downtown Branch', address: 'Gulberg, Lahore' }]
      }
    },
    include: { branches: true }
  });

  await prisma.user.upsert({
    where: { email: 'owner1@alpha.com' },
    update: {},
    create: {
      id: 'owner1-uid',
      email: 'owner1@alpha.com',
      name: 'Umar Hayat',
      role: 'OWNER',
      tenantId: tenant1.id,
      branches: {
        create: [{ branchId: tenant1.branches[0].id }]
      }
    }
  });

  await prisma.user.upsert({
    where: { email: 'owner2@beta.com' },
    update: {},
    create: {
      id: 'owner2-uid',
      email: 'owner2@beta.com',
      name: 'Ahmed Raza',
      role: 'OWNER',
      tenantId: tenant2.id,
      branches: {
        create: [{ branchId: tenant2.branches[0].id }]
      }
    }
  });

  const supplier1 = await prisma.supplier.upsert({
    where: { email: 'supplier.lodhi@techx.pk' },
    update: {},
    create: {
      name: 'Alpha Wholesale Tech',
      email: 'supplier.lodhi@techx.pk',
      phone: '+923008877665'
    }
  });

  await prisma.tenantSupplier.upsert({
    where: { tenantId_supplierId: { tenantId: tenant1.id, supplierId: supplier1.id } },
    update: {},
    create: { tenantId: tenant1.id, supplierId: supplier1.id, status: 'ACTIVE' }
  });

  console.log('Demo staging seeding finished.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

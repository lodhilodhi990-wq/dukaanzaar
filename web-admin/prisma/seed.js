const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const tenant1 = await prisma.tenant.create({
    data: {
      name: 'Shop Alpha',
      plan: 'PREMIUM',
      branches: {
        create: [
          { name: 'Main Branch' }
        ]
      }
    },
    include: { branches: true }
  });

  const tenant2 = await prisma.tenant.create({
    data: {
      name: 'Beta Grocery',
      plan: 'TRIAL',
      branches: {
        create: [
          { name: 'Downtown Branch' }
        ]
      }
    },
    include: { branches: true }
  });

  await prisma.user.create({
    data: {
      id: 'owner1-uid',
      email: 'owner1@alpha.com',
      role: 'OWNER',
      tenantId: tenant1.id,
      branches: {
        create: [
          { branchId: tenant1.branches[0].id }
        ]
      }
    }
  });

  await prisma.user.create({
    data: {
      id: 'owner2-uid',
      email: 'owner2@beta.com',
      role: 'OWNER',
      tenantId: tenant2.id,
      branches: {
        create: [
          { branchId: tenant2.branches[0].id }
        ]
      }
    }
  });

  console.log('Seeding finished.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

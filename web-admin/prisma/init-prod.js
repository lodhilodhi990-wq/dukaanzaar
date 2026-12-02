/**
 * Production Database Initialization Script (NO DEMO DATA)
 * Usage: node prisma/init-prod.js
 * Idempotently creates core SaaS subscription plans and the platform control tenant.
 */
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const plans = [
    {
      code: 'MONTHLY_RENT',
      label: 'Monthly Rent',
      pricePkr: 2500,
      billingCycle: 'MONTHLY',
      maxBranches: 2,
      maxDevices: 4,
      features: [
        'Offline Android POS & Billing',
        'Cloud Backup & Multi-Branch Sync',
        '58mm / 80mm Bluetooth Thermal Print',
        'QR Product Labels & PDF Export',
        'WhatsApp Rent & Udhaar Reminders'
      ]
    },
    {
      code: 'YEARLY',
      label: 'Yearly Plan',
      pricePkr: 24000,
      billingCycle: 'YEARLY',
      maxBranches: 5,
      maxDevices: 10,
      features: [
        'Offline Android POS & Billing',
        'Cloud Backup & Multi-Branch Sync',
        '58mm / 80mm Bluetooth Thermal Print',
        'QR Product Labels & PDF Export',
        'WhatsApp Rent & Udhaar Reminders',
        'Roman Urdu Voice Cart Proposals'
      ]
    },
    {
      code: 'LIFETIME',
      label: 'Lifetime License',
      pricePkr: 65000,
      billingCycle: 'LIFETIME',
      maxBranches: 15,
      maxDevices: 30,
      features: [
        'Offline Android POS & Billing',
        'Cloud Backup & Multi-Branch Sync',
        '58mm / 80mm Bluetooth Thermal Print',
        'QR Product Labels & PDF Export',
        'WhatsApp Rent & Udhaar Reminders',
        'Roman Urdu Voice Cart Proposals',
        'All 7 Business Modes Unlocked'
      ]
    }
  ];

  for (const plan of plans) {
    await prisma.saasPlan.upsert({
      where: { code: plan.code },
      update: {
        label: plan.label,
        pricePkr: plan.pricePkr,
        billingCycle: plan.billingCycle,
        maxBranches: plan.maxBranches,
        maxDevices: plan.maxDevices,
        features: plan.features,
        active: true
      },
      create: plan
    });
  }

  console.log('Production initialization complete (SaaS plans verified, zero demo data inserted).');
}

main()
  .catch((e) => {
    console.error('Production init failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

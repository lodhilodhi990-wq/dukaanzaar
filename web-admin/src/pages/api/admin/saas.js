import crypto from 'crypto';
import { prisma, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import { applyAdminCors } from '../../../lib/cors.js';
import { resolveMultiBusinessConfig, REGISTRY_VERSION } from '../../../lib/businessRegistry.js';
import { provisionFirebaseEmailUser, sendFirebasePasswordReset } from '../../../lib/firebaseProvision.js';

const BUSINESS_MODES = ['TECH', 'GENERAL', 'MEDICAL', 'GARMENTS', 'BAKERY', 'RESTAURANT', 'CUSTOM'];

export default async function handler(req, res) {
  if (applyAdminCors(req, res)) return;

  const authCtx = await requireApiAuth(req, res, { allowedRoles: ['SUPER_ADMIN'] });
  if (!authCtx) return;

  try {
    if (req.method === 'GET') {
      const [snapshot] = await prisma.$queryRaw`
        SELECT
          COALESCE((
            SELECT json_agg(row_to_json(t_row)) FROM (
              SELECT t.*, json_build_object(
                'branches', (SELECT COUNT(*)::int FROM "Branch" b WHERE b."tenantId" = t.id),
                'users', (SELECT COUNT(*)::int FROM "User" u WHERE u."tenantId" = t.id),
                'sales', (SELECT COUNT(*)::int FROM "Sale" s WHERE s."tenantId" = t.id)
              ) AS "_count"
              FROM "Tenant" t
              WHERE t.id <> 'SUPPLIER-POOL'
              ORDER BY t."createdAt" DESC
            ) t_row
          ), '[]'::json) AS tenants,
          COALESCE((
            SELECT json_agg(row_to_json(p_row)) FROM (
              SELECT * FROM "SaasPlan" ORDER BY "pricePkr" ASC
            ) p_row
          ), '[]'::json) AS plans,
          COALESCE((
            SELECT json_agg(row_to_json(r_row)) FROM (
              SELECT rp.*, CASE WHEN t.id IS NOT NULL THEN json_build_object('id', t.id, 'name', t.name) ELSE NULL END AS tenant
              FROM "RentPayment" rp
              LEFT JOIN "Tenant" t ON t.id = rp."tenantId"
              ORDER BY rp."paidAt" DESC
              LIMIT 100
            ) r_row
          ), '[]'::json) AS "rentPayments",
          COALESCE((
            SELECT json_agg(row_to_json(a_row)) FROM (
              SELECT * FROM "AuditLog" ORDER BY "createdAt" DESC LIMIT 100
            ) a_row
          ), '[]'::json) AS "auditLogs",
          COALESCE((
            SELECT json_agg(row_to_json(tk_row)) FROM (
              SELECT st.*, CASE WHEN t.id IS NOT NULL THEN json_build_object('id', t.id, 'name', t.name) ELSE NULL END AS tenant
              FROM "SupportTicket" st
              LEFT JOIN "Tenant" t ON t.id = st."tenantId"
              ORDER BY st."createdAt" DESC
              LIMIT 50
            ) tk_row
          ), '[]'::json) AS "supportTickets",
          COALESCE((
            SELECT json_agg(row_to_json(ws_row)) FROM (
              SELECT * FROM "WhatsAppSession" ORDER BY "updatedAt" DESC
            ) ws_row
          ), '[]'::json) AS "whatsappSessions",
          (SELECT COUNT(*)::int FROM "BusinessCategory" WHERE active = true) AS "totalCategories",
          (SELECT COUNT(*)::int FROM "BusinessType" WHERE active = true) AS "totalBusinessTypes",
          (SELECT COUNT(*)::int FROM "GlobalProduct" WHERE "verificationStatus" = 'VERIFIED') AS "totalVerifiedProducts",
          COALESCE((SELECT MAX(version)::int FROM "CatalogueVersion"), 2) AS "catalogueVersion",
          (SELECT COUNT(*)::int FROM "AiProposal") AS "aiProposalsCount",
          COALESCE((
            SELECT json_agg(row_to_json(gp_row)) FROM (
              SELECT * FROM "GlobalProduct" WHERE "verificationStatus" = 'PENDING_REVIEW' ORDER BY "createdAt" DESC LIMIT 50
            ) gp_row
          ), '[]'::json) AS "pendingGlobalProducts",
          COALESCE((
            SELECT json_agg(row_to_json(d_row)) FROM (
              SELECT d.*, CASE WHEN t.id IS NOT NULL THEN json_build_object('name', t.name) ELSE NULL END AS tenant
              FROM "Device" d LEFT JOIN "Tenant" t ON t.id = d."tenantId"
              ORDER BY d."lastSeenAt" DESC LIMIT 100
            ) d_row
          ), '[]'::json) AS devices,
          COALESCE((
            SELECT json_agg(row_to_json(cr_row)) FROM (
              SELECT cr.*, CASE WHEN t.id IS NOT NULL THEN json_build_object('name', t.name) ELSE NULL END AS tenant
              FROM "category_change_requests" cr LEFT JOIN "Tenant" t ON t.id = cr."tenantId"
              ORDER BY cr."createdAt" DESC LIMIT 50
            ) cr_row
          ), '[]'::json) AS "categoryChangeRequests"
      `;

      const tenants = Array.isArray(snapshot?.tenants) ? snapshot.tenants : [];
      const plans = Array.isArray(snapshot?.plans) ? snapshot.plans : [];
      const rentPayments = Array.isArray(snapshot?.rentPayments) ? snapshot.rentPayments : [];
      const auditLogs = Array.isArray(snapshot?.auditLogs) ? snapshot.auditLogs : [];
      const supportTickets = Array.isArray(snapshot?.supportTickets) ? snapshot.supportTickets : [];
      const whatsappSessions = Array.isArray(snapshot?.whatsappSessions) ? snapshot.whatsappSessions : [];
      const pendingGlobalProducts = Array.isArray(snapshot?.pendingGlobalProducts) ? snapshot.pendingGlobalProducts : [];
      const devices = Array.isArray(snapshot?.devices) ? snapshot.devices : [];
      const categoryChangeRequests = Array.isArray(snapshot?.categoryChangeRequests) ? snapshot.categoryChangeRequests : [];

      const now = new Date();
      const revenueCollectedPkr = rentPayments
        .filter((r) => r.status === 'PAID')
        .reduce((s, r) => s + r.amountPkr, 0);
      const activeMonthlyRecurringPkr = tenants
        .filter((t) => t.plan === 'MONTHLY_RENT' && t.status === 'ACTIVE')
        .reduce((s, t) => s + t.pricePkr, 0);
      const expiringTrials = tenants.filter(
        (t) => t.status === 'TRIAL' && t.trialEndsAt && new Date(t.trialEndsAt) <= now
      ).length;

      return res.status(200).json({
        registryVersion: REGISTRY_VERSION,
        businessModes: BUSINESS_MODES,
        universalStats: {
          totalCategories: Number(snapshot?.totalCategories || 25),
          totalBusinessTypes: Number(snapshot?.totalBusinessTypes || 175),
          totalVerifiedProducts: Number(snapshot?.totalVerifiedProducts || 2375),
          pendingReviewCount: pendingGlobalProducts.length,
          catalogueVersion: Number(snapshot?.catalogueVersion || 2),
          activeDevices: devices.length,
          aiProposalsCount: Number(snapshot?.aiProposalsCount || 0),
          pendingCategoryRequests: categoryChangeRequests.filter((r) => r.status === 'PENDING').length
        },
        pendingGlobalProducts,
        categoryChangeRequests,
        devices,
        revenue: {
          revenueCollectedPkr,
          activeMonthlyRecurringPkr,
          activeShops: tenants.filter((t) => t.status === 'ACTIVE').length,
          suspendedShops: tenants.filter((t) => t.status === 'SUSPENDED').length,
          trialShops: tenants.filter((t) => t.status === 'TRIAL').length,
          expiringTrials
        },
        tenants,
        plans,
        rentPayments,
        auditLogs,
        supportTickets,
        whatsappSessions
      });
    }

    if (req.method === 'POST' || req.method === 'PATCH') {
      const { action, data = {} } = req.body || {};
      const actor = authCtx.claims.email || 'superadmin@dukaanzaar.pk';

      if (action === 'ONBOARD_SHOP') {
        const name = String(data.name || '').trim();
        const ownerEmail = String(data.ownerEmail || '').trim().toLowerCase();
        if (!name || !ownerEmail) {
          return res.status(400).json({ error: 'Shop name and ownerEmail are required.' });
        }

        const idempotencyKey = data.idempotencyKey ? String(data.idempotencyKey).trim() : null;
        if (idempotencyKey) {
          const existing = await prisma.tenant.findUnique({
            where: { idempotencyKey },
            include: { branches: true }
          });
          if (existing) {
            return res.status(200).json({ ok: true, idempotentHit: true, tenant: existing });
          }
        }

        const planCode = String(data.plan || 'MONTHLY_RENT');
        const plan = await prisma.saasPlan.findUnique({ where: { code: planCode } });
        const isTrial = planCode === 'TRIAL' || data.status === 'TRIAL';
        const trialDays = Number(data.trialDays || 14);
        const now = new Date();

        const modeDefaults = {
          TECH: { cat: 'CAT-02', bt: 'BT_CAT02_MOBILE_ACCESSORIES_SHOP', mods: ['TECHNOLOGY'] },
          GENERAL: { cat: 'CAT-01', bt: 'BT_CAT01_GENERAL_STORE', mods: ['GROCERY'] },
          MEDICAL: { cat: 'CAT-03', bt: 'BT_CAT03_MEDICAL_STORE', mods: ['PHARMACY'] },
          GARMENTS: { cat: 'CAT-06', bt: 'BT_CAT06_GARMENTS_SHOP', mods: ['CLOTHING'] },
          BAKERY: { cat: 'CAT-04', bt: 'BT_CAT04_BAKERY', mods: ['BAKERY', 'FRUIT_VEG'] },
          RESTAURANT: { cat: 'CAT-05', bt: 'BT_CAT05_RESTAURANT', mods: ['RESTAURANT'] },
          CUSTOM: { cat: 'CAT-25', bt: 'BT_CAT25_CUSTOM_SHOP', mods: ['CUSTOM_BUSINESS'] }
        };
        const legacyFallback = modeDefaults[BUSINESS_MODES.includes(data.mode) ? data.mode : 'GENERAL'] || modeDefaults.GENERAL;
        const resolvedCfg = resolveMultiBusinessConfig({
          primaryCategoryId: data.businessCategoryId || legacyFallback.cat,
          primaryBusinessTypeId: data.businessTypeId || legacyFallback.bt,
          additionalCategoryIds: Array.isArray(data.additionalCategoryIds) ? data.additionalCategoryIds : [],
          additionalBusinessTypeIds: Array.isArray(data.additionalBusinessTypeIds) ? data.additionalBusinessTypeIds : [],
          explicitModules: Array.isArray(data.enabledModules) && data.enabledModules.length > 0 ? data.enabledModules : null
        });
        const mode = BUSINESS_MODES.includes(data.mode) ? data.mode : resolvedCfg.legacyMode;

        const created = await prisma.$transaction(async (tx) => {
          const tenant = await tx.tenant.create({
            data: {
              name,
              plan: planCode,
              status: isTrial ? 'TRIAL' : 'ACTIVE',
              mode,
              businessCategoryId: resolvedCfg.primaryCategoryId,
              businessTypeId: resolvedCfg.primaryBusinessTypeId,
              additionalCategoryIds: resolvedCfg.additionalCategoryIds,
              additionalBusinessTypeIds: resolvedCfg.additionalBusinessTypeIds,
              enabledModules: resolvedCfg.enabledModules,
              businessConfig: data.businessConfig || {
                commerceType: data.commerceType || 'RETAIL',
                description: data.businessDescription || '',
                address: data.address || '',
                cashierEnabled: data.cashierEnabled !== false,
                deviceAuthPolicy: data.deviceAuthPolicy || 'ADMIN_APPROVED'
              },
              idempotencyKey,
              registryVersion: REGISTRY_VERSION,
              onboardingCompleted: true,
              pricePkr: Number(data.pricePkr ?? plan?.pricePkr ?? 2500),
              discountPkr: Number(data.discountPkr ?? 0),
              maxBranches: Number(data.maxBranches ?? plan?.maxBranches ?? 2),
              maxDevices: Number(data.maxDevices ?? plan?.maxDevices ?? 4),
              maxStaff: Number(data.maxStaff ?? 5),
              ownerName: data.ownerName || null,
              ownerEmail,
              whatsapp: data.whatsapp || null,
              city: data.city || null,
              dueDate: data.dueDate || null,
              trialEndsAt: isTrial ? new Date(now.getTime() + trialDays * 86400000) : null,
              subscriptionExpiresAt: data.subscriptionExpiresAt
                ? new Date(data.subscriptionExpiresAt)
                : planCode === 'LIFETIME'
                  ? null
                  : new Date(now.getTime() + (planCode === 'YEARLY' ? 365 : 30) * 86400000),
              branches: {
                create: [{ name: String(data.branchName || 'Main Branch'), address: data.address || data.city || null }]
              }
            },
            include: { branches: true }
          });

          await tx.user.upsert({
            where: { email: ownerEmail },
            update: { tenantId: tenant.id, role: 'OWNER', active: true, name: data.ownerName || null },
            create: {
              id: `owner_${crypto.randomUUID()}`,
              tenantId: tenant.id,
              email: ownerEmail,
              name: data.ownerName || null,
              phone: data.whatsapp || null,
              role: 'OWNER',
              branches: { create: [{ branchId: tenant.branches[0].id }] }
            }
          });

          await tx.auditLog.create({
            data: {
              tenantId: tenant.id,
              actorEmail: actor,
              action: 'SHOP_ONBOARDED',
              target: `${tenant.name} (${resolvedCfg.primaryCategoryId}/${resolvedCfg.primaryBusinessTypeId}, modules=${resolvedCfg.enabledModules.join(',')})`
            }
          });
          return tenant;
        }, { maxWait: 10000, timeout: 15000 });

        let firebaseProvisioning = null;
        if (data.ownerPassword && String(data.ownerPassword).length >= 6) {
          firebaseProvisioning = await provisionFirebaseEmailUser(ownerEmail, String(data.ownerPassword));
        }

        return res.status(200).json({ ok: true, tenant: created, firebaseProvisioning });
      }

      if (action === 'UPDATE_SHOP_STATUS') {
        const tenantId = String(data.tenantId || '');
        const status = String(data.status || '');
        if (!['ACTIVE', 'TRIAL', 'GRACE', 'SUSPENDED'].includes(status)) {
          return res.status(400).json({ error: 'Invalid shop status' });
        }
        const updated = await prisma.$transaction(async (tx) => {
          const t = await tx.tenant.update({
            where: { id: tenantId },
            data: {
              status,
              ...(data.plan ? { plan: String(data.plan) } : {}),
              ...(data.mode && BUSINESS_MODES.includes(data.mode) ? { mode: data.mode } : {}),
              ...(data.maxBranches ? { maxBranches: Number(data.maxBranches) } : {}),
              ...(data.maxDevices ? { maxDevices: Number(data.maxDevices) } : {}),
              ...(data.subscriptionExpiresAt ? { subscriptionExpiresAt: new Date(data.subscriptionExpiresAt) } : {})
            }
          });
          await tx.auditLog.create({
            data: {
              tenantId: t.id,
              actorEmail: actor,
              action: `SHOP_STATUS_${status}`,
              target: `${t.name} -> ${status}`
            }
          });
          return t;
        }, { maxWait: 10000, timeout: 15000 });
        return res.status(200).json({ ok: true, tenant: updated });
      }

      if (action === 'UPDATE_SHOP') {
        const tenantId = String(data.tenantId || '').trim();
        if (!tenantId || tenantId === 'SUPPLIER-POOL') {
          return res.status(400).json({ error: 'Valid shop tenantId is required.' });
        }
        const existing = await prisma.tenant.findUnique({ where: { id: tenantId } });
        if (!existing) return res.status(404).json({ error: 'Shop not found.' });

        const resolvedCfg = resolveMultiBusinessConfig({
          primaryCategoryId: data.businessCategoryId || existing.businessCategoryId || 'CAT-01',
          primaryBusinessTypeId: data.businessTypeId || existing.businessTypeId || 'BT_CAT01_GENERAL_STORE',
          additionalCategoryIds: Array.isArray(data.additionalCategoryIds) ? data.additionalCategoryIds : (Array.isArray(existing.additionalCategoryIds) ? existing.additionalCategoryIds : []),
          additionalBusinessTypeIds: Array.isArray(data.additionalBusinessTypeIds) ? data.additionalBusinessTypeIds : (Array.isArray(existing.additionalBusinessTypeIds) ? existing.additionalBusinessTypeIds : []),
          explicitModules: Array.isArray(data.enabledModules) && data.enabledModules.length > 0 ? data.enabledModules : null
        });

        const nextEmail = data.ownerEmail ? String(data.ownerEmail).trim().toLowerCase() : existing.ownerEmail;
        const nextName = data.name ? String(data.name).trim() : existing.name;

        const updated = await prisma.$transaction(async (tx) => {
          const t = await tx.tenant.update({
            where: { id: tenantId },
            data: {
              name: nextName,
              city: data.city !== undefined ? (data.city ? String(data.city).trim() : null) : existing.city,
              ownerName: data.ownerName !== undefined ? (data.ownerName ? String(data.ownerName).trim() : null) : existing.ownerName,
              ownerEmail: nextEmail,
              whatsapp: data.whatsapp !== undefined ? (data.whatsapp ? String(data.whatsapp).trim() : null) : existing.whatsapp,
              plan: data.plan ? String(data.plan) : existing.plan,
              status: data.status && ['ACTIVE', 'TRIAL', 'GRACE', 'SUSPENDED'].includes(data.status) ? data.status : existing.status,
              pricePkr: data.pricePkr !== undefined ? Number(data.pricePkr) : existing.pricePkr,
              maxBranches: data.maxBranches !== undefined ? Number(data.maxBranches) : existing.maxBranches,
              maxDevices: data.maxDevices !== undefined ? Number(data.maxDevices) : existing.maxDevices,
              maxStaff: data.maxStaff !== undefined ? Number(data.maxStaff) : existing.maxStaff,
              dueDate: data.dueDate !== undefined ? (data.dueDate || null) : existing.dueDate,
              businessCategoryId: resolvedCfg.primaryCategoryId,
              businessTypeId: resolvedCfg.primaryBusinessTypeId,
              additionalCategoryIds: resolvedCfg.additionalCategoryIds,
              additionalBusinessTypeIds: resolvedCfg.additionalBusinessTypeIds,
              enabledModules: resolvedCfg.enabledModules,
              mode: resolvedCfg.legacyMode
            }
          });

          if (nextEmail) {
            await tx.user.updateMany({
              where: { tenantId, role: 'OWNER' },
              data: { email: nextEmail, name: t.ownerName }
            });
          }

          await tx.auditLog.create({
            data: { tenantId, actorEmail: actor, action: 'SHOP_UPDATED', target: `${t.name} (${t.ownerEmail || '—'})` }
          });
          return t;
        });
        return res.status(200).json({ ok: true, tenant: updated });
      }

      if (action === 'DELETE_SHOP') {
        const tenantId = String(data.tenantId || '').trim();
        if (!tenantId || tenantId === 'SUPPLIER-POOL') {
          return res.status(400).json({ error: 'Valid shop tenantId is required.' });
        }
        const existing = await prisma.tenant.findUnique({ where: { id: tenantId } });
        if (!existing) return res.status(404).json({ error: 'Shop not found.' });

        await prisma.$transaction(async (tx) => {
          // Batch 1: leaf line-items, ledgers, identifiers, batches, outbox, logs
          await Promise.all([
            tx.saleReturn.deleteMany({ where: { tenantId } }),
            tx.saleItem.deleteMany({ where: { sale: { tenantId } } }),
            tx.tender.deleteMany({ where: { sale: { tenantId } } }),
            tx.udhaarLedger.deleteMany({ where: { tenantId } }),
            tx.stockMovement.deleteMany({ where: { tenantId } }),
            tx.productIdentifier.deleteMany({ where: { tenantId } }),
            tx.inventoryBatch.deleteMany({ where: { tenantId } }),
            tx.serialItem.deleteMany({ where: { tenantId } }),
            tx.purchaseOrderItem.deleteMany({ where: { purchaseOrder: { tenantId } } }),
            tx.labelPrintJob.deleteMany({ where: { tenantId } }),
            tx.outboxEvent.deleteMany({ where: { tenantId } }),
            tx.device.deleteMany({ where: { tenantId } }),
            tx.aiProposal.deleteMany({ where: { tenantId } }),
            tx.rentPayment.deleteMany({ where: { tenantId } }),
            tx.supportTicket.deleteMany({ where: { tenantId } }),
            tx.categoryChangeRequest.deleteMany({ where: { tenantId } }),
            tx.whatsAppSession.deleteMany({ where: { tenantId } }),
            tx.whatsAppMessageLog.deleteMany({ where: { tenantId } }),
            tx.notification.deleteMany({ where: { tenantId } }),
            tx.auditLog.deleteMany({ where: { tenantId } })
          ]);
          // Batch 2: mid-level entities (variants, sales, POs, invoices, payments, customers, expenses, userBranches)
          await Promise.all([
            tx.variant.deleteMany({ where: { product: { tenantId } } }),
            tx.sale.deleteMany({ where: { tenantId } }),
            tx.purchaseOrder.deleteMany({ where: { tenantId } }),
            tx.supplierInvoice.deleteMany({ where: { tenantId } }),
            tx.supplierPayment.deleteMany({ where: { tenantId } }),
            tx.tenantSupplier.deleteMany({ where: { tenantId } }),
            tx.customer.deleteMany({ where: { tenantId } }),
            tx.expense.deleteMany({ where: { tenantId } }),
            tx.userBranch.deleteMany({ where: { OR: [{ branch: { tenantId } }, { user: { tenantId } }] } })
          ]);
          // Batch 3: products, users, branches
          await Promise.all([
            tx.product.deleteMany({ where: { tenantId } }),
            tx.user.deleteMany({ where: { tenantId } }),
            tx.branch.deleteMany({ where: { tenantId } })
          ]);
          await tx.tenant.delete({ where: { id: tenantId } });
          await tx.auditLog.create({
            data: { actorEmail: actor, action: 'SHOP_DELETED', target: `${existing.name} (${existing.id})` }
          });
        }, { maxWait: 10000, timeout: 25000 });

        return res.status(200).json({ ok: true, deletedId: tenantId });
      }

      if (action === 'RECORD_RENT_PAYMENT') {
        const tenantId = String(data.tenantId || '');
        const amountPkr = Number(data.amountPkr || 0);
        if (!tenantId || amountPkr <= 0) {
          return res.status(400).json({ error: 'Valid tenantId and positive amountPkr required.' });
        }
        const payment = await prisma.$transaction(async (tx) => {
          const t = await tx.tenant.findUnique({ where: { id: tenantId } });
          if (!t) throw Object.assign(new Error('Tenant not found'), { statusCode: 404 });

          const p = await tx.rentPayment.create({
            data: {
              tenantId,
              amountPkr,
              method: String(data.method || 'EASYPAISA'),
              reference: data.reference || null,
              period: String(data.period || new Date().toISOString().slice(0, 7)),
              status: 'PAID'
            }
          });

          const daysExtend = t.plan === 'YEARLY' ? 365 : 30;
          await tx.tenant.update({
            where: { id: tenantId },
            data: {
              status: 'ACTIVE',
              subscriptionExpiresAt:
                t.plan === 'LIFETIME' ? null : new Date(Date.now() + daysExtend * 86400000)
            }
          });

          await tx.auditLog.create({
            data: {
              tenantId,
              actorEmail: actor,
              action: 'RENT_PAYMENT_RECORDED',
              target: `${t.name}: Rs. ${amountPkr} (${p.method})`
            }
          });
          return p;
        }, { maxWait: 10000, timeout: 15000 });
        return res.status(200).json({ ok: true, payment });
      }

      if (action === 'UPSERT_PLAN') {
        const code = String(data.code || '').trim();
        if (!code) return res.status(400).json({ error: 'Plan code is required' });
        const plan = await prisma.saasPlan.upsert({
          where: { code },
          update: {
            label: String(data.label || code),
            pricePkr: Number(data.pricePkr || 0),
            billingCycle: String(data.billingCycle || 'MONTHLY'),
            maxBranches: Number(data.maxBranches || 1),
            maxDevices: Number(data.maxDevices || 2),
            features: Array.isArray(data.features) ? data.features : []
          },
          create: {
            code,
            label: String(data.label || code),
            pricePkr: Number(data.pricePkr || 0),
            billingCycle: String(data.billingCycle || 'MONTHLY'),
            maxBranches: Number(data.maxBranches || 1),
            maxDevices: Number(data.maxDevices || 2),
            features: Array.isArray(data.features) ? data.features : []
          }
        });
        await prisma.auditLog.create({
          data: { actorEmail: actor, action: 'PLAN_UPDATED', target: `${plan.code} (Rs. ${plan.pricePkr})` }
        });
        return res.status(200).json({ ok: true, plan });
      }

      if (action === 'UPDATE_SUPPORT_TICKET') {
        const ticket = await prisma.supportTicket.update({
          where: { id: String(data.ticketId) },
          data: { status: String(data.status || 'RESOLVED') }
        });
        await prisma.auditLog.create({
          data: {
            tenantId: ticket.tenantId,
            actorEmail: actor,
            action: 'SUPPORT_TICKET_UPDATED',
            target: `${ticket.subject} -> ${ticket.status}`
          }
        });
        return res.status(200).json({ ok: true, ticket });
      }

      if (action === 'CREATE_SUPPORT_TICKET') {
        const ticket = await prisma.supportTicket.create({
          data: {
            tenantId: data.tenantId || null,
            requesterEmail: String(data.requesterEmail || actor),
            subject: String(data.subject || 'Support Request'),
            message: String(data.message || ''),
            priority: String(data.priority || 'NORMAL')
          }
        });
        return res.status(200).json({ ok: true, ticket });
      }

      if (action === 'REVIEW_GLOBAL_PRODUCT') {
        const productId = String(data.productId || '');
        const decision = String(data.decision || 'VERIFIED'); // VERIFIED | REJECTED
        if (!productId || !['VERIFIED', 'REJECTED'].includes(decision)) {
          return res.status(400).json({ error: 'Valid productId and decision (VERIFIED|REJECTED) required' });
        }
        const gp = await prisma.globalProduct.update({
          where: { id: productId },
          data: {
            verificationStatus: decision,
            ...(data.name ? { name: String(data.name).trim() } : {})
          }
        });
        await prisma.auditLog.create({
          data: { actorEmail: actor, action: `GLOBAL_PRODUCT_${decision}`, target: `${gp.globalSku} (${gp.name})` }
        });
        return res.status(200).json({ ok: true, globalProduct: gp });
      }

      if (action === 'ADD_GLOBAL_PRODUCT') {
        const cleanName = String(data.name || '').trim();
        const catCode = String(data.categoryCode || 'CAT-01');
        if (!cleanName) return res.status(400).json({ error: 'Product name required' });
        const sku = `DZ-ADM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const gp = await prisma.globalProduct.create({
          data: {
            id: sku,
            globalSku: sku,
            name: cleanName,
            brand: data.brand ? String(data.brand) : null,
            model: data.model ? String(data.model) : null,
            categoryCode: catCode,
            productCategory: data.productCategory || catCode,
            businessTypeIds: Array.isArray(data.businessTypeIds) ? data.businessTypeIds : [],
            defaultUnit: data.defaultUnit || 'pcs',
            searchKeywords: [cleanName, data.brand, data.model].filter(Boolean).join(' ').toLowerCase(),
            dataSource: 'SUPER_ADMIN_ADDED',
            verificationStatus: 'VERIFIED'
          }
        });
        await prisma.auditLog.create({
          data: { actorEmail: actor, action: 'GLOBAL_PRODUCT_ADDED', target: `${gp.globalSku} (${gp.name})` }
        });
        return res.status(200).json({ ok: true, globalProduct: gp });
      }

      if (action === 'SEND_PASSWORD_RESET') {
        const email = String(data.ownerEmail || '').trim().toLowerCase();
        if (!email) return res.status(400).json({ error: 'ownerEmail is required.' });
        const resetRes = await sendFirebasePasswordReset(email);
        if (!resetRes.ok) {
          return res.status(400).json({ error: resetRes.reason || 'Failed to send password reset email.' });
        }
        await prisma.auditLog.create({
          data: { tenantId: data.tenantId || null, actorEmail: actor, action: 'PASSWORD_RESET_SENT', target: email }
        });
        return res.status(200).json({ ok: true, email });
      }

      if (action === 'REVIEW_CATEGORY_CHANGE_REQUEST') {
        const requestId = String(data.requestId || '');
        const decision = String(data.decision || '').toUpperCase();
        if (!requestId || !['APPROVED', 'REJECTED'].includes(decision)) {
          return res.status(400).json({ error: 'requestId and decision (APPROVED|REJECTED) required' });
        }
        const reviewed = await prisma.$transaction(async (tx) => {
          const reqRow = await tx.categoryChangeRequest.update({
            where: { id: requestId },
            data: {
              status: decision,
              reviewedByEmail: actor,
              reviewNote: data.reviewNote ? String(data.reviewNote) : null
            }
          });
          if (decision === 'APPROVED') {
            const resolved = resolveMultiBusinessConfig({
              primaryCategoryId: reqRow.primaryCategoryId,
              primaryBusinessTypeId: reqRow.primaryBusinessTypeId,
              additionalCategoryIds: Array.isArray(reqRow.additionalCategoryIds) ? reqRow.additionalCategoryIds : [],
              additionalBusinessTypeIds: Array.isArray(reqRow.additionalBusinessTypeIds) ? reqRow.additionalBusinessTypeIds : [],
              explicitModules: Array.isArray(reqRow.requestedModules) && reqRow.requestedModules.length > 0 ? reqRow.requestedModules : null
            });
            await tx.tenant.update({
              where: { id: reqRow.tenantId },
              data: {
                businessCategoryId: resolved.primaryCategoryId,
                businessTypeId: resolved.primaryBusinessTypeId,
                additionalCategoryIds: resolved.additionalCategoryIds,
                additionalBusinessTypeIds: resolved.additionalBusinessTypeIds,
                enabledModules: resolved.enabledModules,
                mode: resolved.legacyMode,
                registryVersion: REGISTRY_VERSION
              }
            });
          }
          await tx.auditLog.create({
            data: {
              tenantId: reqRow.tenantId,
              actorEmail: actor,
              action: `CATEGORY_CHANGE_${decision}`,
              target: `${reqRow.primaryCategoryId} / ${reqRow.primaryBusinessTypeId}`
            }
          });
          return reqRow;
        });
        return res.status(200).json({ ok: true, request: reviewed });
      }

      if (action === 'TOGGLE_CATEGORY_ACTIVE') {
        const categoryId = String(data.categoryId || '');
        const active = Boolean(data.active);
        if (!categoryId) return res.status(400).json({ error: 'categoryId is required' });
        const cat = await prisma.businessCategory.update({
          where: { id: categoryId },
          data: { active }
        });
        await prisma.auditLog.create({
          data: { actorEmail: actor, action: active ? 'CATEGORY_ACTIVATED' : 'CATEGORY_DEACTIVATED', target: `${cat.id} (${cat.name})` }
        });
        return res.status(200).json({ ok: true, category: cat });
      }

      return res.status(400).json({ error: `Unsupported admin action: ${action}` });
    }

    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (err) {
    if (err?.statusCode) return res.status(err.statusCode).json({ error: err.message });
    return handleApiError(res, err, 'Super Admin operation failed');
  }
}

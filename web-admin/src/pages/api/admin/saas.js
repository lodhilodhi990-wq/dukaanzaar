import crypto from 'crypto';
import { prisma, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import { applyAdminCors } from '../../../lib/cors.js';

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
          ), '[]'::json) AS "whatsappSessions"
      `;

      const tenants = Array.isArray(snapshot?.tenants) ? snapshot.tenants : [];
      const plans = Array.isArray(snapshot?.plans) ? snapshot.plans : [];
      const rentPayments = Array.isArray(snapshot?.rentPayments) ? snapshot.rentPayments : [];
      const auditLogs = Array.isArray(snapshot?.auditLogs) ? snapshot.auditLogs : [];
      const supportTickets = Array.isArray(snapshot?.supportTickets) ? snapshot.supportTickets : [];
      const whatsappSessions = Array.isArray(snapshot?.whatsappSessions) ? snapshot.whatsappSessions : [];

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
        businessModes: BUSINESS_MODES,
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

        const planCode = String(data.plan || 'MONTHLY_RENT');
        const plan = await prisma.saasPlan.findUnique({ where: { code: planCode } });
        const mode = BUSINESS_MODES.includes(data.mode) ? data.mode : 'TECH';
        const isTrial = planCode === 'TRIAL' || data.status === 'TRIAL';
        const trialDays = Number(data.trialDays || 14);
        const now = new Date();

        const created = await prisma.$transaction(async (tx) => {
          const tenant = await tx.tenant.create({
            data: {
              name,
              plan: planCode,
              status: isTrial ? 'TRIAL' : 'ACTIVE',
              mode,
              pricePkr: Number(data.pricePkr ?? plan?.pricePkr ?? 2500),
              maxBranches: Number(data.maxBranches ?? plan?.maxBranches ?? 2),
              maxDevices: Number(data.maxDevices ?? plan?.maxDevices ?? 4),
              ownerName: data.ownerName || null,
              ownerEmail,
              whatsapp: data.whatsapp || null,
              city: data.city || null,
              dueDate: data.dueDate || null,
              trialEndsAt: isTrial ? new Date(now.getTime() + trialDays * 86400000) : null,
              subscriptionExpiresAt:
                planCode === 'LIFETIME'
                  ? null
                  : new Date(now.getTime() + (planCode === 'YEARLY' ? 365 : 30) * 86400000),
              branches: {
                create: [{ name: String(data.branchName || 'Main Branch'), address: data.city || null }]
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
              target: `${tenant.name} (${tenant.plan}, ${tenant.mode})`
            }
          });
          return tenant;
        }, { maxWait: 10000, timeout: 15000 });

        return res.status(200).json({ ok: true, tenant: created });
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

      return res.status(400).json({ error: `Unsupported admin action: ${action}` });
    }

    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (err) {
    if (err?.statusCode) return res.status(err.statusCode).json({ error: err.message });
    return handleApiError(res, err, 'Super Admin operation failed');
  }
}

import crypto from 'crypto';
import { withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import { provisionFirebaseEmailUser, sendFirebasePasswordReset } from '../../../lib/firebaseProvision.js';

export default async function handler(req, res) {
  const isRead = req.method === 'GET';
  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: isRead ? ['OWNER', 'MANAGER', 'SUPER_ADMIN'] : ['OWNER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  if (!tenantId) {
    return res.status(400).json({ error: 'Shop tenant context is required.' });
  }

  try {
    if (req.method === 'GET') {
      const data = await withTenantContext(tenantId, async (tx) => {
        const [tenant, staff] = await Promise.all([
          tx.tenant.findUnique({ where: { id: tenantId }, select: { maxStaff: true } }),
          tx.user.findMany({
            where: { tenantId },
            select: { id: true, email: true, name: true, phone: true, role: true, active: true, createdAt: true },
            orderBy: { createdAt: 'asc' }
          })
        ]);
        return { maxStaff: tenant?.maxStaff || 5, staff };
      });
      return res.status(200).json(data);
    }

    if (req.method === 'POST') {
      const { email, name, phone, role = 'CASHIER', password } = req.body || {};
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanRole = ['CASHIER', 'MANAGER'].includes(String(role).toUpperCase()) ? String(role).toUpperCase() : 'CASHIER';
      if (!cleanEmail || !cleanEmail.includes('@')) {
        return res.status(400).json({ error: 'Valid staff email/Gmail is required.' });
      }

      const saved = await withTenantContext(tenantId, async (tx) => {
        const [tenant, currentCount, existing] = await Promise.all([
          tx.tenant.findUnique({ where: { id: tenantId }, select: { maxStaff: true, branches: { take: 1 } } }),
          tx.user.count({ where: { tenantId, active: true } }),
          tx.user.findUnique({ where: { email: cleanEmail } })
        ]);
        if (existing && existing.tenantId !== tenantId) {
          const err = new Error('This email is already assigned to another shop.');
          err.statusCode = 409;
          throw err;
        }
        if (!existing && currentCount >= Number(tenant?.maxStaff || 5)) {
          const err = new Error(`Staff limit reached (${tenant?.maxStaff || 5}). Upgrade plan in SaaS Panel to add more staff.`);
          err.statusCode = 403;
          throw err;
        }

        const userRow = await tx.user.upsert({
          where: { email: cleanEmail },
          update: {
            role: existing?.role === 'OWNER' ? 'OWNER' : cleanRole,
            active: true,
            ...(name ? { name: String(name).trim() } : {}),
            ...(phone ? { phone: String(phone).trim() } : {})
          },
          create: {
            id: `staff_${crypto.randomUUID()}`,
            tenantId,
            email: cleanEmail,
            name: name ? String(name).trim() : null,
            phone: phone ? String(phone).trim() : null,
            role: cleanRole,
            active: true,
            ...(tenant?.branches?.[0]?.id
              ? { branches: { create: [{ branchId: tenant.branches[0].id }] } }
              : {})
          },
          select: { id: true, email: true, name: true, phone: true, role: true, active: true, createdAt: true }
        });

        await tx.auditLog.create({
          data: { tenantId, actorEmail: authCtx.claims?.email || 'owner', action: 'STAFF_ADDED', target: `${cleanEmail} (${cleanRole})` }
        });
        return userRow;
      });

      let firebaseProvisioning = null;
      if (password && String(password).length >= 6) {
        firebaseProvisioning = await provisionFirebaseEmailUser(cleanEmail, String(password));
      }

      return res.status(201).json({ ok: true, staff: saved, firebaseProvisioning });
    }

    if (req.method === 'PATCH') {
      const { userId, active, role, action } = req.body || {};
      if (!userId) return res.status(400).json({ error: 'userId is required.' });

      const target = await withTenantContext(tenantId, async (tx) => {
        const u = await tx.user.findFirst({ where: { id: String(userId), tenantId } });
        if (!u) {
          const err = new Error('Staff user not found in this shop.');
          err.statusCode = 404;
          throw err;
        }
        if (action === 'SEND_RESET') {
          return { user: u, sendReset: true };
        }
        if (u.role === 'OWNER' && active === false) {
          const err = new Error('Cannot disable the primary shop Owner.');
          err.statusCode = 400;
          throw err;
        }
        const updated = await tx.user.update({
          where: { id: u.id },
          data: {
            ...(active !== undefined ? { active: Boolean(active) } : {}),
            ...(role && u.role !== 'OWNER' && ['CASHIER', 'MANAGER'].includes(String(role).toUpperCase())
              ? { role: String(role).toUpperCase() }
              : {})
          },
          select: { id: true, email: true, name: true, phone: true, role: true, active: true, createdAt: true }
        });
        await tx.auditLog.create({
          data: { tenantId, actorEmail: authCtx.claims?.email || 'owner', action: 'STAFF_UPDATED', target: `${updated.email} (active=${updated.active}, role=${updated.role})` }
        });
        return { user: updated };
      });

      if (target.sendReset) {
        const resetRes = await sendFirebasePasswordReset(target.user.email);
        if (!resetRes.ok) return res.status(400).json({ error: resetRes.reason || 'Reset email failed' });
        return res.status(200).json({ ok: true, resetSentTo: target.user.email });
      }
      return res.status(200).json({ ok: true, staff: target.user });
    }

    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (e) {
    if (e?.statusCode) return res.status(e.statusCode).json({ error: e.message });
    return handleApiError(res, e, 'Staff management failed');
  }
}

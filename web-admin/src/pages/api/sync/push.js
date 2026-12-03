import { prisma, withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { extractBearerToken, verifyFirebaseIdToken, safeEqual, SUPER_ADMIN_EMAILS } from '../../../lib/auth.js';
import { generateServerSignedToken } from '../../../lib/receiptToken.js';

const PUBLIC_ORIGIN = process.env.PUBLIC_ORIGIN || 'http://localhost:3000';

function canonicalPayloadJson(value, isRoot = true) {
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalPayloadJson(v, false)).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value)
      .filter((k) => !(isRoot && (k === 'public_bill_url' || k === 'server_sale_id')))
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalPayloadJson(value[k], false)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

async function authenticateSyncRequest(req, res) {
  const headerTenantId = req.headers['x-tenant-id'];
  const syncSecretHeader = req.headers['x-sync-secret'];
  const bearer = extractBearerToken(req);

  if (bearer) {
    try {
      const claims = await verifyFirebaseIdToken(bearer);
      const email = (claims.email || '').toLowerCase();
      const isAdmin = Boolean(claims.email_verified) && SUPER_ADMIN_EMAILS.has(email);
      const dbUser = await prisma.user.findFirst({
        where: { OR: [{ id: claims.sub }, ...(email ? [{ email }] : [])] },
        include: { tenant: true }
      });
      if (!isAdmin && (!dbUser || !dbUser.active)) {
        res.status(403).json({ message: 'Forbidden: Inactive or unknown POS user.' });
        return null;
      }
      const tenantId = isAdmin ? headerTenantId : dbUser.tenantId;
      if (!tenantId || (headerTenantId && !isAdmin && headerTenantId !== dbUser.tenantId)) {
        res.status(403).json({ message: 'Forbidden: Cross-tenant sync denied.' });
        return null;
      }
      return { tenantId, tenant: dbUser?.tenant };
    } catch (err) {
      res.status(401).json({ message: `Unauthorized: ${err.message}` });
      return null;
    }
  }

  const configuredSyncSecret = process.env.SYNC_API_SECRET;
  if (configuredSyncSecret && syncSecretHeader && safeEqual(String(syncSecretHeader), configuredSyncSecret)) {
    if (!headerTenantId) {
      res.status(400).json({ message: 'Missing x-tenant-id header.' });
      return null;
    }
    const tenant = await prisma.tenant.findUnique({ where: { id: String(headerTenantId) } });
    if (!tenant) {
      res.status(404).json({ message: 'Tenant not found.' });
      return null;
    }
    return { tenantId: tenant.id, tenant };
  }

  res.status(401).json({ message: 'Unauthorized: Bearer token or valid sync secret required.' });
  return null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ message: 'Method Not Allowed' });

  const opId = req.headers['x-operation-id'];
  const eventType = req.headers['x-event-type'];
  if (!opId || !eventType) {
    return res.status(400).json({ message: 'Missing x-operation-id or x-event-type headers' });
  }

  let payload;
  try {
    payload = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
  } catch {
    return res.status(400).json({ message: 'Invalid JSON payload' });
  }

  try {
    const authCtx = await authenticateSyncRequest(req, res);
    if (!authCtx) return;

    const { tenantId, tenant } = authCtx;
    if (tenant?.status === 'SUSPENDED') {
      return res.status(403).json({ message: 'Shop subscription is suspended.' });
    }

    const branchId = req.headers['x-branch-id'] || null;

    const result = await withTenantContext(tenantId, async (tx) => {
      const existingEvent = await tx.outboxEvent.findUnique({
        where: { operationId: String(opId) }
      });

      if (existingEvent) {
        if (existingEvent.tenantId !== tenantId) {
          return { conflict: true, status: 403, message: 'Cross-tenant operationId conflict.' };
        }
        if (canonicalPayloadJson(existingEvent.payload) !== canonicalPayloadJson(payload)) {
          return { conflict: true, status: 409, message: 'Conflict: Changed payload under the same operation ID.' };
        }
        return {
          alreadyProcessed: true,
          publicBillUrl: existingEvent.payload?.public_bill_url || null
        };
      }

      let publicBillUrl = null;
      let createdSaleId = null;

      if (String(eventType).toUpperCase() === 'SALE') {
        const saleTotal = Number(payload.total || 0);
        const saleCost = Number(payload.cost || 0);
        const localSaleId = payload.sale_id ? Number(payload.sale_id) : null;

        const sale = await tx.sale.create({
          data: {
            tenantId,
            branchId: branchId || null,
            operationId: String(opId),
            localSaleId,
            total: saleTotal,
            cost: saleCost,
            receipt: payload.receipt || null,
            items: Array.isArray(payload.items) && payload.items.length > 0
              ? {
                  create: payload.items.map((it) => ({
                    productName: String(it.name || 'Item'),
                    quantity: Number(it.qty || 1),
                    basis: Number(it.basis || 1),
                    price: Number(it.price || 0),
                    cost: Number(it.cost || 0),
                    amount: Number(it.amount || 0)
                  }))
                }
              : undefined,
            tenders: Array.isArray(payload.tenders) && payload.tenders.length > 0
              ? {
                  create: payload.tenders.map((t) => ({
                    method: String(t.method || 'CASH'),
                    amount: Number(t.amount || 0),
                    reference: t.reference || null,
                    customerName: t.customer_name || null,
                    customerPhone: t.customer_phone || null
                  }))
                }
              : undefined
          }
        });
        createdSaleId = sale.id;

        const expiresAt = Date.now() + 7 * 24 * 3600 * 1000;
        const token = generateServerSignedToken(sale.id, expiresAt);
        publicBillUrl = `${PUBLIC_ORIGIN}/bill/${sale.id}?token=${token}`;
        payload.public_bill_url = publicBillUrl;
        payload.server_sale_id = sale.id;
      } else if (String(eventType).toUpperCase() === 'RETURN') {
        const localSaleId = payload.sale_id ? Number(payload.sale_id) : null;
        const matchedSale = localSaleId
          ? await tx.sale.findFirst({ where: { tenantId, localSaleId } })
          : null;
        if (matchedSale) {
          await tx.saleReturn.create({
            data: {
              tenantId,
              saleId: matchedSale.id,
              returnAttemptId: String(opId),
              reason: String(payload.reason || 'Customer return'),
              totalRefund: Number(payload.total_refund || 0),
              ownerApproved: true
            }
          });
        }
      }

      await tx.outboxEvent.create({
        data: {
          operationId: String(opId),
          tenantId,
          branchId: branchId || null,
          eventType: String(eventType),
          payload
        }
      });

      return { alreadyProcessed: false, publicBillUrl, saleId: createdSaleId };
    });

    if (result.conflict) {
      return res.status(result.status).json({ message: result.message });
    }

    return res.status(200).json({
      status: 'success',
      operation_id: opId,
      ...(result.alreadyProcessed ? { message: 'Already processed' } : {}),
      public_bill_url: result.publicBillUrl
    });
  } catch (e) {
    return handleApiError(res, e, 'Sync push failed');
  }
}

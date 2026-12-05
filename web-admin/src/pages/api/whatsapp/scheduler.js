import { prisma, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth, safeEqual } from '../../../lib/auth.js';
import { applyAdminCors } from '../../../lib/cors.js';

const RATE_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const MAX_MSGS_PER_TENANT_PER_HOUR = 60;

/**
 * Formats Roman Urdu / English notification templates cleanly per jobType.
 */
function buildMessageBody(jobType, params) {
  const {
    customerName = 'Grahak',
    shopName = 'DukaanZaar',
    amountDue = 0,
    dueDate = 'upcoming date',
    receiptUrl = '',
    poNumber = '',
    deliveryStatus = '',
    romanUrduText = ''
  } = params;

  const amountStr = `Rs. ${(Number(amountDue) / 100).toFixed(2)}`;

  switch (jobType) {
    case 'SAAS_RENT_REMINDER':
      return `Assalam-o-Alaikum! DukaanZaar POS SaaS subscription for ${shopName} is due on ${dueDate}. Amount: ${amountStr}. Please renew to avoid interruption.`;
    case 'CUSTOMER_UDHAAR_REMINDER':
      return `Mohtaram ${customerName}, aapka ${shopName} par Udhaar wajibul ada hai: ${amountStr}. Meherbani farma kar adaigi farmain. Shukriya!`;
    case 'DIGITAL_RECEIPT':
      return `Shukriya ${customerName}! ${shopName} par aapki kharidari ka digital bill (${amountStr}): ${receiptUrl}`;
    case 'DELIVERY_STATUS':
      return `DukaanZaar Supply Update: Order ${poNumber} for ${shopName} is now ${deliveryStatus}.`;
    case 'ROMAN_URDU_SALE_CONFIRMATION':
      return `Bill tayyar hai (${shopName}): "${romanUrduText}" -> Total ${amountStr}. Confirm karne ke liye POS par Save dabayein.`;
    default:
      return `Notification from ${shopName}: ${amountStr}`;
  }
}

async function dispatchViaMetaCloudApi(recipientDigits, messageBody) {
  const token = process.env.WHATSAPP_API_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId) return null;

  const resp = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: recipientDigits,
      type: 'text',
      text: { body: messageBody }
    })
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(`Meta Cloud API error: ${data.error?.message || resp.status}`);
  }
  return {
    provider: 'META_CLOUD_API',
    providerMsgId: data.messages?.[0]?.id || null
  };
}

async function dispatchViaBaileysWorker(sessionId, recipientDigits, messageBody) {
  const workerUrl = process.env.WHATSAPP_WORKER_URL;
  if (!workerUrl) return null;

  const secret = process.env.WHATSAPP_WORKER_SECRET || '';
  const base = workerUrl.replace(/\/+$/, '');
  const resp = await fetch(`${base}/sessions/${encodeURIComponent(sessionId)}/send`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(secret ? { 'x-worker-secret': secret } : {})
    },
    body: JSON.stringify({ phone: recipientDigits, message: messageBody })
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(`Baileys Worker error: ${data.error || resp.status}`);
  }
  return {
    provider: 'BAILEYS_WORKER',
    providerMsgId: data.messageId || `baileys_${Date.now()}`
  };
}

export default async function handler(req, res) {
  if (applyAdminCors(req, res)) return;

  const workerSecret = req.headers['x-worker-secret'];
  const isInternalScheduler =
    process.env.WHATSAPP_WORKER_SECRET &&
    workerSecret &&
    safeEqual(String(workerSecret), process.env.WHATSAPP_WORKER_SECRET);

  let authCtx = null;
  if (!isInternalScheduler) {
    authCtx = await requireApiAuth(req, res, {
      allowedRoles: ['OWNER', 'MANAGER', 'SUPER_ADMIN']
    });
    if (!authCtx) return;
  }

  try {
    if (req.method === 'GET') {
      const tenantId = authCtx?.role === 'SUPER_ADMIN'
        ? (req.query.tenantId ? String(req.query.tenantId) : null)
        : (authCtx?.tenantId || String(req.query.tenantId || ''));

      const logs = await prisma.whatsAppMessageLog.findMany({
        where: tenantId ? { tenantId } : undefined,
        orderBy: { createdAt: 'desc' },
        take: 50
      });

      return res.status(200).json({
        status: 'active',
        integrations: {
          metaCloudApiConfigured: Boolean(process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
          baileysWorkerConfigured: Boolean(process.env.WHATSAPP_WORKER_URL),
          note: 'Official Meta Cloud API is used when WHATSAPP_API_TOKEN + WHATSAPP_PHONE_NUMBER_ID are set; unofficial Baileys worker is used when WHATSAPP_WORKER_URL is configured.'
        },
        recent_audit_logs: logs
      });
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ message: 'Method Not Allowed' });
    }

    const body = req.body || {};
    const jobType = String(body.jobType || '');
    const tenantId = authCtx && authCtx.role !== 'SUPER_ADMIN' ? authCtx.tenantId : String(body.tenantId || '');
    const recipient = String(body.recipient || '').trim();
    const amountDue = Number(body.amountDue || 0);
    const dueDate = String(body.dueDate || 'current');
    const isPaid = Boolean(body.isPaid);
    const optInStatus = body.optInStatus;

    if (!jobType || !tenantId || !recipient) {
      return res.status(400).json({ error: 'Missing required parameters (jobType, tenantId, recipient)' });
    }

    // 1. Consent / Opt-Out enforcement
    if (optInStatus === false) {
      return res.status(200).json({
        tenantId,
        jobType,
        recipient,
        status: 'SKIPPED_OPT_OUT',
        reason: 'Recipient has opted out of WhatsApp messages.'
      });
    }

    // 2. Settlement check for payment/debt reminders
    if ((jobType === 'SAAS_RENT_REMINDER' || jobType === 'CUSTOMER_UDHAAR_REMINDER') && (isPaid || amountDue <= 0)) {
      return res.status(200).json({
        tenantId,
        jobType,
        recipient,
        status: 'SKIPPED_PAID',
        reason: 'Account settled or zero balance.'
      });
    }

    const dedupeKey = `${tenantId}:${jobType}:${recipient}:${dueDate}:${body.dedupeSuffix || ''}`;

    // 3. DB-backed deduplication check
    const existing = await prisma.whatsAppMessageLog.findUnique({ where: { dedupeKey } });
    if (existing) {
      return res.status(200).json({
        tenantId,
        jobType,
        recipient,
        dedupeKey,
        status: 'DUPLICATE_SKIPPED',
        reason: 'Message already dispatched for this deduplication key.'
      });
    }

    // 4. Per-tenant rate limit check
    const since = new Date(Date.now() - RATE_WINDOW_MS);
    const recentCount = await prisma.whatsAppMessageLog.count({
      where: { tenantId, createdAt: { gte: since }, status: 'SENT' }
    });
    if (recentCount >= MAX_MSGS_PER_TENANT_PER_HOUR) {
      return res.status(429).json({
        error: `Rate limit exceeded: max ${MAX_MSGS_PER_TENANT_PER_HOUR} WhatsApp messages per hour per shop.`
      });
    }

    const messageBody = buildMessageBody(jobType, body);
    const digits = recipient.replace(/[^0-9]/g, '');
    const sessionId = jobType === 'SAAS_RENT_REMINDER' ? 'saas_master' : tenantId;

    // 5. Dispatch strictly via real configured provider (Official Meta API or Baileys Worker)
    let dispatchResult = null;
    const preferredProvider = body.provider || 'AUTO';

    if (preferredProvider === 'META_CLOUD_API' || preferredProvider === 'AUTO') {
      dispatchResult = await dispatchViaMetaCloudApi(digits, messageBody);
    }
    if (!dispatchResult && (preferredProvider === 'BAILEYS_WORKER' || preferredProvider === 'AUTO')) {
      dispatchResult = await dispatchViaBaileysWorker(sessionId, digits, messageBody);
    }

    const waUrl = `https://wa.me/${digits}?text=${encodeURIComponent(messageBody)}`;

    if (!dispatchResult) {
      return res.status(200).json({
        ok: true,
        tenantId,
        sessionId,
        provider: 'DIRECT_WA_LINK',
        status: 'DIRECT_LINK_READY',
        message: 'Meta API not configured. Open direct WhatsApp web/app link to send.',
        waUrl,
        templateBody: messageBody
      });
    }

    const logged = await prisma.whatsAppMessageLog.create({
      data: {
        tenantId,
        sessionId,
        jobType,
        recipient: digits,
        messageBody,
        provider: dispatchResult.provider,
        providerMsgId: dispatchResult.providerMsgId,
        dedupeKey,
        consentOptIn: true,
        status: 'SENT'
      }
    });

    return res.status(200).json({
      ok: true,
      id: logged.id,
      tenantId,
      sessionId,
      provider: dispatchResult.provider,
      messageId: dispatchResult.providerMsgId,
      status: 'SENT',
      templateBody: messageBody
    });
  } catch (err) {
    return handleApiError(res, err, 'WhatsApp scheduler dispatch failed');
  }
}

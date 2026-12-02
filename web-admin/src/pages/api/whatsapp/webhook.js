import crypto from 'crypto';
import { prisma, handleApiError } from '../../../lib/prisma.js';
import { safeEqual } from '../../../lib/auth.js';

function verifyMetaSignature(rawBody, signatureHeader) {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (!appSecret) return true; // Only enforced when WHATSAPP_APP_SECRET is configured
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  return safeEqual(signatureHeader, expected);
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const VERIFY_TOKEN = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;

    if (!VERIFY_TOKEN) {
      return res.status(503).json({ error: 'WHATSAPP_WEBHOOK_VERIFY_TOKEN not configured.' });
    }

    if (mode === 'subscribe' && safeEqual(String(token || ''), VERIFY_TOKEN)) {
      return res.status(200).send(challenge);
    }
    return res.status(403).json({ error: 'Verification failed' });
  }

  if (req.method === 'POST') {
    const rawStr = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    const sig = req.headers['x-hub-signature-256'];
    if (!verifyMetaSignature(rawStr, sig)) {
      return res.status(401).json({ error: 'Invalid Meta webhook signature' });
    }

    try {
      const payload = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      const entries = Array.isArray(payload.entry) ? payload.entry : [];

      for (const entry of entries) {
        const changes = Array.isArray(entry.changes) ? entry.changes : [];
        for (const ch of changes) {
          const statuses = Array.isArray(ch.value?.statuses) ? ch.value.statuses : [];
          for (const st of statuses) {
            if (st.id && st.status) {
              await prisma.whatsAppMessageLog.updateMany({
                where: { providerMsgId: String(st.id) },
                data: { status: String(st.status).toUpperCase() }
              });
            }
          }
        }
      }

      return res.status(200).json({ status: 'EVENT_RECEIVED' });
    } catch (err) {
      return handleApiError(res, err, 'Webhook processing failed');
    }
  }

  return res.status(405).json({ message: 'Method Not Allowed' });
}

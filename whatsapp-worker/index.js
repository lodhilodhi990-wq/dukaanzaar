import express from 'express';
import cors from 'cors';
import QRCode from 'qrcode';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import makeWASocket, { useMultiFileAuthState, DisconnectReason } from '@whiskeysockets/baileys';

const app = express();
app.use(cors());
app.use(express.json());

// Shared authentication secret protecting all worker endpoints
const WORKER_SECRET = process.env.WHATSAPP_WORKER_SECRET || '';
const RATE_LIMIT_PER_MIN = 20;

// Multi-tenant isolated session registry:
// - "saas_master" -> SaaS Admin WhatsApp (Rent reminders & Lifetime inquiries)
// - "<tenantId>" (e.g., "T-001", "SHOP-101") -> Isolated per-shop WhatsApp session
const sessions = new Map();
const rateBuckets = new Map();

function sanitizeSessionId(rawId) {
  return String(rawId || 'saas_master').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function timingSafeMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function requireWorkerAuth(req, res, next) {
  if (!WORKER_SECRET) {
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({ error: 'WHATSAPP_WORKER_SECRET must be set in production.' });
    }
    return next();
  }
  const headerSecret = req.headers['x-worker-secret'];
  const bearer = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const provided = String(headerSecret || bearer || '');
  if (!provided || !timingSafeMatch(provided, WORKER_SECRET)) {
    return res.status(401).json({ error: 'Unauthorized: Invalid worker secret.' });
  }
  return next();
}

function checkRateLimit(sessionId) {
  const now = Date.now();
  const windowStart = now - 60_000;
  const timestamps = (rateBuckets.get(sessionId) || []).filter((t) => t > windowStart);
  if (timestamps.length >= RATE_LIMIT_PER_MIN) {
    return false;
  }
  timestamps.push(now);
  rateBuckets.set(sessionId, timestamps);
  return true;
}

/**
 * Parses simple Roman Urdu sales entries like "2 chai 500" or "3 cable 250".
 */
function parseRomanUrduQuickEntry(text) {
  const m = text.trim().match(/^(\d+)\s+([a-zA-Z0-9\s-]+?)\s+(\d+(?:\.\d+)?)$/);
  if (!m) return null;
  return { qty: Number(m[1]), item: m[2].trim(), price: Number(m[3]) };
}

async function startSession(rawSessionId) {
  const sessionId = sanitizeSessionId(rawSessionId);
  const existing = sessions.get(sessionId);
  if (existing && (existing.status === 'CONNECTED' || existing.status === 'SCANNING')) {
    return existing;
  }

  const entry = {
    sessionId,
    sock: null,
    status: 'INITIALIZING',
    qrDataUrl: null,
    connectedPhone: null,
    reconnectAttempts: existing ? existing.reconnectAttempts : 0
  };
  sessions.set(sessionId, entry);

  const authDir = path.join(process.cwd(), 'wa_auth_sessions', sessionId);
  fs.mkdirSync(authDir, { recursive: true });
  const { state, saveCreds } = await useMultiFileAuthState(authDir);

  const sock = makeWASocket({
    auth: state,
    printQRInTerminal: sessionId === 'saas_master'
  });
  entry.sock = sock;

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr) {
      entry.status = 'SCANNING';
      entry.qrDataUrl = await QRCode.toDataURL(qr);
    }
    if (connection === 'open') {
      entry.status = 'CONNECTED';
      entry.qrDataUrl = null;
      entry.reconnectAttempts = 0;
      entry.connectedPhone = sock.user?.id?.split(':')[0] || 'Linked';
      console.log(`[${sessionId}] WhatsApp Connected (Baileys): +${entry.connectedPhone}`);
    }
    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode;
      entry.status = 'DISCONNECTED';
      entry.qrDataUrl = null;
      entry.connectedPhone = null;
      if (code !== DisconnectReason.loggedOut) {
        entry.reconnectAttempts += 1;
        const backoffMs = Math.min(3000 * Math.pow(2, entry.reconnectAttempts - 1), 60_000);
        setTimeout(() => startSession(sessionId), backoffMs);
      }
    }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    for (const msg of messages) {
      if (!msg.message || msg.key.fromMe) continue;
      const rawText = msg.message.conversation || msg.message.extendedTextMessage?.text || '';
      const text = rawText.toLowerCase();
      if (!text) continue;

      if (sessionId === 'saas_master') {
        if (text.includes('lifetime') || text.includes('price') || text.includes('rent') || text.includes('dukaanzaar')) {
          await sock.sendMessage(msg.key.remoteJid, {
            text: 'Assalam-o-Alaikum! DukaanZaar POS plans: Monthly Rent Rs. 2,500 | Yearly Rs. 24,000 | Lifetime License Rs. 65,000. Hamari team aap se yahan rabta karegi.'
          });
        }
      } else {
        const parsed = parseRomanUrduQuickEntry(rawText);
        if (parsed) {
          const lineTotal = parsed.qty * parsed.price;
          await sock.sendMessage(msg.key.remoteJid, {
            text: `DukaanZaar Roman Urdu Draft (${sessionId}): ${parsed.qty} x ${parsed.item} @ Rs. ${parsed.price} = Rs. ${lineTotal}. POS par confirm karein.`
          });
        }
      }
    }
  });

  return entry;
}

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    integration: 'UNOFFICIAL_BAILEYS_WORKER',
    activeSessions: Array.from(sessions.values()).map((s) => ({
      sessionId: s.sessionId,
      status: s.status
    }))
  });
});

app.get('/sessions/:sessionId/status', requireWorkerAuth, async (req, res) => {
  const sessionId = sanitizeSessionId(req.params.sessionId);
  let entry = sessions.get(sessionId);
  if (!entry) {
    entry = await startSession(sessionId);
  }
  res.json({
    sessionId,
    provider: 'BAILEYS_WORKER',
    status: entry.status,
    connectedPhone: entry.connectedPhone,
    qrDataUrl: entry.qrDataUrl
  });
});

app.post('/sessions/:sessionId/connect', requireWorkerAuth, async (req, res) => {
  const sessionId = sanitizeSessionId(req.params.sessionId);
  const entry = await startSession(sessionId);
  res.json({
    sessionId,
    provider: 'BAILEYS_WORKER',
    status: entry.status,
    connectedPhone: entry.connectedPhone,
    qrDataUrl: entry.qrDataUrl
  });
});

app.post('/sessions/:sessionId/send', requireWorkerAuth, async (req, res) => {
  const sessionId = sanitizeSessionId(req.params.sessionId);
  const entry = sessions.get(sessionId);
  if (!entry || entry.status !== 'CONNECTED' || !entry.sock) {
    return res.status(400).json({ error: `Session ${sessionId} is not connected. Scan QR first.` });
  }
  if (!checkRateLimit(sessionId)) {
    return res.status(429).json({ error: `Rate limit exceeded for session ${sessionId}.` });
  }
  const { phone, message } = req.body || {};
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  if (!digits || !message) {
    return res.status(400).json({ error: 'phone and message are required.' });
  }
  const sent = await entry.sock.sendMessage(`${digits}@s.whatsapp.net`, { text: String(message) });
  res.json({
    ok: true,
    provider: 'BAILEYS_WORKER',
    sessionId,
    to: digits,
    messageId: sent?.key?.id || `baileys_${Date.now()}`
  });
});

app.post('/sessions/:sessionId/logout', requireWorkerAuth, async (req, res) => {
  const sessionId = sanitizeSessionId(req.params.sessionId);
  const entry = sessions.get(sessionId);
  if (entry?.sock) {
    try { await entry.sock.logout(); } catch {}
  }
  sessions.delete(sessionId);
  fs.rmSync(path.join(process.cwd(), 'wa_auth_sessions', sessionId), { recursive: true, force: true });
  res.json({ ok: true, sessionId, status: 'DISCONNECTED' });
});

// Legacy aliases -> saas_master
app.get('/status', requireWorkerAuth, (req, res) => res.redirect('/sessions/saas_master/status'));
app.post('/send', requireWorkerAuth, (req, res) => res.redirect(307, '/sessions/saas_master/send'));

const PORT = process.env.PORT || 3005;
app.listen(PORT, () => {
  console.log(`DukaanZaar Multi-Session WhatsApp Worker running on http://localhost:${PORT}`);
  startSession('saas_master').catch((err) => console.error('WA init error:', err));
});

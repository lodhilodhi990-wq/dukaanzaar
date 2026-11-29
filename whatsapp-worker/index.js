import express from 'express';
import cors from 'cors';
import QRCode from 'qrcode';
import fs from 'fs';
import path from 'path';
import makeWASocket, { useMultiFileAuthState, DisconnectReason } from '@whiskeysockets/baileys';

const app = express();
app.use(cors());
app.use(express.json());

// Multi-tenant session registry:
// - "saas_master" -> SaaS Admin WhatsApp (Rent reminders & Lifetime inquiries)
// - "SHOP-101", "SHOP-102", etc. -> Individual Shop WhatsApp (Customer Udhaar & Supplier orders)
const sessions = new Map();

function sanitizeSessionId(rawId) {
  return String(rawId || 'saas_master').replace(/[^a-zA-Z0-9_-]/g, '_');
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
    connectedPhone: null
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
      entry.connectedPhone = sock.user?.id?.split(':')[0] || 'Linked';
      console.log(`[${sessionId}] WhatsApp Connected: +${entry.connectedPhone}`);
    }
    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode;
      entry.status = 'DISCONNECTED';
      entry.qrDataUrl = null;
      entry.connectedPhone = null;
      if (code !== DisconnectReason.loggedOut) {
        setTimeout(() => startSession(sessionId), 3000);
      }
    }
  });

  // Auto-reply on saas_master for Lifetime & Pricing inquiries
  sock.ev.on('messages.upsert', async ({ messages }) => {
    if (sessionId !== 'saas_master') return;
    for (const msg of messages) {
      if (!msg.message || msg.key.fromMe) continue;
      const text = (msg.message.conversation || msg.message.extendedTextMessage?.text || '').toLowerCase();
      if (!text) continue;
      if (text.includes('lifetime') || text.includes('price') || text.includes('rent') || text.includes('dukaanzaar')) {
        await sock.sendMessage(msg.key.remoteJid, {
          text: 'Assalam-o-Alaikum! DukaanZaar POS plans: Monthly Rent Rs. 2,500 | Yearly Rs. 24,000 | Lifetime License ke liye hamari team aap se yahan baat karegi.'
        });
      }
    }
  });

  return entry;
}

app.get('/sessions/:sessionId/status', async (req, res) => {
  const sessionId = sanitizeSessionId(req.params.sessionId);
  let entry = sessions.get(sessionId);
  if (!entry) {
    entry = await startSession(sessionId);
  }
  res.json({
    sessionId,
    status: entry.status,
    connectedPhone: entry.connectedPhone,
    qrDataUrl: entry.qrDataUrl
  });
});

app.post('/sessions/:sessionId/connect', async (req, res) => {
  const sessionId = sanitizeSessionId(req.params.sessionId);
  const entry = await startSession(sessionId);
  res.json({
    sessionId,
    status: entry.status,
    connectedPhone: entry.connectedPhone,
    qrDataUrl: entry.qrDataUrl
  });
});

app.post('/sessions/:sessionId/send', async (req, res) => {
  const sessionId = sanitizeSessionId(req.params.sessionId);
  const entry = sessions.get(sessionId);
  if (!entry || entry.status !== 'CONNECTED' || !entry.sock) {
    return res.status(400).json({ error: `Session ${sessionId} is not connected. Scan QR first.` });
  }
  const { phone, message } = req.body || {};
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  if (!digits || !message) {
    return res.status(400).json({ error: 'phone and message are required.' });
  }
  await entry.sock.sendMessage(`${digits}@s.whatsapp.net`, { text: String(message) });
  res.json({ ok: true, sessionId, to: digits });
});

app.post('/sessions/:sessionId/logout', async (req, res) => {
  const sessionId = sanitizeSessionId(req.params.sessionId);
  const entry = sessions.get(sessionId);
  if (entry?.sock) {
    try { await entry.sock.logout(); } catch {}
  }
  sessions.delete(sessionId);
  fs.rmSync(path.join(process.cwd(), 'wa_auth_sessions', sessionId), { recursive: true, force: true });
  res.json({ ok: true, sessionId, status: 'DISCONNECTED' });
});

// Legacy/default aliases -> saas_master
app.get('/status', (req, res) => res.redirect('/sessions/saas_master/status'));
app.post('/send', (req, res) => res.redirect(307, '/sessions/saas_master/send'));

const PORT = process.env.PORT || 3005;
app.listen(PORT, () => {
  console.log(`DukaanZaar Multi-Session WhatsApp Worker running on http://localhost:${PORT}`);
  startSession('saas_master').catch((err) => console.error('WA init error:', err));
});

import { requireApiAuth } from '../../../lib/auth.js';
import { applyAdminCors } from '../../../lib/cors.js';

export default async function handler(req, res) {
  if (applyAdminCors(req, res)) return;

  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = req.query.tenantId
    ? String(req.query.tenantId)
    : authCtx.tenantId || 'saas_master';

  const workerUrl = process.env.WHATSAPP_WORKER_URL || 'http://localhost:3005';
  const workerSecret = process.env.WHATSAPP_WORKER_SECRET || '';

  try {
    const base = workerUrl.replace(/\/+$/, '');
    const action = req.method === 'POST' ? 'connect' : 'status';

    const resp = await fetch(`${base}/sessions/${encodeURIComponent(tenantId)}/${action}`, {
      method: req.method === 'POST' ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(workerSecret ? { 'x-worker-secret': workerSecret } : {})
      }
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return res.status(resp.status).json({
        ok: false,
        tenantId,
        status: 'UNAVAILABLE',
        error: data.error || 'WhatsApp worker server not responding.'
      });
    }

    return res.status(200).json({
      ok: true,
      tenantId,
      status: data.status || 'DISCONNECTED',
      connectedPhone: data.connectedPhone || null,
      qrDataUrl: data.qrDataUrl || null,
      provider: 'BAILEYS_MULTI_TENANT_WORKER'
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      tenantId,
      status: 'OFFLINE',
      error: err.message || 'Failed to connect to WhatsApp worker.'
    });
  }
}

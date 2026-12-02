import path from 'path';
import { getServiceRoleClient } from '../../../lib/supabase.js';
import { requireApiAuth } from '../../../lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ message: 'Method Not Allowed' });

  const authCtx = await requireApiAuth(req, res, { allowedRoles: ['OWNER', 'MANAGER', 'SUPER_ADMIN'] });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  if (!tenantId) {
    return res.status(400).json({ message: 'Missing tenant scope for media upload' });
  }

  const rawName = String(req.headers['x-file-name'] || req.body?.fileName || 'product.jpg');
  const safeName = path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, '_');
  const folder = String(req.body?.folder || 'products').replace(/[^a-zA-Z0-9_-]/g, '');
  const filePath = `tenant/${tenantId}/${folder}/${Date.now()}_${safeName}`;

  try {
    const supabase = getServiceRoleClient();
    const { data, error } = await supabase.storage
      .from('tenant-media')
      .createSignedUploadUrl(filePath);

    if (error) {
      return res.status(502).json({ error: `Supabase Storage upload URL error: ${error.message}` });
    }

    return res.status(200).json({
      status: 'success',
      tenantId,
      filePath,
      signedUrl: data.signedUrl,
      token: data.token
    });
  } catch (e) {
    return res.status(503).json({ error: e.message || 'Storage upload configuration unavailable' });
  }
}

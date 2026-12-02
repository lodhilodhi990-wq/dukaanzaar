import { getServiceRoleClient } from '../../../lib/supabase.js';
import { requireApiAuth } from '../../../lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ message: 'Method Not Allowed' });

  const authCtx = await requireApiAuth(req, res, { allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN'] });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  const filePath = String(req.query.path || '');

  if (!tenantId || !filePath) {
    return res.status(400).json({ message: 'Missing tenantId or filePath' });
  }

  // Enforce strict tenant isolation and prevent path traversal
  const expectedPrefix = `tenant/${tenantId}/`;
  if (!filePath.startsWith(expectedPrefix) || filePath.includes('..')) {
    return res.status(403).json({
      status: 'error',
      message: `403 Forbidden: Tenant '${tenantId}' is unauthorized to access media at path '${filePath}'`
    });
  }

  try {
    const supabase = getServiceRoleClient();
    const { data, error } = await supabase.storage
      .from('tenant-media')
      .createSignedUrl(filePath, 300);

    if (error) {
      return res.status(502).json({ error: `Supabase Storage download error: ${error.message}` });
    }

    return res.status(200).json({
      status: 'success',
      tenantId,
      filePath,
      downloadUrl: data.signedUrl,
      expiresInSeconds: 300
    });
  } catch (e) {
    return res.status(503).json({ error: e.message || 'Media retrieval configuration unavailable' });
  }
}

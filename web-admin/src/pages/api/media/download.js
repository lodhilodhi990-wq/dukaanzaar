import { getServiceRoleClient } from '../../../lib/supabase';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ message: 'Method Not Allowed' });

  const tenantId = req.headers['x-tenant-id'];
  const filePath = req.query.path;

  if (!tenantId || !filePath) {
    return res.status(400).json({ message: 'Missing tenantId or filePath' });
  }

  // Enforce Tenant Isolation: File path must start with tenant/{tenantId}/
  const expectedPrefix = `tenant/${tenantId}/`;
  if (!filePath.startsWith(expectedPrefix)) {
    return res.status(403).json({
      status: 'error',
      message: `403 Forbidden: Tenant '${tenantId}' is unauthorized to access media at path '${filePath}'`
    });
  }

  try {
    const supabase = getServiceRoleClient();
    const mockSignedDownloadUrl = `https://hvunwxasinqntbmxlbmy.supabase.co/storage/v1/object/sign/tenant-media/${filePath}?token=download-signed-token`;

    return res.status(200).json({
      status: 'success',
      tenantId,
      filePath,
      downloadUrl: mockSignedDownloadUrl
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Media retrieval failed' });
  }
}

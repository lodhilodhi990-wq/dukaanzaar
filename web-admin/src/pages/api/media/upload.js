import { getServiceRoleClient } from '../../../lib/supabase';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ message: 'Method Not Allowed' });

  const tenantId = req.headers['x-tenant-id'];
  const fileName = req.headers['x-file-name'] || 'document.pdf';

  if (!tenantId) {
    return res.status(400).json({ message: 'Missing x-tenant-id header' });
  }

  const filePath = `tenant/${tenantId}/files/${fileName}`;

  try {
    const supabase = getServiceRoleClient();

    // In staging environment without active bucket, mock upload response
    const mockSignedUrl = `https://hvunwxasinqntbmxlbmy.supabase.co/storage/v1/object/sign/tenant-media/${filePath}?token=staging-token`;

    return res.status(200).json({
      status: 'success',
      tenantId,
      filePath,
      signedUrl: mockSignedUrl
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: 'Storage upload failed' });
  }
}

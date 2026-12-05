import { withTenantContext, handleApiError } from '../../../lib/prisma.js';
import { requireApiAuth } from '../../../lib/auth.js';
import { recognizeProductFromPhoto } from '../../../lib/aiEngine.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantId = authCtx.tenantId;
  if (!tenantId) return res.status(400).json({ error: 'Missing tenantId' });

  const { hints = '', extractedText = '', filename = '', imageBase64 = '' } = req.body || {};

  try {
    const out = await withTenantContext(tenantId, async (tx) => {
      const [tenant, products] = await Promise.all([
        tx.tenant.findUnique({ where: { id: tenantId } }),
        tx.product.findMany({ where: { tenantId, archived: false }, include: { variants: { where: { archived: false } } }, take: 800 })
      ]);

      const recognition = await recognizeProductFromPhoto({
        hints,
        extractedText,
        filename,
        imageBase64,
        businessTypeId: tenant?.businessTypeId,
        enabledModules: Array.isArray(tenant?.enabledModules) ? tenant.enabledModules : [],
        tenantProducts: products
      });

      const proposal = await tx.aiProposal.create({
        data: {
          tenantId,
          userId: authCtx.userId || null,
          source: 'PHOTO',
          provider: recognition.provider,
          promptText: recognition.recognizedQuery || filename || 'Photo Scan',
          intent: 'PHOTO_RECOGNIZE',
          proposalJson: recognition,
          status: 'PENDING'
        }
      });

      return { proposalId: proposal.id, ...recognition };
    });

    return res.status(200).json(out);
  } catch (e) {
    return handleApiError(res, e, 'Photo recognition failed');
  }
}

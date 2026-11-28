import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';

const prisma = new PrismaClient();
const SECRET_KEY = process.env.RECEIPT_TOKEN_SECRET || 'dukaanzaar_receipt_signing_secret_2026';
const PUBLIC_ORIGIN = process.env.PUBLIC_ORIGIN || 'http://localhost:3000';

function generateServerSignedToken(saleId, expiresAt) {
  const data = `${saleId}:${expiresAt}`;
  const hmac = crypto
    .createHmac('sha256', SECRET_KEY)
    .update(data)
    .digest('hex')
    .substring(0, 16);
  return `${saleId}_${expiresAt}_${hmac}`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ message: 'Method Not Allowed' });

  const opId = req.headers['x-operation-id'];
  const eventType = req.headers['x-event-type'];
  const payload = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const tenantId = req.headers['x-tenant-id'] || 'T-001';
  const branchId = req.headers['x-branch-id'];

  if (!opId || !eventType) return res.status(400).json({ message: 'Missing headers' });

  try {
    const existingEvent = await prisma.outboxEvent.findUnique({
      where: { operationId: opId }
    });

    if (existingEvent) {
      if (JSON.stringify(existingEvent.payload) !== JSON.stringify(payload)) {
        return res.status(409).json({ message: 'Conflict: Changed payload under the same operation ID.' });
      }
      const existingUrl = existingEvent.payload && existingEvent.payload.public_bill_url ? existingEvent.payload.public_bill_url : null;
      return res.status(200).json({
        status: 'success',
        operation_id: opId,
        message: 'Already processed',
        public_bill_url: existingUrl
      });
    }

    // Generate authenticated server-side QR receipt token
    let publicBillUrl = null;
    if (eventType === 'SALE' && payload && payload.sale_id) {
      const expiresAt = Date.now() + 7 * 24 * 3600 * 1000; // 7 days
      const token = generateServerSignedToken(payload.sale_id, expiresAt);
      publicBillUrl = `${PUBLIC_ORIGIN}/bill/${payload.sale_id}?token=${token}`;
      payload.public_bill_url = publicBillUrl;
    }

    await prisma.outboxEvent.create({
      data: {
        operationId: opId,
        tenantId,
        branchId,
        eventType,
        payload
      }
    });

    res.status(200).json({
      status: 'success',
      operation_id: opId,
      public_bill_url: publicBillUrl
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Internal server error' });
  }
}

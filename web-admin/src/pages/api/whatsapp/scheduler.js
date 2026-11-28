import crypto from 'crypto';

const jobAuditLogs = [];
const processedDedupeKeys = new Set();

export default async function handler(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json({
      status: 'active',
      supported_jobs: ['SAAS_RENT_REMINDER', 'CUSTOMER_UDHAAR_REMINDER'],
      recent_audit_logs: jobAuditLogs.slice(-20)
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method Not Allowed' });
  }

  const {
    jobType,
    tenantId,
    recipient,
    amountDue,
    dueDate,
    isPaid,
    optInStatus,
    customerName,
    shopName
  } = req.body || {};

  if (!jobType || !tenantId || !recipient) {
    return res.status(400).json({ error: 'Missing required job parameters (jobType, tenantId, recipient)' });
  }

  // 1. Consent / Opt-Out check
  if (optInStatus === false) {
    const log = {
      tenantId,
      jobType,
      recipient,
      status: 'SKIPPED_OPT_OUT',
      reason: 'Recipient has opted out of WhatsApp reminders.',
      timestamp: new Date().toISOString()
    };
    jobAuditLogs.push(log);
    return res.status(200).json(log);
  }

  // 2. Settlement / Exemption check
  if (isPaid === true || amountDue <= 0) {
    const log = {
      tenantId,
      jobType,
      recipient,
      status: 'SKIPPED_PAID',
      reason: 'Account is settled or zero balance.',
      timestamp: new Date().toISOString()
    };
    jobAuditLogs.push(log);
    return res.status(200).json(log);
  }

  // 3. Deduplication check
  const dedupeKey = `${tenantId}:${jobType}:${recipient}:${dueDate || 'current'}`;
  if (processedDedupeKeys.has(dedupeKey)) {
    const log = {
      tenantId,
      jobType,
      recipient,
      dedupeKey,
      status: 'DUPLICATE_SKIPPED',
      reason: 'Reminder already triggered for this billing period.',
      timestamp: new Date().toISOString()
    };
    jobAuditLogs.push(log);
    return res.status(200).json(log);
  }

  // 4. Send Message via Provider (Sandbox / Mocked)
  processedDedupeKeys.add(dedupeKey);
  const messageId = `wamid.HBgM${crypto.randomBytes(8).toString('hex')}`;
  
  let templateBody = '';
  if (jobType === 'SAAS_RENT_REMINDER') {
    templateBody = `Assalam-o-Alaikum! DukaanZaar POS SaaS subscription for ${shopName || 'your shop'} is due on ${dueDate || 'upcoming date'}. Amount: Rs. ${(amountDue / 100).toFixed(2)}. Please renew to avoid service interruption.`;
  } else if (jobType === 'CUSTOMER_UDHAAR_REMINDER') {
    templateBody = `Mohtaram ${customerName || 'Grahak'}, aapka ${shopName || 'dukaan'} par Udhaar wajibul ada hai: Rs. ${(amountDue / 100).toFixed(2)}. Meherbani farma kar adaigi farmain. Shukriya!`;
  }

  const result = {
    tenantId,
    jobType,
    recipient,
    messageId,
    status: 'SENT',
    deliveryState: 'DELIVERED',
    templateBody,
    dedupeKey,
    timestamp: new Date().toISOString()
  };

  jobAuditLogs.push(result);
  return res.status(200).json(result);
}

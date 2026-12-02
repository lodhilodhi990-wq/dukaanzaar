import { requireApiAuth } from '../../../lib/auth.js';
import { prisma } from '../../../lib/prisma.js';

const aiBuckets = new Map();
const MAX_AI_REQUESTS_PER_MIN = 40;

export function parseRomanUrduIntent(text) {
  if (!text || typeof text !== 'string' || !text.trim()) {
    return { intent: 'UNKNOWN', requiresConfirmation: false, items: [] };
  }
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();

  if (lower.includes('stock') && (lower.includes('kitna') || lower.includes('batao') || lower.includes('check'))) {
    return { intent: 'STOCK_QUERY', requiresConfirmation: false, items: [] };
  }
  if (lower.includes('profit') || lower.includes('hisaab') || lower.includes('kamai')) {
    return { intent: 'PROFIT_QUERY', requiresConfirmation: false, items: [] };
  }

  const exp1 = trimmed.match(/^(\d+(?:\.\d+)?)\s*(?:ka|ki)?\s*expense(?:\s+(.+))?$/i);
  if (exp1) {
    return {
      intent: 'EXPENSE',
      amountPaisa: Math.round(Number(exp1[1]) * 100),
      note: (exp1[2] || 'General Expense').trim(),
      requiresConfirmation: true
    };
  }

  const udhaar = trimmed.match(/^(.+?)\s+ko\s+(\d+(?:\.\d+)?)\s*(?:ka|rupay)?\s*udhaar$/i);
  if (udhaar) {
    return {
      intent: 'UDHAAR',
      partyName: udhaar[1].trim(),
      amountPaisa: Math.round(Number(udhaar[2]) * 100),
      requiresConfirmation: true
    };
  }

  const pay = trimmed.match(/^(\d+(?:\.\d+)?)\s+(easypaisa|jazzcash|cash|bank)$/i);
  if (pay) {
    return {
      intent: 'PAYMENT',
      amountPaisa: Math.round(Number(pay[1]) * 100),
      paymentMethod: pay[2].toUpperCase(),
      requiresConfirmation: true
    };
  }

  const sell = trimmed.match(/^(.+?)\s+sell\s+(\d+(?:\.\d+)?)$/i);
  if (sell) {
    let itemPart = sell[1].trim();
    const amountPaisa = Math.round(Number(sell[2]) * 100);
    let quantity = 1;
    const qtyMatch = itemPart.match(/^(.+?)\s+(\d+)$/);
    if (qtyMatch) {
      itemPart = qtyMatch[1].trim();
      quantity = Math.max(1, Number(qtyMatch[2]));
    }
    return {
      intent: 'SALE',
      items: [{ searchTerm: itemPart, quantity, basis: 1 }],
      amountPaisa,
      requiresConfirmation: true
    };
  }

  return {
    intent: 'SALE',
    items: [{ searchTerm: trimmed, quantity: 1, basis: 1 }],
    requiresConfirmation: true
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const authCtx = await requireApiAuth(req, res, {
    allowedRoles: ['OWNER', 'MANAGER', 'CASHIER', 'SUPER_ADMIN']
  });
  if (!authCtx) return;

  const tenantKey = authCtx.tenantId || authCtx.claims.sub;
  const now = Date.now();
  const recent = (aiBuckets.get(tenantKey) || []).filter((t) => t > now - 60_000);
  if (recent.length >= MAX_AI_REQUESTS_PER_MIN) {
    return res.status(429).json({ error: 'AI assistant rate limit exceeded. Please wait a minute.' });
  }
  recent.push(now);
  aiBuckets.set(tenantKey, recent);

  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Command text is required.' });

  const parsed = parseRomanUrduIntent(text);

  // Enrich with candidate products strictly scoped to this tenant (never executes mutation)
  let candidateProducts = [];
  if (parsed.intent === 'SALE' && parsed.items?.[0]?.searchTerm && authCtx.tenantId) {
    try {
      candidateProducts = await prisma.product.findMany({
        where: {
          tenantId: authCtx.tenantId,
          archived: false,
          name: { contains: parsed.items[0].searchTerm, mode: 'insensitive' }
        },
        include: { variants: { where: { archived: false } } },
        take: 5
      });
    } catch {
      candidateProducts = [];
    }
  }

  return res.status(200).json({
    ok: true,
    provider: process.env.OPENAI_API_KEY ? 'CONFIGURED_HYBRID' : 'LOCAL_ROMAN_URDU_PARSER',
    requiresConfirmation: parsed.requiresConfirmation,
    parsed,
    candidateProducts
  });
}

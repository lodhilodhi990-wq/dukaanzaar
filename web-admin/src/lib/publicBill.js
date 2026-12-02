import { prisma } from './prisma.js';
import { verifyReceiptToken } from './receiptToken.js';

/**
 * Loads and validates a signed digital receipt, enforcing HMAC signature,
 * expiration window, and merchant receipt revocation.
 */
export async function loadPublicBill(id, token) {
  const tokenResult = verifyReceiptToken(id, token);
  if (!tokenResult.valid) {
    return { props: { error: tokenResult.error } };
  }

  try {
    const sale = await prisma.sale.findUnique({
      where: { id: String(id) },
      include: { tenant: true, items: true }
    });

    if (!sale) {
      return { props: { error: 'Receipt Not Found: No matching sale exists.' } };
    }

    if (sale.revoked) {
      return {
        props: { error: 'Receipt Link Revoked: Access to this digital receipt has been revoked by the merchant.' }
      };
    }

    return {
      props: {
        bill: {
          saleId: sale.localSaleId ? `#${sale.localSaleId}` : sale.id,
          shopName: sale.tenant?.name || 'DukaanZaar POS',
          createdAt: sale.createdAt.getTime(),
          total: sale.total,
          items: sale.items.map((i) => ({
            productName: i.productName,
            quantity: i.quantity,
            basis: i.basis,
            amount: i.amount
          }))
        }
      }
    };
  } catch {
    return { props: { error: 'Receipt service temporarily unavailable (database connection required).' } };
  }
}

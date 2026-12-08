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
      include: { tenant: true, branch: true, items: true, tenders: true }
    });

    if (!sale) {
      return { props: { error: 'Receipt Not Found: No matching sale exists.' } };
    }

    if (sale.revoked) {
      return {
        props: { error: 'Receipt Link Revoked: Access to this digital receipt has been revoked by the merchant.' }
      };
    }

    const subtotal = sale.items.reduce((sum, i) => sum + Number(i.amount || 0), 0);
    const discount = Math.max(
      0,
      subtotal + Number(sale.taxAmount || 0) - Number(sale.loyaltyRedeemed || 0) - Number(sale.total || 0)
    );
    let paidAmount = sale.total;
    let changeReturned = 0;
    const cashTender = (sale.tenders || []).find((t) => String(t.reference || '').includes('PAID:'));
    if (cashTender?.reference) {
      const mPaid = String(cashTender.reference).match(/PAID:(\d+)/);
      const mChg = String(cashTender.reference).match(/CHG:(\d+)/);
      if (mPaid) paidAmount = Number(mPaid[1]);
      if (mChg) changeReturned = Number(mChg[1]);
    }

    return {
      props: {
        bill: {
          saleId: sale.localSaleId ? `INV-${sale.localSaleId}` : `INV-${sale.id.slice(0, 8).toUpperCase()}`,
          shopName: sale.tenant?.name || 'DukaanZaar POS',
          shopPhone: sale.branch?.phone || sale.tenant?.whatsapp || '',
          shopAddress: sale.branch?.address || sale.tenant?.city || '',
          currency: sale.tenant?.currency || 'PKR',
          createdAt: sale.createdAt.getTime(),
          subtotal,
          discount,
          taxAmount: sale.taxAmount || 0,
          taxLabel: sale.tenant?.taxLabel || 'GST',
          loyaltyRedeemed: sale.loyaltyRedeemed || 0,
          paidAmount,
          changeReturned,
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

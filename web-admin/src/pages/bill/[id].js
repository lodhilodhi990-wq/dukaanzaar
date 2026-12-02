import { prisma } from '../../lib/prisma.js';
import { verifyReceiptToken } from '../../lib/receiptToken.js';

export default function PublicBillPage({ bill, error }) {
  if (error) {
    return (
      <div style={{ padding: '40px', textAlign: 'center', fontFamily: 'sans-serif' }}>
        <h1 style={{ color: '#d9534f' }}>Bill Access Error</h1>
        <p style={{ fontSize: '18px', color: '#555' }}>{error}</p>
      </div>
    );
  }

  if (!bill) {
    return <div style={{ padding: '40px', fontFamily: 'sans-serif' }}>Receipt not found.</div>;
  }

  return (
    <div style={{ maxWidth: '420px', margin: '40px auto', padding: '24px', border: '1px solid #cbd5e1', borderRadius: '10px', fontFamily: 'monospace', background: '#f8fafc' }}>
      <h2 style={{ textAlign: 'center', marginTop: 0 }}>{bill.shopName}</h2>
      <hr />
      <p><strong>Receipt #:</strong> {bill.saleId}</p>
      <p><strong>Date:</strong> {new Date(bill.createdAt).toLocaleString()}</p>
      <hr />
      <h3>Items:</h3>
      <ul style={{ listStyle: 'none', paddingLeft: 0 }}>
        {bill.items.map((item, idx) => (
          <li key={idx} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span>{item.productName} x {item.quantity}{item.basis === 1000 ? 'g' : ''}</span>
            <span>Rs. {(item.amount / 100).toFixed(2)}</span>
          </li>
        ))}
      </ul>
      <hr />
      <h3 style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>Total:</span>
        <span>Rs. {(bill.total / 100).toFixed(2)}</span>
      </h3>
      <p style={{ fontSize: '11px', textAlign: 'center', color: '#64748b', marginTop: '20px' }}>
        Verified HMAC-signed digital receipt issued by DukaanZaar POS.
      </p>
    </div>
  );
}

export async function getServerSideProps(context) {
  const { id, token } = context.query;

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

import { loadPublicBill } from '../../lib/publicBill.js';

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
  return loadPublicBill(id, token);
}

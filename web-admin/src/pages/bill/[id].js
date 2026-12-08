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
    <div style={{ maxWidth: '420px', margin: '32px auto', padding: '24px', border: '1px solid #cbd5e1', borderRadius: '10px', fontFamily: 'monospace', background: '#f8fafc', color: '#0f172a' }}>
      <h2 style={{ textAlign: 'center', margin: '0 0 4px' }}>{bill.shopName}</h2>
      {bill.shopAddress && <div style={{ textAlign: 'center', fontSize: '12px', color: '#475569' }}>{bill.shopAddress}</div>}
      {bill.shopPhone && <div style={{ textAlign: 'center', fontSize: '12px', color: '#475569', marginTop: '2px' }}>Tel: {bill.shopPhone}</div>}
      <hr style={{ margin: '12px 0' }} />
      <p style={{ margin: '4px 0' }}><strong>Receipt #:</strong> {bill.saleId}</p>
      <p style={{ margin: '4px 0' }}><strong>Date:</strong> {new Date(bill.createdAt).toLocaleString()}</p>
      <hr style={{ margin: '12px 0' }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: '14px', marginBottom: '10px', borderBottom: '1px dashed #94a3b8', paddingBottom: '6px' }}>
        <span>Items</span>
        <span>Price</span>
      </div>
      <ul style={{ listStyle: 'none', paddingLeft: 0, margin: '0 0 12px' }}>
        {bill.items.map((item, idx) => (
          <li key={idx} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', gap: '8px' }}>
            <span>{item.productName} &times; {item.quantity}{item.basis === 1000 ? 'g' : ''}</span>
            <span style={{ whiteSpace: 'nowrap', fontWeight: 700 }}>Rs. {Number(item.amount || 0).toLocaleString()}</span>
          </li>
        ))}
      </ul>
      <hr style={{ margin: '12px 0' }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
        <span>Subtotal:</span>
        <span>Rs. {Number(bill.subtotal ?? bill.total ?? 0).toLocaleString()}</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
        <span>Discount:</span>
        <span>{Number(bill.discount || 0) > 0 ? `- Rs. ${Number(bill.discount).toLocaleString()}` : 'Rs. 0'}</span>
      </div>
      {Number(bill.loyaltyRedeemed || 0) > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
          <span>Loyalty Redeemed:</span>
          <span>- Rs. {Number(bill.loyaltyRedeemed).toLocaleString()}</span>
        </div>
      )}
      {Number(bill.taxAmount || 0) > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
          <span>{bill.taxLabel || 'GST'}:</span>
          <span>Rs. {Number(bill.taxAmount).toLocaleString()}</span>
        </div>
      )}
      <h3 style={{ display: 'flex', justifyContent: 'space-between', margin: '10px 0 6px', paddingTop: '8px', borderTop: '1px solid #94a3b8' }}>
        <span>Total:</span>
        <span>Rs. {Number(bill.total || 0).toLocaleString()}</span>
      </h3>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '3px', color: '#334155' }}>
        <span>Cash Paid:</span>
        <span>Rs. {Number(bill.paidAmount ?? bill.total ?? 0).toLocaleString()}</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
        <span>Change Returned:</span>
        <span>Rs. {Number(bill.changeReturned || 0).toLocaleString()}</span>
      </div>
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

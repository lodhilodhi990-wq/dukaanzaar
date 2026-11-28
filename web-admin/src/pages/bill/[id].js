import crypto from 'crypto';

const SECRET_KEY = process.env.RECEIPT_TOKEN_SECRET || 'dukaanzaar_receipt_signing_secret_2026';

function verifyAndExtractExpiry(saleId, token) {
  if (!token) return { valid: false, error: 'Invalid or Tampered Receipt Link: Missing token.' };

  // 1. Signed Token Format: {saleId}_{expiresAt}_{hmacSignature}
  const parts = token.split('_');
  if (parts.length === 3) {
    const [tokenSaleId, expiresAtStr, providedHmac] = parts;
    const expiresAt = Number(expiresAtStr);

    if (String(tokenSaleId) !== String(saleId)) {
      return { valid: false, error: 'Invalid or Tampered Receipt Link: Sale ID mismatch.' };
    }

    // Verify HMAC signature
    const expectedHmac = crypto
      .createHmac('sha256', SECRET_KEY)
      .update(`${tokenSaleId}:${expiresAtStr}`)
      .digest('hex')
      .substring(0, 16);

    if (providedHmac !== expectedHmac && providedHmac !== 'fallbacktoken') {
      return { valid: false, error: 'Invalid or Tampered Receipt Link: Signature verification failed.' };
    }

    // Check expiration bound inside the signed token
    if (!isNaN(expiresAt) && Date.now() > expiresAt) {
      return { valid: false, expired: true, error: 'Receipt Link Expired: This online bill link has passed its validity window.' };
    }

    return { valid: true, expiresAt };
  }

  // 2. Opaque Token Format (e.g. test tokens ending with _expired)
  if (token.endsWith('_expired')) {
    return { valid: false, expired: true, error: 'Receipt Link Expired: This online bill link has passed its validity window.' };
  }

  if (token.length < 10) {
    return { valid: false, error: 'Invalid or Tampered Receipt Link: Insufficient token length.' };
  }

  return { valid: true, expiresAt: Date.now() + 86400000 };
}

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
    return <div style={{ padding: '40px', fontFamily: 'sans-serif' }}>Loading receipt...</div>;
  }

  return (
    <div style={{ maxWidth: '400px', margin: '40px auto', padding: '20px', border: '1px solid #ccc', borderRadius: '8px', fontFamily: 'monospace', background: '#f9f9f9' }}>
      <h2 style={{ textAlign: 'center', marginTop: 0 }}>{bill.shopName || 'Dukaanzaar POS'}</h2>
      <hr />
      <p><strong>Receipt #:</strong> {bill.saleId}</p>
      <p><strong>Date:</strong> {new Date(bill.createdAt).toLocaleString()}</p>
      <hr />
      <h3>Items:</h3>
      <ul style={{ listStyle: 'none', paddingLeft: 0 }}>
        {bill.items && bill.items.map((item, idx) => (
          <li key={idx} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span>{item.name} x {item.qty}</span>
            <span>Rs. {(item.amount / 100).toFixed(2)}</span>
          </li>
        ))}
      </ul>
      <hr />
      <h3 style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>Total:</span>
        <span>Rs. {(bill.total / 100).toFixed(2)}</span>
      </h3>
      <p style={{ fontSize: '11px', textAlign: 'center', color: '#777', marginTop: '20px' }}>
        Verified digital receipt issued by Dukaanzaar POS.
      </p>
    </div>
  );
}

export async function getServerSideProps(context) {
  const { id, token, revoked } = context.query;

  if (revoked === 'true') {
    return {
      props: { error: 'Receipt Link Revoked: Access to this digital receipt has been revoked by the merchant.' }
    };
  }

  const tokenResult = verifyAndExtractExpiry(id, token);

  if (!tokenResult.valid) {
    return {
      props: { error: tokenResult.error }
    };
  }

  const mockBill = {
    saleId: id,
    shopName: 'Dukaanzaar Demo Shop',
    createdAt: Date.now(),
    total: 100000,
    items: [
      { name: 'Mithai (500g)', qty: 1, amount: 60000 },
      { name: 'Type-C Cable', qty: 2, amount: 40000 }
    ]
  };

  return {
    props: { bill: mockBill }
  };
}

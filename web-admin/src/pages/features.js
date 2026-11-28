import Link from 'next/link';

export default function FeaturesPage() {
  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem', maxWidth: '900px', margin: '0 auto', color: '#1a202c' }}>
      <Link href="/" style={{ color: '#0644ce', textDecoration: 'none', fontWeight: 600 }}>← Back to Home</Link>
      <h1 style={{ fontSize: '2.25rem', marginTop: '1rem', color: '#0f172a' }}>Dukaanzaar POS Features</h1>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', marginTop: '2rem' }}>
        <section style={{ padding: '1.5rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
          <h2>💳 Offline Split Tenders & Payments</h2>
          <p>Cash, EasyPaisa, JazzCash, and Udhaar split payment support. Automatically calculates cash change given and records reference IDs for digital wallet transfers.</p>
        </section>

        <section style={{ padding: '1.5rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
          <h2>📱 Thermal Bluetooth Printing & PDF Receipts</h2>
          <p>Support for 58mm and 80mm ESC/POS thermal bluetooth printers. Instant offline PDF generation and native share sheets for WhatsApp customer delivery.</p>
        </section>

        <section style={{ padding: '1.5rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
          <h2>📊 Hisaab & Financial Statements</h2>
          <p>Track gross profit, COGS, expenses, service income, float transfers, and outstanding Udhaar credit balances with exact paisa accuracy.</p>
        </section>

        <section style={{ padding: '1.5rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
          <h2>🔒 Role-Based Owner Security</h2>
          <p>Salted PBKDF2 password hashing for Owner PIN protection. Cashiers are restricted from protected stock edits, returns, or profit views.</p>
        </section>
      </div>
    </div>
  );
}

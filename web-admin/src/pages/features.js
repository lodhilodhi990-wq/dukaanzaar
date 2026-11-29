import Link from 'next/link';
import LandingLayout from '../components/LandingLayout';

export default function FeaturesPage() {
  return (
    <LandingLayout>
      <div style={{ padding: '3rem 1.5rem', maxWidth: '1000px', margin: '0 auto' }}>
        <h1 style={{ fontSize: '2.35rem', fontWeight: 800, margin: '0 0 0.5rem 0', color: '#0f172a' }}>DukaanZaar POS — Complete Feature Suite</h1>
        <p style={{ color: '#475569', fontSize: '1.05rem', marginBottom: '2rem' }}>
          Built from the ground up for Pakistani retail counters, pharmacies, electronics stores, and multi-branch businesses.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem' }}>
          <section style={{ padding: '1.5rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
            <h2 style={{ marginTop: 0, color: '#0644ce' }}>💳 Offline Split Tenders &amp; Udhaar</h2>
            <p style={{ color: '#475569', lineHeight: 1.6 }}>Cash, EasyPaisa, JazzCash, and Customer Udhaar split payment support. Automatically calculates change and enforces per-customer credit limits.</p>
          </section>

          <section style={{ padding: '1.5rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
            <h2 style={{ marginTop: 0, color: '#0644ce' }}>📱 Product QR Labels &amp; Offline Scan</h2>
            <p style={{ color: '#475569', lineHeight: 1.6 }}>Generate unique QR codes for every variant (e.g. Type-C 1m vs 2m), download printable PDF sticker sheets, and scan offline straight to cart.</p>
          </section>

          <section style={{ padding: '1.5rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
            <h2 style={{ marginTop: 0, color: '#0644ce' }}>🖨️ Thermal Bluetooth &amp; PDF Receipts</h2>
            <p style={{ color: '#475569', lineHeight: 1.6 }}>58mm and 80mm ESC/POS thermal Bluetooth printing, branded shop logo snapshots, and instant WhatsApp PDF sharing.</p>
          </section>

          <section style={{ padding: '1.5rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
            <h2 style={{ marginTop: 0, color: '#0644ce' }}>🗣️ Roman Urdu Voice &amp; AI Drafts</h2>
            <p style={{ color: '#475569', lineHeight: 1.6 }}>Convert Roman Urdu billing commands and customer WhatsApp proposals into editable cart items with operator confirmation.</p>
          </section>

          <section style={{ padding: '1.5rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
            <h2 style={{ marginTop: 0, color: '#0644ce' }}>📊 Hisaab, Shift Close &amp; Audit</h2>
            <p style={{ color: '#475569', lineHeight: 1.6 }}>Track gross profit, COGS, expenses, blind stock counts, and daily cash drawer reconciliation with integer paisa accuracy.</p>
          </section>

          <section style={{ padding: '1.5rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
            <h2 style={{ marginTop: 0, color: '#0644ce' }}>🔒 Owner PIN &amp; Staff Roles</h2>
            <p style={{ color: '#475569', lineHeight: 1.6 }}>Salted PBKDF2 Owner PIN protection ensures cashiers cannot modify stock costs, issue unauthorized refunds, or access profit totals.</p>
          </section>
        </div>

        <div style={{ marginTop: '2.5rem', textAlign: 'center' }}>
          <Link href="/download" style={{ display: 'inline-block', padding: '0.9rem 2rem', background: '#0644ce', color: '#fff', borderRadius: '8px', textDecoration: 'none', fontWeight: 700 }}>
            ⬇️ Download Signed Release APK
          </Link>
        </div>
      </div>
    </LandingLayout>
  );
}

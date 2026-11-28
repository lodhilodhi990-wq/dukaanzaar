import Link from 'next/link';

export default function PricingPage() {
  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem', maxWidth: '1050px', margin: '0 auto', color: '#1a202c' }}>
      <Link href="/" style={{ color: '#0644ce', textDecoration: 'none', fontWeight: 600 }}>← Back to Home</Link>
      <h1 style={{ fontSize: '2.25rem', marginTop: '1rem', color: '#0f172a', textAlign: 'center' }}>Dukaanzaar POS Plans & Pricing</h1>
      <p style={{ textAlign: 'center', color: '#475569', marginBottom: '2rem' }}>
        Choose Monthly Rent, Yearly Savings, or One-Time Lifetime License for your shop.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem' }}>
        <div style={{ padding: '2rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
          <h2 style={{ marginTop: 0, color: '#0f172a' }}>Monthly Rent</h2>
          <p style={{ fontSize: '2rem', fontWeight: 'bold', color: '#0644ce', margin: '0.5rem 0' }}>Rs. 2,500 <span style={{ fontSize: '0.95rem', color: '#64748b' }}>/ month</span></p>
          <ul style={{ paddingLeft: '1.2rem', color: '#475569', lineHeight: '1.8' }}>
            <li>Offline Android POS & Billing</li>
            <li>Cloud Backup & Multi-Branch Sync (2 Branches)</li>
            <li>58mm / 80mm Bluetooth Thermal Printing</li>
            <li>QR Product Labels & WhatsApp Alerts</li>
          </ul>
          <Link href="/download" style={{ display: 'block', textAlign: 'center', marginTop: '1.5rem', padding: '0.75rem', background: '#f1f5f9', color: '#0f172a', borderRadius: '6px', textDecoration: 'none', fontWeight: 600 }}>
            Install Android App
          </Link>
        </div>

        <div style={{ padding: '2rem', background: '#fff', border: '2px solid #0644ce', borderRadius: '12px', position: 'relative' }}>
          <span style={{ position: 'absolute', top: '-12px', right: '20px', background: '#0644ce', color: '#fff', padding: '2px 10px', borderRadius: '12px', fontSize: '0.8rem', fontWeight: 'bold' }}>MOST POPULAR</span>
          <h2 style={{ marginTop: 0, color: '#0644ce' }}>Yearly Plan</h2>
          <p style={{ fontSize: '2rem', fontWeight: 'bold', color: '#0644ce', margin: '0.5rem 0' }}>Rs. 24,000 <span style={{ fontSize: '0.95rem', color: '#64748b' }}>/ year</span></p>
          <ul style={{ paddingLeft: '1.2rem', color: '#475569', lineHeight: '1.8' }}>
            <li>All Monthly Features + 2 Months Free</li>
            <li>Up to 5 Branches & 10 POS Devices</li>
            <li>Roman Urdu Voice Billing Proposals</li>
            <li>All 7 Business Modes (Tech, Kiryana, Medical, etc.)</li>
          </ul>
          <Link href="/download" style={{ display: 'block', textAlign: 'center', marginTop: '1.5rem', padding: '0.75rem', background: '#0644ce', color: '#fff', borderRadius: '6px', textDecoration: 'none', fontWeight: 700 }}>
            Download & Get Started
          </Link>
        </div>

        <div style={{ padding: '2rem', background: '#fff', border: '1px solid #16a34a', borderRadius: '12px' }}>
          <h2 style={{ marginTop: 0, color: '#166534' }}>Lifetime License</h2>
          <p style={{ fontSize: '2rem', fontWeight: 'bold', color: '#16a34a', margin: '0.5rem 0' }}>Rs. 65,000 <span style={{ fontSize: '0.95rem', color: '#64748b' }}>/ one-time</span></p>
          <ul style={{ paddingLeft: '1.2rem', color: '#475569', lineHeight: '1.8' }}>
            <li>Zero Monthly Renewal Fees Forever</li>
            <li>Up to 15 Branches & 30 POS Devices</li>
            <li>Custom Shop Logo & Branded Receipts</li>
            <li>Priority Onboarding & Setup Support</li>
          </ul>
          <Link href="/download" style={{ display: 'block', textAlign: 'center', marginTop: '1.5rem', padding: '0.75rem', background: '#16a34a', color: '#fff', borderRadius: '6px', textDecoration: 'none', fontWeight: 700 }}>
            Install Android App
          </Link>
        </div>
      </div>
    </div>
  );
}

import Link from 'next/link';

export default function PricingPage() {
  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem', maxWidth: '900px', margin: '0 auto', color: '#1a202c' }}>
      <Link href="/" style={{ color: '#0644ce', textDecoration: 'none', fontWeight: 600 }}>← Back to Home</Link>
      <h1 style={{ fontSize: '2.25rem', marginTop: '1rem', color: '#0f172a', textAlign: 'center' }}>Subscription Plans</h1>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '2rem', marginTop: '2rem' }}>
        <div style={{ padding: '2rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', textAlign: 'center' }}>
          <h2>Free Pilot Plan</h2>
          <p style={{ fontSize: '2rem', fontWeight: 'bold', color: '#0644ce' }}>Rs. 0 / mo</p>
          <p>Full offline billing for single counter shops with local storage and PDF receipts.</p>
        </div>

        <div style={{ padding: '2rem', background: '#fff', border: '2px solid #0644ce', borderRadius: '12px', textAlign: 'center', position: 'relative' }}>
          <span style={{ position: 'absolute', top: '-12px', right: '20px', background: '#0644ce', color: '#fff', padding: '2px 10px', borderRadius: '12px', fontSize: '0.8rem', fontWeight: 'bold' }}>POPULAR</span>
          <h2>Pro SaaS Plan</h2>
          <p style={{ fontSize: '2rem', fontWeight: 'bold', color: '#0644ce' }}>Contact Sales</p>
          <p>Multi-branch sync, cloud backups, stock transfers, and web merchant dashboard.</p>
        </div>
      </div>
    </div>
  );
}

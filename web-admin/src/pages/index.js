import Link from 'next/link';

export default function LandingPage() {
  return (
    <div style={{ fontFamily: 'system-ui, -apple-system, sans-serif', color: '#1a202c', margin: 0, padding: 0, backgroundColor: '#f8fafc' }}>
      {/* Header / Navbar */}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 2rem', backgroundColor: '#ffffff', borderBottom: '1px solid #e2e8f0' }}>
        <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#0644ce' }}>Dukaanzaar POS</div>
        <nav style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
          <Link href="/features" style={{ textDecoration: 'none', color: '#4a5568', fontWeight: 500 }}>Features</Link>
          <Link href="/businesses" style={{ textDecoration: 'none', color: '#4a5568', fontWeight: 500 }}>Businesses</Link>
          <Link href="/screenshots" style={{ textDecoration: 'none', color: '#4a5568', fontWeight: 500 }}>Screenshots</Link>
          <Link href="/pricing" style={{ textDecoration: 'none', color: '#4a5568', fontWeight: 500 }}>Pricing</Link>
          <Link href="/merchant" style={{ textDecoration: 'none', color: '#0644ce', fontWeight: 600 }}>Merchant Panel</Link>
          <Link href="/download" style={{ padding: '0.5rem 1rem', backgroundColor: '#0644ce', color: '#ffffff', borderRadius: '0.375rem', textDecoration: 'none', fontWeight: 600 }}>Download App</Link>
        </nav>
      </header>

      {/* Hero Section */}
      <section style={{ padding: '4rem 2rem', textAlign: 'center', maxWidth: '1000px', margin: '0 auto' }}>
        <h1 style={{ fontSize: '2.75rem', fontWeight: 800, color: '#0f172a', marginBottom: '1.25rem' }}>
          Pakistan-First Offline POS & Multi-Branch POS Platform
        </h1>
        <p style={{ fontSize: '1.25rem', color: '#475569', marginBottom: '2rem', lineHeight: '1.75' }}>
          Fast, offline-first Android billing with split payments, Roman Urdu speech drafts, weight/gram pricing, customer Udhaar limits, and automatic cloud sync when connected.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem' }}>
          <Link href="/download" style={{ padding: '0.875rem 1.75rem', backgroundColor: '#0644ce', color: '#ffffff', borderRadius: '0.5rem', textDecoration: 'none', fontWeight: 700, fontSize: '1.1rem', boxShadow: '0 4px 6px -1px rgba(6, 68, 206, 0.2)' }}>
            Download Android App (APK)
          </Link>
          <Link href="/merchant" style={{ padding: '0.875rem 1.75rem', backgroundColor: '#ffffff', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: '0.5rem', textDecoration: 'none', fontWeight: 600, fontSize: '1.1rem' }}>
            Open Merchant Portal
          </Link>
        </div>
      </section>

      {/* Benefits Grid */}
      <section style={{ padding: '3rem 2rem', backgroundColor: '#ffffff', borderTop: '1px solid #e2e8f0', borderBottom: '1px solid #e2e8f0' }}>
        <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
          <h2 style={{ textAlign: 'center', fontSize: '2rem', marginBottom: '2.5rem', color: '#0f172a' }}>Built for Pakistani Retail & Services</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '2rem' }}>
            <div style={{ padding: '1.5rem', borderRadius: '0.5rem', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
              <h3 style={{ color: '#0644ce', marginTop: 0 }}>⚡ 100% Offline-First</h3>
              <p style={{ color: '#475569', margin: 0 }}>Checkout, print receipts, and issue refunds completely offline. Automatic WorkManager sync updates cloud when internet restores.</p>
            </div>
            <div style={{ padding: '1.5rem', borderRadius: '0.5rem', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
              <h3 style={{ color: '#0644ce', marginTop: 0 }}>🇵🇰 Integer Paisa & Gram Billing</h3>
              <p style={{ color: '#475569', margin: 0 }}>Exact paisa arithmetic for PKR split payments (Cash, EasyPaisa, JazzCash, Udhaar). Shortcut 250g, 500g, 1kg shortcuts for weighted inventory.</p>
            </div>
            <div style={{ padding: '1.5rem', borderRadius: '0.5rem', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
              <h3 style={{ color: '#0644ce', marginTop: 0 }}>🗣 Roman Urdu Billing Proposals</h3>
              <p style={{ color: '#475569', margin: 0 }}>Type or speak natural phrases like <em>"Aadha kilo mithai aur do Type-C cable"</em> to automatically generate editable proposed cart items.</p>
            </div>
            <div style={{ padding: '1.5rem', borderRadius: '0.5rem', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
              <h3 style={{ color: '#0644ce', marginTop: 0 }}>🏪 Multi-Branch & Business Templates</h3>
              <p style={{ color: '#475569', margin: 0 }}>Customized workflows for Kiryana, Pharmacy (Batches/Expiry), Bakery (Recipes), Restaurant (KOT), Garments (Sizes/Colors), and Wholesale.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer style={{ padding: '2rem', backgroundColor: '#0f172a', color: '#94a3b8', textAlign: 'center', fontSize: '0.9rem' }}>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '1.5rem', marginBottom: '1rem' }}>
          <Link href="/help" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Help & FAQs</Link>
          <Link href="/terms" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Terms of Service</Link>
          <Link href="/privacy" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Privacy Policy</Link>
          <Link href="/admin" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Super Admin</Link>
        </div>
        <p>© 2026 Dukaanzaar POS. All rights reserved. Karachi, Pakistan.</p>
      </footer>
    </div>
  );
}

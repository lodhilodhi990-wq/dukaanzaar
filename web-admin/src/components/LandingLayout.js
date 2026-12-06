import Head from 'next/head';
import Link from 'next/link';
import LandingAiChat from './LandingAiChat';

export default function LandingLayout({
  title = 'DukaanZaar POS — Offline-First Android POS & Multi-Tenant SaaS',
  description = 'Offline-first Android POS billing, split payments, Udhaar ledger, 58/80mm thermal printing, and cloud multi-branch SaaS built for Pakistani retailers by Lodhi Developer.',
  children
}) {
  return (
    <div style={{ fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif', color: '#0f172a', margin: 0, padding: 0, backgroundColor: '#f8fafc', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Head>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
      </Head>
      {/* Top Announcement Bar */}
      <div style={{ background: 'linear-gradient(90deg, #0f172a 0%, #0644ce 100%)', color: '#e2e8f0', textAlign: 'center', padding: '0.45rem 1rem', fontSize: '0.82rem', fontWeight: 600 }}>
        DukaanZaar POS v2.7 Release — 100% Offline-First Android Billing for Pakistan
      </div>

      {/* Sticky Header / Navbar */}
      <header style={{ position: 'sticky', top: 0, zIndex: 40, backgroundColor: 'rgba(255, 255, 255, 0.95)', backdropFilter: 'blur(8px)', borderBottom: '1px solid #e2e8f0' }}>
        <div style={{ maxWidth: '1160px', margin: '0 auto', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', padding: '0.9rem 1.5rem', gap: '1rem' }}>
          <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', textDecoration: 'none' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '9px', background: 'linear-gradient(135deg, #0f172a 0%, #0644ce 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, color: '#38bdf8', fontSize: '1rem' }}>
              DZ
            </div>
            <div>
              <span style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0644ce', letterSpacing: '-0.02em' }}>DukaanZaar</span>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', marginLeft: '5px' }}>POS</span>
            </div>
          </Link>

          <nav style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', alignItems: 'center' }}>
            <Link href="/features" style={{ textDecoration: 'none', color: '#334155', fontWeight: 600, fontSize: '0.95rem' }}>Features</Link>
            <Link href="/businesses" style={{ textDecoration: 'none', color: '#334155', fontWeight: 600, fontSize: '0.95rem' }}>Business Modes</Link>
            <Link href="/screenshots" style={{ textDecoration: 'none', color: '#334155', fontWeight: 600, fontSize: '0.95rem' }}>Screenshots</Link>
            <Link href="/pricing" style={{ textDecoration: 'none', color: '#334155', fontWeight: 600, fontSize: '0.95rem' }}>Pricing</Link>
            <Link href="/help" style={{ textDecoration: 'none', color: '#334155', fontWeight: 600, fontSize: '0.95rem' }}>Help</Link>
            <Link href="/download" style={{ padding: '0.6rem 1.2rem', background: 'linear-gradient(135deg, #0644ce 0%, #1d4ed8 100%)', color: '#ffffff', borderRadius: '8px', textDecoration: 'none', fontWeight: 700, fontSize: '0.92rem', boxShadow: '0 4px 12px rgba(6, 68, 206, 0.25)' }}>
              ⬇️ Download APK
            </Link>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main style={{ flex: 1 }}>{children}</main>

      {/* Footer */}
      <footer style={{ padding: '3rem 1.5rem 2rem', backgroundColor: '#0f172a', color: '#94a3b8', fontSize: '0.9rem' }}>
        <div style={{ maxWidth: '1160px', margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '2rem', marginBottom: '2rem' }}>
          <div>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#ffffff', marginBottom: '0.5rem' }}>DukaanZaar POS</div>
            <p style={{ margin: 0, lineHeight: 1.6, fontSize: '0.85rem' }}>
              Pakistan-first offline Android POS &amp; multi-branch retail management platform built for speed, accuracy, and reliability.
            </p>
          </div>
          <div>
            <div style={{ fontWeight: 700, color: '#ffffff', marginBottom: '0.6rem' }}>Product</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <Link href="/features" style={{ color: '#cbd5e1', textDecoration: 'none' }}>All POS Features</Link>
              <Link href="/businesses" style={{ color: '#cbd5e1', textDecoration: 'none' }}>7 Business Modes</Link>
              <Link href="/pricing" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Plans &amp; Pricing</Link>
              <Link href="/download" style={{ color: '#38bdf8', textDecoration: 'none', fontWeight: 600 }}>Download Android APK</Link>
            </div>
          </div>
          <div>
            <div style={{ fontWeight: 700, color: '#ffffff', marginBottom: '0.6rem' }}>Support &amp; Legal</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <Link href="/screenshots" style={{ color: '#cbd5e1', textDecoration: 'none' }}>App Screenshots</Link>
              <Link href="/help" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Help &amp; FAQs</Link>
              <Link href="/privacy" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Privacy Policy</Link>
              <Link href="/data-safety" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Data Safety</Link>
              <Link href="/delete-account" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Delete Account</Link>
              <Link href="/terms" style={{ color: '#cbd5e1', textDecoration: 'none' }}>Terms of Service</Link>
            </div>
          </div>
        </div>
        <div style={{ borderTop: '1px solid #1e293b', paddingTop: '1.25rem', textAlign: 'center', fontSize: '0.82rem' }}>
          © 2026 DukaanZaar POS · Karachi, Pakistan · All rights reserved.
        </div>
      </footer>
      <LandingAiChat />
    </div>
  );
}

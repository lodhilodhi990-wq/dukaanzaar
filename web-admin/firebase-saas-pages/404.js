import Link from 'next/link';

export default function SaasNotFound() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontFamily: 'system-ui, sans-serif', background: '#0b192c', color: '#e2e8f0', padding: '24px', textAlign: 'center' }}>
      <h1 style={{ margin: '0 0 8px 0', color: '#38bdf8' }}>DukaanZaar Super Admin SaaS Host</h1>
      <p style={{ margin: '0 0 18px 0', color: '#94a3b8' }}>
        This Firebase domain hosts only the Super Admin SaaS Control Panel. Merchant, Supplier, and public landing pages live on Netlify.
      </p>
      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
        <Link href="/" style={{ padding: '10px 18px', background: '#0644ce', color: '#fff', borderRadius: '8px', textDecoration: 'none', fontWeight: 700 }}>
          Open Super Admin SaaS Panel
        </Link>
        <a href="https://dukaanzaar.netlify.app/" style={{ padding: '10px 18px', background: '#1e293b', color: '#cbd5e1', borderRadius: '8px', textDecoration: 'none', fontWeight: 600 }}>
          Go to Public Website & Portals
        </a>
      </div>
    </div>
  );
}

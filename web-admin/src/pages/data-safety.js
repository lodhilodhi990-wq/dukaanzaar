import Link from 'next/link';
import LandingLayout from '../components/LandingLayout';

export default function DataSafetyPage() {
  const rows = [
    { category: 'Account Info', data: 'Name, Email Address, User ID, Shop Name', purpose: 'Account authentication, multi-tenant access control, and SaaS billing', encrypted: 'Yes (TLS 1.3)', deleted: 'Deleted on request (/delete-account)' },
    { category: 'Business & Financial Records', data: 'Product catalog, sales invoices, udhaar ledgers, expenses', purpose: 'Offline-first POS billing and cloud backup across devices', encrypted: 'Yes (TLS 1.3)', deleted: 'Deleted on request (/delete-account)' },
    { category: 'Camera (Optional)', data: 'Live camera frames (processed on-device only)', purpose: 'Scanning product QR codes and barcodes at the counter', encrypted: 'Not uploaded', deleted: 'Never stored' },
    { category: 'Bluetooth / Nearby Devices', data: 'Paired 58mm/80mm thermal printer MAC/device name', purpose: 'Printing receipts and kicking connected cash drawers', encrypted: 'Local device only', deleted: 'Cleared on uninstall' },
    { category: 'Microphone (Optional)', data: 'Voice commands (only when user taps Voice Billing)', purpose: 'Roman Urdu / English voice billing & stock entry', encrypted: 'Yes (TLS 1.3)', deleted: 'Not stored permanently' }
  ];

  return (
    <LandingLayout
      title="Data Safety & App Permissions — DukaanZaar POS"
      description="Google Play Data Safety summary and Android permissions disclosure for DukaanZaar POS (pk.dukaanzaar.pos)."
    >
      <main style={{ maxWidth: 920, margin: '2rem auto', padding: '0 1.25rem 3rem', color: '#0f172a' }}>
        <Link href="/" style={{ color: '#0644ce', textDecoration: 'none', fontWeight: 700, fontSize: '0.9rem' }}>
          ← Back to Home
        </Link>
        <h1 style={{ fontSize: '2rem', fontWeight: 900, marginTop: '0.75rem', marginBottom: '0.5rem' }}>
          Google Play Data Safety &amp; Permissions
        </h1>
        <p style={{ color: '#475569', lineHeight: 1.7 }}>
          DukaanZaar POS (<code>pk.dukaanzaar.pos</code>) does <strong>not sell user data</strong> to third parties or display third-party ads. All cloud synchronization uses HTTPS (TLS 1.3) encryption.
        </p>

        <div style={{ overflowX: 'auto', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, marginTop: '1.25rem' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                <th style={{ padding: '0.85rem' }}>Data / Permission</th>
                <th style={{ padding: '0.85rem' }}>What Is Collected</th>
                <th style={{ padding: '0.85rem' }}>Purpose</th>
                <th style={{ padding: '0.85rem' }}>In-Transit Encryption</th>
                <th style={{ padding: '0.85rem' }}>Deletion</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.category} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '0.85rem', fontWeight: 700 }}>{r.category}</td>
                  <td style={{ padding: '0.85rem', color: '#334155' }}>{r.data}</td>
                  <td style={{ padding: '0.85rem', color: '#334155' }}>{r.purpose}</td>
                  <td style={{ padding: '0.85rem', color: '#166534', fontWeight: 600 }}>{r.encrypted}</td>
                  <td style={{ padding: '0.85rem', color: '#475569' }}>{r.deleted}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ marginTop: '1.5rem', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <Link href="/privacy" style={{ padding: '0.7rem 1.1rem', borderRadius: 8, background: '#0644ce', color: '#fff', textDecoration: 'none', fontWeight: 700 }}>
            Read Privacy Policy
          </Link>
          <Link href="/delete-account" style={{ padding: '0.7rem 1.1rem', borderRadius: 8, border: '1px solid #cbd5e1', color: '#0f172a', textDecoration: 'none', fontWeight: 700 }}>
            Request Account Deletion
          </Link>
        </div>
      </main>
    </LandingLayout>
  );
}

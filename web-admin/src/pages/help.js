import Link from 'next/link';

export default function HelpPage() {
  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem', maxWidth: '800px', margin: '0 auto', color: '#1a202c' }}>
      <Link href="/" style={{ color: '#0644ce', textDecoration: 'none', fontWeight: 600 }}>← Back to Home</Link>
      <h1 style={{ fontSize: '2.25rem', marginTop: '1rem', color: '#0f172a' }}>Help & Frequently Asked Questions</h1>

      <div style={{ marginTop: '2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <div>
          <h3>Q: Does Dukaanzaar require internet to process sales?</h3>
          <p>No. Dukaanzaar is built offline-first. All billing, stock deductions, and receipts work without internet. Data syncs automatically when connected.</p>
        </div>
        <div>
          <h3>Q: How do I pair my thermal Bluetooth printer?</h3>
          <p>Pair the Bluetooth printer in Android System Settings first. Then open Dukaanzaar, go to Printer Settings, choose your device, and select 58mm or 80mm profile.</p>
        </div>
        <div>
          <h3>Q: What if I lose my phone or clear app data?</h3>
          <p>Your local database `dukaanzaar.db` can be backed up using ADB or exported via the settings backup feature. Cloud SaaS users get automatic cloud backups.</p>
        </div>
      </div>
    </div>
  );
}

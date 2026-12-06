import Link from 'next/link';
import LandingLayout from '../components/LandingLayout';

export default function PrivacyPage() {
  return (
    <LandingLayout
      title="Privacy Policy — DukaanZaar POS"
      description="Privacy Policy for DukaanZaar POS Android App (pk.dukaanzaar.pos) and Web POS Portal."
    >
      <main style={{ maxWidth: 860, margin: '2rem auto', padding: '0 1.25rem 3rem', color: '#0f172a', lineHeight: 1.75 }}>
        <Link href="/" style={{ color: '#0644ce', textDecoration: 'none', fontWeight: 700, fontSize: '0.9rem' }}>
          ← Back to Home
        </Link>
        <h1 style={{ fontSize: '2rem', fontWeight: 900, marginTop: '0.75rem', marginBottom: '0.25rem' }}>
          Privacy Policy — DukaanZaar POS
        </h1>
        <p style={{ color: '#64748b', fontSize: '0.9rem', marginTop: 0 }}>
          Effective Date: December 2026 • App Package: <code>pk.dukaanzaar.pos</code>
        </p>

        <section style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '1.5rem', marginTop: '1.25rem' }}>
          <h2>1. Information We Collect</h2>
          <p>
            DukaanZaar POS provides offline-first retail billing, inventory management, and udhaar/khata tracking for shops. When an account is provisioned by a shop administrator or platform administrator, we collect:
          </p>
          <ul>
            <li><strong>Account Information:</strong> Email address, shop name, city/address, and optional phone number used for authentication via Google Firebase Authentication.</li>
            <li><strong>Business &amp; Transaction Data:</strong> Products, stock counts, sales receipts, customer udhaar balances, expenses, and purchase orders stored locally on-device and synchronized over HTTPS with our cloud database.</li>
          </ul>

          <h2>2. Device Permissions Used</h2>
          <ul>
            <li><strong>Camera:</strong> Used solely on-device to scan product barcodes and QR codes at the counter. Camera frames are never uploaded or stored.</li>
            <li><strong>Bluetooth / Nearby Devices:</strong> Used to connect to 58mm/80mm Bluetooth thermal receipt printers and barcode scanners.</li>
            <li><strong>Internet &amp; Network State:</strong> Used to synchronize offline sales, inventory, and digital receipts when internet connectivity is available.</li>
            <li><strong>Microphone (Optional):</strong> Used only when a user actively initiates voice billing or stock entry.</li>
          </ul>

          <h2>3. Data Sharing &amp; Security</h2>
          <p>
            We do <strong>not</strong> sell, rent, or trade your business or personal data to third parties or advertisers. All network communication between the Android app, Web POS, Firebase Authentication, and our PostgreSQL cloud backend is encrypted in transit using HTTPS (TLS). Each shop&apos;s data is strictly isolated per tenant.
          </p>

          <h2>4. Data Retention &amp; Account Deletion</h2>
          <p>
            Your data is retained as long as your shop account remains active. You may request permanent deletion of your account and cloud data at any time via our{' '}
            <Link href="/delete-account" style={{ color: '#0644ce', fontWeight: 700 }}>
              Account &amp; Data Deletion page
            </Link>
            , or review our{' '}
            <Link href="/data-safety" style={{ color: '#0644ce', fontWeight: 700 }}>
              Google Play Data Safety summary
            </Link>
            .
          </p>

          <h2>5. Contact Us</h2>
          <p style={{ marginBottom: 0 }}>
            For privacy questions or data deletion support, contact us at{' '}
            <a href="mailto:umarhayatlodhi25@gmail.com" style={{ color: '#0644ce', fontWeight: 700 }}>
              umarhayatlodhi25@gmail.com
            </a>
            .
          </p>
        </section>
      </main>
    </LandingLayout>
  );
}

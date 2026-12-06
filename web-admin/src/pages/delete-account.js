import { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import LandingLayout from '../components/LandingLayout';

export default function DeleteAccountPage() {
  const [email, setEmail] = useState('');
  const [shopName, setShopName] = useState('');
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitted(true);
  };

  return (
    <LandingLayout
      title="Account & Data Deletion — DukaanZaar POS"
      description="Request permanent deletion of your DukaanZaar POS account and associated shop data (Google Play Data Safety compliance)."
    >
      <Head>
        <meta name="robots" content="index,follow" />
      </Head>
      <main style={{ maxWidth: 820, margin: '2rem auto', padding: '0 1.25rem 3rem', color: '#0f172a' }}>
        <Link href="/privacy" style={{ color: '#0644ce', textDecoration: 'none', fontWeight: 700, fontSize: '0.9rem' }}>
          ← Back to Privacy Policy
        </Link>
        <h1 style={{ fontSize: '2rem', fontWeight: 900, marginTop: '0.75rem', marginBottom: '0.5rem' }}>
          Account &amp; Data Deletion Request
        </h1>
        <p style={{ color: '#475569', lineHeight: 1.7 }}>
          In compliance with Google Play&apos;s Account Deletion Policy, shop owners and staff using <strong>DukaanZaar POS</strong> (package: <code>pk.dukaanzaar.pos</code>) can request permanent deletion of their account and cloud-synchronized shop data at any time.
        </p>

        <section style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '1.25rem 1.5rem', marginTop: '1.5rem' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>What Data Will Be Deleted</h2>
          <ul style={{ color: '#334155', lineHeight: 1.75, paddingLeft: '1.25rem', margin: 0 }}>
            <li>Firebase Authentication login credentials and user profile (<code>email</code>, <code>name</code>, <code>phone</code>)</li>
            <li>Cloud tenant shop profile, inventory items, sales invoices, udhaar/khata ledgers, and customer records</li>
            <li>Uploaded product photos and linked device sync records</li>
          </ul>
          <p style={{ fontSize: '0.88rem', color: '#64748b', marginTop: '0.85rem', marginBottom: 0 }}>
            <strong>Retention Timeline:</strong> Verified deletion requests are processed permanently within <strong>7 business days</strong>. Local data stored offline on your Android device can also be erased immediately by uninstalling the app or clearing app storage.
          </p>
        </section>

        <section style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '1.5rem', marginTop: '1.5rem' }}>
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>Submit Deletion Request</h2>
          {submitted ? (
            <div style={{ padding: '1rem', borderRadius: 10, background: '#f0fdf4', border: '1px solid #86efac', color: '#166534' }}>
              <strong>Request Recorded for {email}</strong>
              <p style={{ margin: '0.5rem 0 0', fontSize: '0.92rem' }}>
                Please also send a confirmation email from your registered address to{' '}
                <a href={`mailto:umarhayatlodhi25@gmail.com?subject=${encodeURIComponent(`Account Deletion Request - ${email}`)}&body=${encodeURIComponent(`Please permanently delete my DukaanZaar POS account.\n\nRegistered Email: ${email}\nShop Name: ${shopName || 'N/A'}\nReason: ${reason || 'N/A'}`)}`} style={{ color: '#0644ce', fontWeight: 700 }}>
                  umarhayatlodhi25@gmail.com
                </a>{' '}
                for identity verification. Your account and cloud data will be permanently deleted within 7 business days.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: 4 }}>Registered Account Email *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="shopowner@gmail.com"
                  style={{ width: '100%', padding: '0.7rem', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: '0.95rem' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: 4 }}>Shop Name (Optional)</label>
                <input
                  type="text"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="e.g. Al-Noor Super Mart"
                  style={{ width: '100%', padding: '0.7rem', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: '0.95rem' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: 4 }}>Reason (Optional)</label>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Optional feedback..."
                  style={{ width: '100%', padding: '0.7rem', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: '0.95rem' }}
                />
              </div>
              <button
                type="submit"
                style={{ padding: '0.85rem 1.25rem', borderRadius: 8, border: 'none', background: '#dc2626', color: '#fff', fontWeight: 800, fontSize: '0.95rem', cursor: 'pointer' }}
              >
                Request Permanent Account Deletion
              </button>
            </form>
          )}
        </section>
      </main>
    </LandingLayout>
  );
}

import Link from 'next/link';

export default function PrivacyPage() {
  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem', maxWidth: '800px', margin: '0 auto', color: '#1a202c' }}>
      <Link href="/" style={{ color: '#0644ce', textDecoration: 'none', fontWeight: 600 }}>← Back to Home</Link>
      <h1>Privacy Policy</h1>
      <p>Dukaanzaar POS respects business privacy. Local shop transaction records remain on the local device database unless synchronized with an authorized multi-tenant SaaS account.</p>
    </div>
  );
}

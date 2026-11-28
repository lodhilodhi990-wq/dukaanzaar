import Link from 'next/link';

export default function TermsPage() {
  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem', maxWidth: '800px', margin: '0 auto', color: '#1a202c' }}>
      <Link href="/" style={{ color: '#0644ce', textDecoration: 'none', fontWeight: 600 }}>← Back to Home</Link>
      <h1>Terms of Service</h1>
      <p>Dukaanzaar POS provides Point of Sale software for retail and service counters in Pakistan. Users are responsible for maintaining their local PIN security and database backups.</p>
    </div>
  );
}

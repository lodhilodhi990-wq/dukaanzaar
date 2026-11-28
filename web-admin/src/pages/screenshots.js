import Link from 'next/link';

export default function ScreenshotsPage() {
  const screenshots = [
    { title: 'New Sale & Cart Interface', desc: 'Fast checkout screen with barcode scanner shortcut, draft hold/resume, and weighted item shortcuts.' },
    { title: 'Payment & Split Tenders', desc: 'Split allocations across Cash, EasyPaisa, JazzCash, and Udhaar with automatic change calculation.' },
    { title: 'Product Catalog & Variants', desc: 'Manage products, categories, SKU barcodes, piece/weight basis, and cost prices.' },
    { title: 'Hisaab & Owner Dashboard', desc: 'Real-time profit tracking, expense entries, service commissions, and outstanding Udhaar credit totals.' },
    { title: 'Bluetooth Thermal Receipt & Share', desc: '58mm and 80mm receipt previews, instant offline PDF generation, and WhatsApp share buttons.' },
    { title: 'Roman Urdu & Speech Proposal', desc: 'Type natural phrases like "Aadha kilo mithai" to automatically match catalog items and quantities.' }
  ];

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem', maxWidth: '1000px', margin: '0 auto', color: '#1a202c' }}>
      <Link href="/" style={{ color: '#0644ce', textDecoration: 'none', fontWeight: 600 }}>← Back to Home</Link>
      <h1 style={{ fontSize: '2.25rem', marginTop: '1rem', color: '#0f172a' }}>Application Gallery</h1>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '2rem', marginTop: '2rem' }}>
        {screenshots.map((s, idx) => (
          <div key={idx} style={{ padding: '1.5rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
            <div style={{ height: '180px', backgroundColor: '#e2e8f0', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', fontWeight: 'bold' }}>
              [ {s.title} Preview ]
            </div>
            <h3 style={{ marginTop: '1rem', marginBottom: '0.5rem', color: '#0f172a' }}>{s.title}</h3>
            <p style={{ color: '#4a5568', margin: 0, fontSize: '0.9rem' }}>{s.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

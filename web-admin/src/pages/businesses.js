import LandingLayout from '../components/LandingLayout';

export default function BusinessesPage() {
  const templates = [
    { title: 'General Retail & Kiryana', desc: 'Barcodes, pack conversions, piece & gram billing (250g, 500g, 1kg shortcuts), supplier orders, and expiry alerts.' },
    { title: 'Mobile Accessories & Electronics', desc: 'Variant matrix (Charger wattage, connector types), IMEI/Serial tracking, and warranty expiry dates.' },
    { title: 'Easyload & Service Counter', desc: 'Manual EasyPaisa/JazzCash package entries, float transfers, and percentage/fixed commission ledgers.' },
    { title: 'Garments & Footwear', desc: 'Size/color SKU matrix, barcode tags, and variant-specific exchange handling.' },
    { title: 'Pharmacy', desc: 'Batch tracking, expiry date monitoring, earliest eligible lot auto-selection, and expired stock blocking.' },
    { title: 'Bakery & Mithai', desc: 'Weight-based billing, recipe versions, and automatic ingredient stock deductions at checkout.' },
    { title: 'Restaurant & Takeaway', desc: 'Table management, Kitchen Order Tickets (KOT), line modifiers, and final bill conversion.' },
    { title: 'Wholesale & Distribution', desc: 'Customer price lists, carton unit conversions, quotes to invoice conversion, and credit term enforcement.' },
    { title: 'Hardware & Building Material', desc: 'Piece, box, metre, and weight conversions with reservation management.' }
  ];

  return (
    <LandingLayout title="Business Modes — DukaanZaar POS" description="7+ tailored retail business templates in DukaanZaar POS.">
      <div style={{ padding: '3rem 1.5rem', maxWidth: '1000px', margin: '0 auto', color: '#1a202c' }}>
        <h1 style={{ fontSize: '2.25rem', marginTop: 0, color: '#0f172a' }}>Supported Business Templates</h1>
        <p style={{ fontSize: '1.1rem', color: '#4a5568' }}>DukaanZaar supports modular business templates that can be enabled individually or mixed per branch.</p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem', marginTop: '2rem' }}>
          {templates.map((t, idx) => (
            <div key={idx} style={{ padding: '1.5rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
              <h3 style={{ color: '#0644ce', marginTop: 0 }}>{t.title}</h3>
              <p style={{ color: '#4a5568', margin: 0, fontSize: '0.95rem', lineHeight: '1.5' }}>{t.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </LandingLayout>
  );
}

import Link from 'next/link';
import LandingLayout from '../components/LandingLayout';

const CORE_FEATURES = [
  { icon: '⚡', title: '100% Offline-First POS', desc: 'Bill customers, deduct stock, and print receipts with zero internet. Automatic cloud sync resumes when connectivity returns.' },
  { icon: '🇵🇰', title: 'Exact Paisa & Gram/Kg Math', desc: 'Integer paisa accuracy for PKR split payments and 250g / 500g / 1kg quick-weight shortcuts for grocery & mithai.' },
  { icon: '🗣️', title: 'Roman Urdu Voice Cart', desc: 'Speak or type natural phrases like "Aadha kilo mithai aur do Type-C cable" to auto-build editable billing proposals.' },
  { icon: '📱', title: 'Unique Product QR Labels', desc: 'Generate stable variant QR IDs (Type-C 1m vs 2m), print sticker PDF sheets, and scan offline straight into the cart.' },
  { icon: '💳', title: 'Split Tenders & Udhaar', desc: 'Accept Cash, EasyPaisa, JazzCash, and Customer Udhaar in a single bill with automatic change & credit-limit checks.' },
  { icon: '🖨️', title: '58mm / 80mm Thermal Print', desc: 'Bluetooth Classic ESC/POS printing plus branded PDF receipts with shop logo snapshot and WhatsApp share.' },
  { icon: '📊', title: 'Hisaab & Blind Stock Count', desc: 'Real-time COGS, gross profit, daily shift close, expenses, returns, and blind inventory audits.' },
  { icon: '🔒', title: 'Role-Based Owner PIN', desc: 'Salted PBKDF2 Owner PIN protection. Cashiers cannot edit purchase costs, issue unauthorized returns, or view profit.' }
];

const BUSINESS_MODES = [
  { name: 'Tech & Mobile', tag: 'Warranty & Variants', desc: 'Cables, chargers, wattage, length, compatibility & optional serial tracking.' },
  { name: 'General / Kiryana', tag: 'Weight & Barcode', desc: 'Piece/pack/carton, gram/kg rates, barcode scan & low-stock alerts.' },
  { name: 'Medical / Pharmacy', tag: 'Expiry Blocking', desc: 'Batch numbers, strength/form, strip/box & automatic expired-stock block.' },
  { name: 'Garments & Shoes', tag: 'Size & Color', desc: 'Independent variant stock tracking by size, color, and style.' },
  { name: 'Bakery & Mithai', tag: 'Recipes & Weight', desc: 'Weight-based billing, ingredient recipes, and daily wastage logs.' },
  { name: 'Restaurant & Cafe', tag: 'Tables & KOT', desc: 'Menu modifiers, dine-in/takeaway orders, and kitchen order tickets.' },
  { name: 'Custom Business', tag: 'Flexible Fields', desc: 'Owner-defined categories, custom product attributes, and units.' }
];

const MARKET_INNOVATIONS = [
  { badge: 'PRO ROADMAP', title: 'FBR Digital Invoicing Ready', desc: 'Built for seamless Pakistani tax invoice compliance with verifiable receipt QR codes.' },
  { badge: 'AI ASSISTED', title: 'Photo-to-Cart & Handwritten List Scan', desc: 'Snap a product photo or Urdu/English parchi to match shop variants automatically.' },
  { badge: 'SMART SUPPLY', title: 'Supplier Purchase Orders & Auto-Reorder', desc: 'Track supplier khata, purchase bills, and get instant alerts before fast-moving stock runs out.' },
  { badge: 'GROWTH', title: 'WhatsApp Udhaar & Loyalty Reminders', desc: 'Automated opted-in WhatsApp payment reminders and repeat-customer loyalty rewards.' }
];

export default function LandingPage() {
  return (
    <LandingLayout>
      {/* Hero Section */}
      <section style={{ background: 'linear-gradient(180deg, #eff6ff 0%, #f8fafc 100%)', padding: '4.5rem 1.5rem 3.5rem', textAlign: 'center', borderBottom: '1px solid #e2e8f0' }}>
        <div style={{ maxWidth: '960px', margin: '0 auto' }}>
          <div style={{ display: 'inline-block', background: '#dbeafe', color: '#0644ce', fontWeight: 700, fontSize: '0.82rem', padding: '6px 14px', borderRadius: '20px', marginBottom: '1.25rem' }}>
            TRUSTED OFFLINE POS FOR PAKISTANI SHOPS &amp; RETAILERS
          </div>
          <h1 style={{ fontSize: 'clamp(2.1rem, 4.5vw, 3.25rem)', fontWeight: 900, color: '#0f172a', margin: '0 0 1.25rem 0', lineHeight: 1.15, letterSpacing: '-0.025em' }}>
            Fast Offline Billing, Smart Udhaar &amp; Multi-Branch POS on Android
          </h1>
          <p style={{ fontSize: '1.15rem', color: '#475569', margin: '0 auto 2rem', maxWidth: '760px', lineHeight: 1.7 }}>
            Run your shop effortlessly with <strong>zero internet dependency</strong>. Supports Roman Urdu voice billing, product QR labels, 58/80mm Bluetooth thermal printing, split payments, and 25 business categories &amp; 175 shop types.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <Link href="/download" style={{ padding: '0.95rem 2rem', background: 'linear-gradient(135deg, #0644ce 0%, #1d4ed8 100%)', color: '#ffffff', borderRadius: '10px', textDecoration: 'none', fontWeight: 800, fontSize: '1.05rem', boxShadow: '0 10px 25px -5px rgba(6, 68, 206, 0.35)' }}>
              ⬇️ Install Android App (APK)
            </Link>
            <Link href="/pos" style={{ padding: '0.95rem 2rem', backgroundColor: '#0f172a', color: '#ffffff', borderRadius: '10px', textDecoration: 'none', fontWeight: 700, fontSize: '1.05rem' }}>
              🖥️ Open Web POS
            </Link>
            <Link href="/pricing" style={{ padding: '0.95rem 2rem', backgroundColor: '#ffffff', color: '#0f172a', border: '1.5px solid #cbd5e1', borderRadius: '10px', textDecoration: 'none', fontWeight: 700, fontSize: '1.05rem' }}>
              View Plans &amp; Pricing
            </Link>
          </div>

          {/* Trust Stats Strip */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '1rem', marginTop: '3rem', background: '#ffffff', padding: '1.25rem', borderRadius: '14px', border: '1px solid #e2e8f0', boxShadow: '0 4px 12px rgba(15, 23, 42, 0.04)' }}>
            <div><div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0644ce' }}>100%</div><div style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 600 }}>Offline Checkout</div></div>
            <div><div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0644ce' }}>25 &times; 175</div><div style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 600 }}>Categories &amp; Shop Types</div></div>
            <div><div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0644ce' }}>58 / 80mm</div><div style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 600 }}>Bluetooth Printers</div></div>
            <div><div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0644ce' }}>1.91 MB</div><div style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: 600 }}>Lightweight Signed APK</div></div>
          </div>
        </div>
      </section>

      {/* Core Features Grid */}
      <section style={{ padding: '4rem 1.5rem', backgroundColor: '#ffffff' }}>
        <div style={{ maxWidth: '1160px', margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: '2.75rem' }}>
            <h2 style={{ fontSize: '2.1rem', fontWeight: 800, margin: '0 0 0.6rem 0' }}>Everything Your Counter Needs</h2>
            <p style={{ color: '#64748b', margin: 0, fontSize: '1.05rem' }}>Engineered for Pakistani retail speed, accuracy, and daily Hisaab clarity.</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.5rem' }}>
            {CORE_FEATURES.map(f => (
              <div key={f.title} style={{ padding: '1.5rem', borderRadius: '12px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '1.75rem', marginBottom: '0.6rem' }}>{f.icon}</div>
                <h3 style={{ color: '#0f172a', margin: '0 0 0.5rem 0', fontSize: '1.1rem' }}>{f.title}</h3>
                <p style={{ color: '#475569', margin: 0, fontSize: '0.92rem', lineHeight: 1.6 }}>{f.desc}</p>
              </div>
            ))}
          </div>
          <div style={{ textAlign: 'center', marginTop: '2.25rem' }}>
            <Link href="/features" style={{ color: '#0644ce', fontWeight: 700, textDecoration: 'none', fontSize: '1rem' }}>
              Explore Full Technical Feature Breakdown →
            </Link>
          </div>
        </div>
      </section>

      {/* 7 Business Modes */}
      <section style={{ padding: '4rem 1.5rem', backgroundColor: '#f8fafc', borderTop: '1px solid #e2e8f0', borderBottom: '1px solid #e2e8f0' }}>
        <div style={{ maxWidth: '1160px', margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
            <h2 style={{ fontSize: '2.1rem', fontWeight: 800, margin: '0 0 0.6rem 0' }}>7 Specialized Business Modes</h2>
            <p style={{ color: '#64748b', margin: 0, fontSize: '1.05rem' }}>Switch modes anytime without losing historical sales, stock, or receipts.</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.15rem' }}>
            {BUSINESS_MODES.map(m => (
              <div key={m.name} style={{ background: '#ffffff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <span style={{ display: 'inline-block', background: '#eff6ff', color: '#0644ce', fontSize: '0.72rem', fontWeight: 700, padding: '3px 8px', borderRadius: '12px', marginBottom: '0.5rem' }}>{m.tag}</span>
                <h3 style={{ margin: '0 0 0.4rem 0', fontSize: '1.05rem', color: '#0f172a' }}>{m.name}</h3>
                <p style={{ margin: 0, fontSize: '0.88rem', color: '#475569', lineHeight: 1.55 }}>{m.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Market-Leading Innovations */}
      <section style={{ padding: '4rem 1.5rem', backgroundColor: '#ffffff' }}>
        <div style={{ maxWidth: '1160px', margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
            <h2 style={{ fontSize: '2.1rem', fontWeight: 800, margin: '0 0 0.6rem 0' }}>Next-Gen Retail Capabilities</h2>
            <p style={{ color: '#64748b', margin: 0, fontSize: '1.05rem' }}>Modern market-ready workflows designed to future-proof your store.</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
            {MARKET_INNOVATIONS.map(item => (
              <div key={item.title} style={{ padding: '1.5rem', borderRadius: '12px', border: '1px solid #cbd5e1', background: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)' }}>
                <span style={{ display: 'inline-block', background: '#0f172a', color: '#38bdf8', fontSize: '0.7rem', fontWeight: 800, padding: '3px 9px', borderRadius: '12px', marginBottom: '0.6rem' }}>{item.badge}</span>
                <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.05rem' }}>{item.title}</h3>
                <p style={{ margin: 0, fontSize: '0.9rem', color: '#475569', lineHeight: 1.55 }}>{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final Install CTA Banner */}
      <section style={{ padding: '4rem 1.5rem', background: 'linear-gradient(135deg, #0f172a 0%, #0644ce 100%)', color: '#ffffff', textAlign: 'center' }}>
        <div style={{ maxWidth: '760px', margin: '0 auto' }}>
          <h2 style={{ fontSize: '2.1rem', fontWeight: 800, margin: '0 0 0.85rem 0' }}>Ready to Upgrade Your Shop Billing?</h2>
          <p style={{ color: '#cbd5e1', fontSize: '1.08rem', margin: '0 0 2rem 0', lineHeight: 1.65 }}>
            Download the official signed DukaanZaar POS Android APK and start billing in under 2 minutes — even without internet.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <Link href="/download" style={{ padding: '0.95rem 2.25rem', background: '#ffffff', color: '#0644ce', borderRadius: '10px', textDecoration: 'none', fontWeight: 800, fontSize: '1.05rem' }}>
              ⬇️ Download Release APK Now
            </Link>
            <Link href="/pricing" style={{ padding: '0.95rem 2rem', background: 'rgba(255,255,255,0.12)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.3)', borderRadius: '10px', textDecoration: 'none', fontWeight: 700, fontSize: '1.05rem' }}>
              Compare Monthly / Yearly / Lifetime
            </Link>
          </div>
        </div>
      </section>
    </LandingLayout>
  );
}

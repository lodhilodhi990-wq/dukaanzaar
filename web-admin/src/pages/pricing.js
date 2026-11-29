import { useState, useEffect } from 'react';
import Link from 'next/link';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import LandingLayout from '../components/LandingLayout';

export default function PricingPage() {
  const [salesWhatsapp, setSalesWhatsapp] = useState('923001234567');
  const [monthlyPrice, setMonthlyPrice] = useState(2500);
  const [yearlyPrice, setYearlyPrice] = useState(24000);

  useEffect(() => {
    getDoc(doc(db, 'saas_config', 'public'))
      .then((snap) => {
        if (snap.exists()) {
          const d = snap.data();
          if (d.salesWhatsapp) setSalesWhatsapp(String(d.salesWhatsapp).replace(/[^0-9]/g, '') || '923001234567');
          if (d.monthlyPricePkr) setMonthlyPrice(Number(d.monthlyPricePkr));
          if (d.yearlyPricePkr) setYearlyPrice(Number(d.yearlyPricePkr));
        }
      })
      .catch(() => {});
  }, []);

  return (
    <LandingLayout>
      <div style={{ padding: '3rem 1.5rem', maxWidth: '1080px', margin: '0 auto' }}>
        <h1 style={{ fontSize: '2.35rem', fontWeight: 800, color: '#0f172a', textAlign: 'center', margin: '0 0 0.5rem 0' }}>
          DukaanZaar POS Plans &amp; Pricing
        </h1>
        <p style={{ textAlign: 'center', color: '#475569', marginBottom: '2.5rem', fontSize: '1.05rem' }}>
          Simple, transparent PKR pricing — choose Monthly Rent, Yearly Savings, or One-Time Lifetime License.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '1.5rem' }}>
          <div style={{ padding: '2rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '14px' }}>
            <h2 style={{ marginTop: 0, color: '#0f172a' }}>Monthly Rent</h2>
            <p style={{ fontSize: '2.1rem', fontWeight: 800, color: '#0644ce', margin: '0.5rem 0' }}>
              Rs. {monthlyPrice.toLocaleString()} <span style={{ fontSize: '0.95rem', color: '#64748b', fontWeight: 500 }}>/ month</span>
            </p>
            <ul style={{ paddingLeft: '1.2rem', color: '#475569', lineHeight: '1.85', fontSize: '0.95rem' }}>
              <li>Offline Android POS &amp; Billing</li>
              <li>Cloud Backup &amp; Sync (Up to 2 Branches, 4 Devices)</li>
              <li>58mm / 80mm Bluetooth Thermal Printing</li>
              <li>QR Product Labels &amp; WhatsApp Alerts</li>
            </ul>
            <Link href="/download" style={{ display: 'block', textAlign: 'center', marginTop: '1.5rem', padding: '0.8rem', background: '#f1f5f9', color: '#0f172a', borderRadius: '8px', textDecoration: 'none', fontWeight: 700 }}>
              Install Android App
            </Link>
          </div>

          <div style={{ padding: '2rem', background: '#fff', border: '2px solid #0644ce', borderRadius: '14px', position: 'relative', boxShadow: '0 12px 24px -8px rgba(6,68,206,0.18)' }}>
            <span style={{ position: 'absolute', top: '-12px', right: '20px', background: '#0644ce', color: '#fff', padding: '3px 12px', borderRadius: '12px', fontSize: '0.78rem', fontWeight: 800 }}>MOST POPULAR</span>
            <h2 style={{ marginTop: 0, color: '#0644ce' }}>Yearly Plan</h2>
            <p style={{ fontSize: '2.1rem', fontWeight: 800, color: '#0644ce', margin: '0.5rem 0' }}>
              Rs. {yearlyPrice.toLocaleString()} <span style={{ fontSize: '0.95rem', color: '#64748b', fontWeight: 500 }}>/ year</span>
            </p>
            <ul style={{ paddingLeft: '1.2rem', color: '#475569', lineHeight: '1.85', fontSize: '0.95rem' }}>
              <li>All Monthly Features + 2 Months Free</li>
              <li>Up to 5 Branches &amp; 10 POS Devices</li>
              <li>Roman Urdu Voice Billing Proposals</li>
              <li>All 7 Business Modes (Tech, Kiryana, Medical, etc.)</li>
            </ul>
            <Link href="/download" style={{ display: 'block', textAlign: 'center', marginTop: '1.5rem', padding: '0.8rem', background: '#0644ce', color: '#fff', borderRadius: '8px', textDecoration: 'none', fontWeight: 700 }}>
              Download &amp; Get Started
            </Link>
          </div>

          <div style={{ padding: '2rem', background: '#fff', border: '1.5px solid #16a34a', borderRadius: '14px' }}>
            <h2 style={{ marginTop: 0, color: '#166534' }}>Lifetime License</h2>
            <p style={{ fontSize: '1.65rem', fontWeight: 800, color: '#16a34a', margin: '0.5rem 0' }}>
              Contact on WhatsApp
            </p>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginTop: 0 }}>
              Shop owner talks directly with our team on WhatsApp for custom branch setup &amp; lifetime activation.
            </p>
            <ul style={{ paddingLeft: '1.2rem', color: '#475569', lineHeight: '1.85', fontSize: '0.95rem' }}>
              <li>Zero Monthly Renewal Fees Forever</li>
              <li>Up to 15 Branches &amp; 30 POS Devices</li>
              <li>Custom Shop Logo &amp; Branded Receipts</li>
              <li>Priority Onboarding &amp; Setup Support</li>
            </ul>
            <a
              href={`https://wa.me/${salesWhatsapp}?text=${encodeURIComponent('Assalam-o-Alaikum, mujhe DukaanZaar POS ka Lifetime License chahiye.')}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: 'block', textAlign: 'center', marginTop: '1.5rem', padding: '0.8rem', background: '#16a34a', color: '#fff', borderRadius: '8px', textDecoration: 'none', fontWeight: 700 }}
            >
              💬 Contact Owner on WhatsApp
            </a>
          </div>
        </div>
      </div>
    </LandingLayout>
  );
}

import { useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';

const DEFAULT_SALES_WHATSAPP = '923001234567';

const INITIAL_MESSAGES = [
  {
    sender: 'bot',
    text: 'Assalam-o-Alaikum! Main DukaanZaar AI Assistant hoon. Aap Monthly Rent, Yearly, Lifetime Plan, ya Android APK ke baare me kuch bhi pooch sakte hain.'
  }
];

function getAiReply(query) {
  const q = query.toLowerCase();
  if (q.includes('lifetime') || q.includes('life') || q.includes('permanent')) {
    return {
      text: 'Lifetime License ke liye aap ko seedha owner se WhatsApp par baat karni hogi taake aap ki shop ke branches aur custom setup ke mutabiq best package diya ja sake. Neeche button par click kar ke WhatsApp chat start karein!',
      showWhatsapp: true,
      waText: 'Assalam-o-Alaikum, mujhe DukaanZaar POS ka Lifetime License chahiye. Details share kar dein.'
    };
  }
  if (q.includes('price') || q.includes('rent') || q.includes('plan') || q.includes('rate') || q.includes('kitne')) {
    return {
      text: 'Hamare plans: Monthly Rent Rs. 2,500/mo, Yearly Plan Rs. 24,000/yr (2 months free), aur Lifetime License WhatsApp par owner se baat kar ke milta hai.',
      showWhatsapp: true,
      waText: 'Assalam-o-Alaikum, mujhe DukaanZaar POS plans ki details chahiye.'
    };
  }
  if (q.includes('download') || q.includes('apk') || q.includes('install') || q.includes('app')) {
    return {
      text: 'Aap /download page se official signed Release APK (1.90 MB) download kar ke 2 minute me Android phone par install kar sakte hain.',
      showWhatsapp: false
    };
  }
  if (q.includes('offline') || q.includes('internet') || q.includes('print') || q.includes('qr')) {
    return {
      text: 'DukaanZaar POS 100% offline chalta hai — bill banayein, 58/80mm Bluetooth printer se receipt print karein, aur QR labels scan karein. Internet aane par cloud khud sync ho jata hai.',
      showWhatsapp: false
    };
  }
  return {
    text: 'Shukriya! Mazeed maloomat ya Lifetime License ke liye aap seedha WhatsApp par hamari team se baat kar sakte hain.',
    showWhatsapp: true,
    waText: `Assalam-o-Alaikum, DukaanZaar POS ke baare me sawal hai: ${query}`
  };
}

export default function LandingAiChat() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  const [input, setInput] = useState('');
  const [salesWhatsapp, setSalesWhatsapp] = useState(DEFAULT_SALES_WHATSAPP);

  useEffect(() => {
    getDoc(doc(db, 'saas_config', 'public'))
      .then((snap) => {
        if (snap.exists() && snap.data().salesWhatsapp) {
          setSalesWhatsapp(String(snap.data().salesWhatsapp).replace(/[^0-9]/g, '') || DEFAULT_SALES_WHATSAPP);
        }
      })
      .catch(() => {});
  }, []);

  const sendMessage = (textToSend) => {
    const trimmed = (textToSend || input).trim();
    if (!trimmed) return;
    const reply = getAiReply(trimmed);
    setMessages(prev => [
      ...prev,
      { sender: 'user', text: trimmed },
      { sender: 'bot', text: reply.text, showWhatsapp: reply.showWhatsapp, waText: reply.waText }
    ]);
    setInput('');
  };

  return (
    <div style={{ position: 'fixed', bottom: '20px', right: '20px', zIndex: 60, fontFamily: 'system-ui, sans-serif' }}>
      {open && (
        <div style={{ width: '340px', maxWidth: 'calc(100vw - 40px)', background: '#fff', borderRadius: '16px', boxShadow: '0 20px 40px rgba(15, 23, 42, 0.25)', border: '1px solid #cbd5e1', overflow: 'hidden', marginBottom: '12px' }}>
          <div style={{ background: 'linear-gradient(135deg, #0f172a 0%, #0644ce 100%)', color: '#fff', padding: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>🤖 DukaanZaar AI &amp; WhatsApp</div>
              <div style={{ fontSize: '0.72rem', color: '#93c5fd' }}>Roman Urdu &amp; English Sales Assistant</div>
            </div>
            <button onClick={() => setOpen(false)} style={{ background: 'rgba(255,255,255,0.15)', color: '#fff', border: 'none', borderRadius: '6px', padding: '4px 8px', cursor: 'pointer', fontWeight: 700 }}>✕</button>
          </div>

          <div style={{ height: '270px', overflowY: 'auto', padding: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.65rem', background: '#f8fafc' }}>
            {messages.map((m, idx) => (
              <div key={idx} style={{ alignSelf: m.sender === 'user' ? 'flex-end' : 'flex-start', maxWidth: '85%' }}>
                <div style={{
                  padding: '0.6rem 0.85rem',
                  borderRadius: '12px',
                  fontSize: '0.85rem',
                  lineHeight: 1.45,
                  background: m.sender === 'user' ? '#0644ce' : '#ffffff',
                  color: m.sender === 'user' ? '#ffffff' : '#0f172a',
                  border: m.sender === 'user' ? 'none' : '1px solid #e2e8f0'
                }}>
                  {m.text}
                </div>
                {m.showWhatsapp && (
                  <a
                    href={`https://wa.me/${salesWhatsapp}?text=${encodeURIComponent(m.waText || 'Assalam-o-Alaikum, DukaanZaar POS info chahiye.')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ display: 'inline-block', marginTop: '5px', padding: '5px 10px', background: '#16a34a', color: '#fff', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 700, textDecoration: 'none' }}
                  >
                    💬 Chat on WhatsApp
                  </a>
                )}
              </div>
            ))}
          </div>

          <div style={{ padding: '0.6rem', background: '#fff', borderTop: '1px solid #e2e8f0', display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <button type="button" onClick={() => sendMessage('Lifetime plan price?')} style={{ fontSize: '0.72rem', padding: '4px 8px', borderRadius: '12px', border: '1px solid #cbd5e1', background: '#f1f5f9', cursor: 'pointer' }}>Lifetime Plan</button>
            <button type="button" onClick={() => sendMessage('Monthly rent?')} style={{ fontSize: '0.72rem', padding: '4px 8px', borderRadius: '12px', border: '1px solid #cbd5e1', background: '#f1f5f9', cursor: 'pointer' }}>Monthly Rent</button>
            <button type="button" onClick={() => sendMessage('Offline features?')} style={{ fontSize: '0.72rem', padding: '4px 8px', borderRadius: '12px', border: '1px solid #cbd5e1', background: '#f1f5f9', cursor: 'pointer' }}>Offline POS</button>
          </div>

          <form onSubmit={(e) => { e.preventDefault(); sendMessage(); }} style={{ display: 'flex', padding: '0.6rem', borderTop: '1px solid #e2e8f0', gap: '0.4rem', background: '#fff' }}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Sawal likhein (Urdu / English)..."
              style={{ flex: 1, padding: '0.55rem 0.75rem', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '0.85rem' }}
            />
            <button type="submit" style={{ padding: '0.55rem 0.9rem', background: '#0644ce', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 700, cursor: 'pointer', fontSize: '0.85rem' }}>Send</button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen(!open)}
        style={{ padding: '0.85rem 1.25rem', borderRadius: '999px', background: 'linear-gradient(135deg, #0644ce 0%, #16a34a 100%)', color: '#fff', border: 'none', fontWeight: 800, fontSize: '0.92rem', cursor: 'pointer', boxShadow: '0 10px 25px rgba(6, 68, 206, 0.35)' }}
      >
        {open ? '✕ Close Assistant' : '💬 AI & WhatsApp Help'}
      </button>
    </div>
  );
}

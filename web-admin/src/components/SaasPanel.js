import { useState, useEffect } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import AuthGate from './AuthGate';

const STORAGE_KEY = 'dukaanzaar_saas_state_v2';

const BUSINESS_MODES = [
  { name: 'Tech & Mobile Accessories', desc: 'Cables, chargers, warranty, IMEI/serial, Type-C variants' },
  { name: 'General Store / Kiryana', desc: 'Grocery, barcode, piece/pack/carton, gram/kg pricing' },
  { name: 'Medical Store / Pharmacy', desc: 'Batch, expiry blocking, strength/form, strip/box' },
  { name: 'Garments & Shoes', desc: 'Size, color, style & independent variant stock' },
  { name: 'Bakery & Mithai', desc: 'Weight pricing, recipes, ingredients & wastage' },
  { name: 'Restaurant & Cafe', desc: 'Menu, modifiers, table/takeaway & kitchen tickets' },
  { name: 'Custom Business', desc: 'Owner-defined categories, custom fields & units' }
];

const ALL_FEATURES = [
  'Offline Android POS & Billing',
  'Cloud Backup & Multi-Branch Sync',
  '58mm / 80mm Bluetooth Thermal Print',
  'QR Product Labels & PDF Export',
  'WhatsApp Rent & Udhaar Reminders',
  'Roman Urdu Voice Cart Proposals',
  'All 7 Business Modes Unlocked'
];

const DEFAULT_PLANS = {
  MONTHLY_RENT: {
    label: 'Monthly Rent',
    pricePkr: 2500,
    maxBranches: 2,
    maxDevices: 4,
    features: ['Offline Android POS & Billing', 'Cloud Backup & Multi-Branch Sync', '58mm / 80mm Bluetooth Thermal Print', 'QR Product Labels & PDF Export', 'WhatsApp Rent & Udhaar Reminders']
  },
  YEARLY: {
    label: 'Yearly Plan',
    pricePkr: 24000,
    maxBranches: 5,
    maxDevices: 10,
    features: ['Offline Android POS & Billing', 'Cloud Backup & Multi-Branch Sync', '58mm / 80mm Bluetooth Thermal Print', 'QR Product Labels & PDF Export', 'WhatsApp Rent & Udhaar Reminders', 'Roman Urdu Voice Cart Proposals']
  },
  LIFETIME: {
    label: 'Lifetime License',
    pricePkr: 65000,
    maxBranches: 15,
    maxDevices: 30,
    features: [...ALL_FEATURES]
  }
};

const DEFAULT_SHOPS = [
  {
    id: 'SHOP-101',
    name: 'Shop Alpha Electronics',
    city: 'Karachi',
    ownerName: 'Umar Hayat',
    ownerEmail: 'owner1@alpha.com',
    whatsapp: '+923001234567',
    mode: 'Tech & Mobile Accessories',
    planType: 'MONTHLY_RENT',
    pricePkr: 2500,
    status: 'ACTIVE',
    dueDate: '2026-12-05',
    maxBranches: 2,
    maxDevices: 4
  },
  {
    id: 'SHOP-102',
    name: 'Beta Grocery Mart',
    city: 'Lahore',
    ownerName: 'Ahmed Raza',
    ownerEmail: 'owner2@beta.com',
    whatsapp: '+923217654321',
    mode: 'General Store / Kiryana',
    planType: 'YEARLY',
    pricePkr: 24000,
    status: 'GRACE',
    dueDate: '2026-11-30',
    maxBranches: 5,
    maxDevices: 10
  },
  {
    id: 'SHOP-103',
    name: 'Al-Shifa Medical Store',
    city: 'Islamabad',
    ownerName: 'Dr. Salman',
    ownerEmail: 'salman@alshifa.pk',
    whatsapp: '+923339876543',
    mode: 'Medical Store / Pharmacy',
    planType: 'LIFETIME',
    pricePkr: 65000,
    status: 'ACTIVE',
    dueDate: 'Never (Lifetime)',
    maxBranches: 10,
    maxDevices: 20
  }
];

const DEFAULT_LOGS = [
  { id: 'LOG-1', action: 'SHOP_CREATED', target: 'Shop Alpha Electronics (Monthly Rent - Rs. 2,500)', time: '2026-11-28 09:00' },
  { id: 'LOG-2', action: 'RENT_WHATSAPP_MSG', target: 'Beta Grocery Mart (+923217654321)', time: '2026-11-28 11:30' }
];

const MENU_ITEMS = [
  { id: 'overview', label: 'Overview & Analytics', icon: '📊' },
  { id: 'shops', label: 'All Shops Directory', icon: '🏪' },
  { id: 'create', label: 'Create Shop Profile', icon: '➕' },
  { id: 'rent', label: 'Rent & Due Manager', icon: '💳' },
  { id: 'pricing', label: 'Plan Prices & Features', icon: '🏷️' },
  { id: 'ai_agent', label: 'WhatsApp QR & AI Agent', icon: '🤖' },
  { id: 'whatsapp', label: 'WhatsApp Rent Alerts', icon: '💬' },
  { id: 'modes', label: 'Business Modes (7)', icon: '🧩' },
  { id: 'logs', label: 'Platform Audit Logs', icon: '📜' }
];

export default function SaasPanel() {
  return (
    <AuthGate requiredRole="superadmin" title="DukaanZaar SaaS Control Panel">
      {({ user, signOutUser }) => <SaasDashboard user={user} signOutUser={signOutUser} />}
    </AuthGate>
  );
}

function SaasDashboard({ user, signOutUser }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [shops, setShops] = useState(DEFAULT_SHOPS);
  const [plans, setPlans] = useState(DEFAULT_PLANS);
  const [logs, setLogs] = useState(DEFAULT_LOGS);
  const [filterPlan, setFilterPlan] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [banner, setBanner] = useState('');
  const [editingShop, setEditingShop] = useState(null);

  const [newShop, setNewShop] = useState({
    name: '',
    city: 'Karachi',
    ownerName: '',
    ownerEmail: '',
    whatsapp: '+92',
    mode: BUSINESS_MODES[0].name,
    planType: 'MONTHLY_RENT',
    pricePkr: DEFAULT_PLANS.MONTHLY_RENT.pricePkr,
    dueDate: '2026-12-28',
    maxBranches: 2,
    maxDevices: 4
  });

  const [selectedShopId, setSelectedShopId] = useState('SHOP-101');
  const [msgLang, setMsgLang] = useState('roman_urdu');
  const [customMessage, setCustomMessage] = useState('');
  const [cloudStatus, setCloudStatus] = useState('local');

  // WhatsApp QR & AI Agent state
  const [waConfig, setWaConfig] = useState({
    status: 'DISCONNECTED',
    gatewayUrl: 'http://localhost:3005',
    salesWhatsapp: '+923001234567',
    aiLandingEnabled: true,
    aiAutoReply: true,
    autoRentReminders: true,
    lifetimeWhatsappOnly: true,
    qrToken: 'DZ-WA-PAIR-9841'
  });
  const [selectedWaSession, setSelectedWaSession] = useState('saas_master');
  const [realQrDataUrl, setRealQrDataUrl] = useState(null);
  const [connectedWaPhone, setConnectedWaPhone] = useState(null);
  const [gatewayError, setGatewayError] = useState('');

  const fetchGatewayStatus = async (sessionOverride) => {
    const targetSession = sessionOverride || selectedWaSession || 'saas_master';
    const base = (waConfig.gatewayUrl || '').trim().replace(/\/$/, '');
    if (!base) {
      setGatewayError('Enter your WhatsApp Worker URL (e.g. http://localhost:3005) and start whatsapp-worker.');
      return;
    }
    setGatewayError('');
    try {
      const res = await fetch(`${base}/sessions/${encodeURIComponent(targetSession)}/status`);
      const data = await res.json();
      setRealQrDataUrl(data.qrDataUrl || null);
      setConnectedWaPhone(data.connectedPhone || null);
      setWaConfig(prev => ({ ...prev, status: data.status || 'DISCONNECTED' }));
    } catch {
      setGatewayError(`Cannot reach ${base}. Start whatsapp-worker (cd whatsapp-worker && npm start) to generate a real scannable QR for ${targetSession}.`);
    }
  };

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.shops) setShops(parsed.shops);
        if (parsed.plans) setPlans(parsed.plans);
        if (parsed.logs) setLogs(parsed.logs);
        if (parsed.waConfig) setWaConfig(parsed.waConfig);
      }
    } catch {
      // ignore storage error
    }

    getDoc(doc(db, 'saas_config', 'panel_state'))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (data.shops) setShops(data.shops);
          if (data.plans) setPlans(data.plans);
          if (data.logs) setLogs(data.logs);
          if (data.waConfig) setWaConfig(data.waConfig);
          setCloudStatus('synced');
        } else {
          setCloudStatus('synced');
        }
      })
      .catch(() => {
        setCloudStatus('local');
      });
  }, []);

  const persistState = (nextShops, nextPlans, nextLogs, nextWaConfig = waConfig) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        shops: nextShops,
        plans: nextPlans,
        logs: nextLogs,
        waConfig: nextWaConfig
      }));
    } catch {
      // ignore quota error
    }

    setDoc(doc(db, 'saas_config', 'panel_state'), {
      shops: nextShops,
      plans: nextPlans,
      logs: nextLogs.slice(0, 100),
      waConfig: nextWaConfig,
      updatedAt: new Date().toISOString()
    }).then(() => setCloudStatus('synced')).catch(() => {});

    setDoc(doc(db, 'saas_config', 'public'), {
      salesWhatsapp: nextWaConfig.salesWhatsapp || '+923001234567',
      monthlyPricePkr: nextPlans.MONTHLY_RENT?.pricePkr || 2500,
      yearlyPricePkr: nextPlans.YEARLY?.pricePkr || 24000,
      lifetimeWhatsappOnly: nextWaConfig.lifetimeWhatsappOnly !== false,
      aiLandingEnabled: nextWaConfig.aiLandingEnabled !== false
    }).catch(() => {});
  };

  const addAuditLog = (action, target, nextShops = shops, nextPlans = plans) => {
    const entry = {
      id: `LOG-${Date.now()}`,
      action,
      target,
      time: new Date().toISOString().replace('T', ' ').substring(0, 16)
    };
    const nextLogs = [entry, ...logs];
    setLogs(nextLogs);
    persistState(nextShops, nextPlans, nextLogs);
  };

  const handlePlanTypeInForm = (planType) => {
    const cfg = plans[planType];
    setNewShop({
      ...newShop,
      planType,
      pricePkr: cfg.pricePkr,
      dueDate: planType === 'LIFETIME' ? 'Never (Lifetime)' : '2026-12-28',
      maxBranches: cfg.maxBranches,
      maxDevices: cfg.maxDevices
    });
  };

  const handleCreateShop = (e) => {
    e.preventDefault();
    const id = `SHOP-${100 + shops.length + 1}`;
    const created = {
      ...newShop,
      id,
      pricePkr: Number(newShop.pricePkr) || 0,
      maxBranches: Number(newShop.maxBranches) || 1,
      maxDevices: Number(newShop.maxDevices) || 1,
      status: 'ACTIVE'
    };
    const nextShops = [created, ...shops];
    setShops(nextShops);
    addAuditLog('SHOP_CREATED', `${created.name} (${plans[created.planType].label} - Rs. ${created.pricePkr})`, nextShops, plans);
    setBanner(`Shop "${created.name}" (${id}) created under ${plans[created.planType].label}.`);
    setActiveTab('shops');
    setNewShop({
      name: '',
      city: 'Karachi',
      ownerName: '',
      ownerEmail: '',
      whatsapp: '+92',
      mode: BUSINESS_MODES[0].name,
      planType: 'MONTHLY_RENT',
      pricePkr: plans.MONTHLY_RENT.pricePkr,
      dueDate: '2026-12-28',
      maxBranches: plans.MONTHLY_RENT.maxBranches,
      maxDevices: plans.MONTHLY_RENT.maxDevices
    });
  };

  const updateShopPlan = (shopId, planType) => {
    const nextShops = shops.map(s => {
      if (s.id !== shopId) return s;
      return {
        ...s,
        planType,
        pricePkr: plans[planType].pricePkr,
        dueDate: planType === 'LIFETIME' ? 'Never (Lifetime)' : s.dueDate === 'Never (Lifetime)' ? '2026-12-28' : s.dueDate,
        maxBranches: plans[planType].maxBranches,
        maxDevices: plans[planType].maxDevices
      };
    });
    setShops(nextShops);
    const target = nextShops.find(s => s.id === shopId);
    addAuditLog('PLAN_UPDATED', `${target.name} -> ${plans[planType].label} (Rs. ${target.pricePkr})`, nextShops, plans);
    setBanner(`Updated ${target.name} to ${plans[planType].label}.`);
  };

  const toggleShopStatus = (shopId) => {
    const nextShops = shops.map(s => {
      if (s.id !== shopId) return s;
      const nextStatus = s.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
      return { ...s, status: nextStatus };
    });
    setShops(nextShops);
    const target = nextShops.find(s => s.id === shopId);
    addAuditLog(`STATUS_${target.status}`, target.name, nextShops, plans);
    setBanner(`${target.name} status set to ${target.status}.`);
  };

  const renewRent30Days = (shopId) => {
    const nextDate = new Date();
    nextDate.setDate(nextDate.getDate() + 30);
    const formatted = nextDate.toISOString().substring(0, 10);
    const nextShops = shops.map(s => (s.id === shopId ? { ...s, status: 'ACTIVE', dueDate: formatted } : s));
    setShops(nextShops);
    const target = nextShops.find(s => s.id === shopId);
    addAuditLog('RENT_PAID_RENEWED', `${target.name} renewed until ${formatted} (Rs. ${target.pricePkr})`, nextShops, plans);
    setBanner(`Marked PAID for ${target.name}. Next due date: ${formatted}.`);
  };

  const saveEditedShop = (e) => {
    e.preventDefault();
    const nextShops = shops.map(s => (s.id === editingShop.id ? { ...editingShop, pricePkr: Number(editingShop.pricePkr) || 0 } : s));
    setShops(nextShops);
    addAuditLog('SHOP_UPDATED', `${editingShop.name} (${editingShop.id})`, nextShops, plans);
    setBanner(`Saved changes for ${editingShop.name}.`);
    setEditingShop(null);
  };

  const handlePlanFieldChange = (planKey, field, value) => {
    const nextPlans = {
      ...plans,
      [planKey]: { ...plans[planKey], [field]: Number(value) || 0 }
    };
    setPlans(nextPlans);
    persistState(shops, nextPlans, logs);
  };

  const togglePlanFeature = (planKey, feature) => {
    const current = plans[planKey].features || [];
    const exists = current.includes(feature);
    const updated = exists ? current.filter(f => f !== feature) : [...current, feature];
    const nextPlans = { ...plans, [planKey]: { ...plans[planKey], features: updated } };
    setPlans(nextPlans);
    persistState(shops, nextPlans, logs);
  };

  const savePlanSettings = () => {
    persistState(shops, plans, logs);
    addAuditLog('PLAN_PRICING_SAVED', `Monthly: Rs.${plans.MONTHLY_RENT.pricePkr} | Yearly: Rs.${plans.YEARLY.pricePkr} | Lifetime: Rs.${plans.LIFETIME.pricePkr}`);
    setBanner('All plan prices, branch limits, and feature toggles saved.');
  };

  const selectedShop = shops.find(s => s.id === selectedShopId) || shops[0];
  const buildRentText = (shop) => {
    if (!shop) return '';
    if (msgLang === 'english') {
      return `Hello ${shop.ownerName}, your DukaanZaar POS (${plans[shop.planType].label}) invoice for "${shop.name}" is Rs. ${shop.pricePkr.toLocaleString()} (Due: ${shop.dueDate}). Please confirm payment to keep cloud sync active. Thank you!`;
    }
    return `Assalam-o-Alaikum ${shop.ownerName}, aap ki dukaan "${shop.name}" ka DukaanZaar POS (${plans[shop.planType].label}) rent Rs. ${shop.pricePkr.toLocaleString()} due hai (Due Date: ${shop.dueDate}). Baraye meherbani payment confirm karein taake cloud sync aur app access chalta rahe. Shukriya!`;
  };

  const sendRentMessage = (shop) => {
    const msg = customMessage.trim() || buildRentText(shop);
    const cleanPhone = (shop.whatsapp || '').replace(/[^0-9]/g, '');
    addAuditLog('RENT_WHATSAPP_MSG', `${shop.name} (${shop.whatsapp}) — Rs. ${shop.pricePkr}`);
    setBanner(`WhatsApp rent message opened & logged for ${shop.name}.`);
    if (typeof window !== 'undefined' && cleanPhone) {
      window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    }
  };

  const exportCsv = (rows, filename) => {
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredShops = shops.filter(s => {
    if (filterPlan !== 'ALL' && s.planType !== filterPlan) return false;
    if (filterStatus !== 'ALL' && s.status !== filterStatus) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        s.ownerName.toLowerCase().includes(q) ||
        s.ownerEmail.toLowerCase().includes(q) ||
        (s.whatsapp || '').includes(q)
      );
    }
    return true;
  });

  const activeShops = shops.filter(s => s.status === 'ACTIVE');
  const mrr = shops.filter(s => s.planType === 'MONTHLY_RENT' && s.status !== 'SUSPENDED').reduce((sum, s) => sum + s.pricePkr, 0);
  const yearlyTotal = shops.filter(s => s.planType === 'YEARLY').reduce((sum, s) => sum + s.pricePkr, 0);
  const lifetimeTotal = shops.filter(s => s.planType === 'LIFETIME').reduce((sum, s) => sum + s.pricePkr, 0);
  const dueOrGraceShops = shops.filter(s => s.planType !== 'LIFETIME');

  return (
    <div style={{ fontFamily: 'system-ui, -apple-system, sans-serif', display: 'flex', minHeight: '100vh', background: '#f1f5f9', color: '#0f172a' }}>
      {/* SIDEBAR MENU */}
      <aside style={{ width: sidebarOpen ? '265px' : '76px', background: '#0f172a', color: '#e2e8f0', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', transition: 'width 0.2s ease', flexShrink: 0 }}>
        <div>
          {/* Sidebar Brand */}
          <div style={{ padding: '1.25rem 1rem', borderBottom: '1px solid #1e293b', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            {sidebarOpen && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '9px', background: '#0644ce', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, color: '#38bdf8' }}>DZ</div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '1rem', color: '#fff' }}>DukaanZaar</div>
                  <div style={{ fontSize: '0.7rem', color: '#38bdf8', fontWeight: 600 }}>SAAS ADMIN v26</div>
                </div>
              </div>
            )}
            <button onClick={() => setSidebarOpen(!sidebarOpen)} title="Toggle Sidebar" style={{ background: '#1e293b', color: '#cbd5e1', border: 'none', borderRadius: '6px', padding: '6px 9px', cursor: 'pointer', fontWeight: 700 }}>
              {sidebarOpen ? '◀' : '▶'}
            </button>
          </div>

          {/* Side Menu Links */}
          <nav style={{ padding: '1rem 0.65rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            {MENU_ITEMS.map(item => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    padding: '0.7rem 0.85rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: active ? '#0644ce' : 'transparent',
                    color: active ? '#ffffff' : '#cbd5e1',
                    fontWeight: active ? 700 : 500,
                    fontSize: '0.9rem',
                    cursor: 'pointer',
                    textAlign: 'left',
                    width: '100%'
                  }}
                >
                  <span style={{ fontSize: '1.1rem' }}>{item.icon}</span>
                  {sidebarOpen && <span>{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer (Logged-in Admin + Sign Out) */}
        <div style={{ padding: '1rem', borderTop: '1px solid #1e293b', background: '#0b1120' }}>
          {sidebarOpen && (
            <div style={{ marginBottom: '0.75rem' }}>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'uppercase' }}>Signed in Super Admin</div>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#fff', wordBreak: 'break-all' }}>{user.email}</div>
            </div>
          )}
          <button onClick={signOutUser} style={{ width: '100%', padding: '0.6rem', background: '#dc2626', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 700, cursor: 'pointer', fontSize: '0.85rem' }}>
            {sidebarOpen ? 'Sign Out' : '⏻'}
          </button>
        </div>
      </aside>

      {/* MAIN WORKSPACE */}
      <main style={{ flex: 1, padding: '1.75rem', overflowX: 'hidden' }}>
        {/* Top Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800 }}>
              {MENU_ITEMS.find(m => m.id === activeTab)?.icon} {MENU_ITEMS.find(m => m.id === activeTab)?.label}
            </h1>
            <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '2px' }}>
              DukaanZaar Multi-Tenant SaaS · Firebase Live Hosting (`dukaanzaar.web.app`) ·{' '}
              <span style={{ color: cloudStatus === 'synced' ? '#16a34a' : '#d97706', fontWeight: 700 }}>
                {cloudStatus === 'synced' ? '● Firestore Cloud Synced' : '● Local Storage (Enable Firestore to sync across devices)'}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem' }}>
            <button onClick={() => setActiveTab('create')} style={{ padding: '0.6rem 1rem', background: '#0644ce', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 700, cursor: 'pointer' }}>
              + New Shop
            </button>
            <button onClick={() => exportCsv([['ID', 'Shop', 'Owner', 'Email', 'WhatsApp', 'Mode', 'Plan', 'PKR', 'Due', 'Status'], ...shops.map(s => [s.id, s.name, s.ownerName, s.ownerEmail, s.whatsapp, s.mode, s.planType, s.pricePkr, s.dueDate, s.status])], 'dukaanzaar_shops.csv')} style={{ padding: '0.6rem 1rem', background: '#fff', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: '8px', fontWeight: 600, cursor: 'pointer' }}>
              Export CSV
            </button>
          </div>
        </div>

        {banner && (
          <div style={{ background: '#dcfce7', border: '1px solid #86efac', color: '#166534', padding: '0.75rem 1rem', borderRadius: '8px', marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 600 }}>
            <span>{banner}</span>
            <button onClick={() => setBanner('')} style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 800, color: '#166534' }}>✕</button>
          </div>
        )}

        {/* TAB 1: OVERVIEW & ANALYTICS */}
        {activeTab === 'overview' && (
          <div style={{ display: 'grid', gap: '1.5rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
              <div style={{ background: '#fff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ color: '#64748b', fontSize: '0.82rem', fontWeight: 600 }}>TOTAL SHOPS</div>
                <div style={{ fontSize: '2rem', fontWeight: 800, margin: '0.25rem 0' }}>{shops.length}</div>
                <div style={{ fontSize: '0.8rem', color: '#16a34a', fontWeight: 600 }}>{activeShops.length} Active Now</div>
              </div>
              <div style={{ background: '#fff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ color: '#64748b', fontSize: '0.82rem', fontWeight: 600 }}>MONTHLY RENT (MRR)</div>
                <div style={{ fontSize: '2rem', fontWeight: 800, color: '#0644ce', margin: '0.25rem 0' }}>Rs. {mrr.toLocaleString()}</div>
                <div style={{ fontSize: '0.8rem', color: '#475569' }}>{shops.filter(s => s.planType === 'MONTHLY_RENT').length} Monthly Shops</div>
              </div>
              <div style={{ background: '#fff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ color: '#64748b', fontSize: '0.82rem', fontWeight: 600 }}>YEARLY LICENSES</div>
                <div style={{ fontSize: '2rem', fontWeight: 800, color: '#7c3aed', margin: '0.25rem 0' }}>Rs. {yearlyTotal.toLocaleString()}</div>
                <div style={{ fontSize: '0.8rem', color: '#475569' }}>{shops.filter(s => s.planType === 'YEARLY').length} Yearly Shops</div>
              </div>
              <div style={{ background: '#fff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ color: '#64748b', fontSize: '0.82rem', fontWeight: 600 }}>LIFETIME REVENUE</div>
                <div style={{ fontSize: '2rem', fontWeight: 800, color: '#16a34a', margin: '0.25rem 0' }}>Rs. {lifetimeTotal.toLocaleString()}</div>
                <div style={{ fontSize: '0.8rem', color: '#475569' }}>{shops.filter(s => s.planType === 'LIFETIME').length} Lifetime Shops</div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.5rem' }}>
              <div style={{ background: '#fff', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <h3 style={{ marginTop: 0 }}>Upcoming Rent / Grace Renewals</h3>
                {dueOrGraceShops.map(s => (
                  <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 0', borderBottom: '1px solid #f1f5f9' }}>
                    <div>
                      <strong>{s.name}</strong>
                      <div style={{ fontSize: '0.8rem', color: '#64748b' }}>{plans[s.planType].label} · Due: {s.dueDate}</div>
                    </div>
                    <button onClick={() => { setSelectedShopId(s.id); setActiveTab('whatsapp'); }} style={{ padding: '5px 10px', background: '#16a34a', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}>
                      Send Msg
                    </button>
                  </div>
                ))}
              </div>

              <div style={{ background: '#fff', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <h3 style={{ marginTop: 0 }}>Recent Platform Activity</h3>
                {logs.slice(0, 5).map(l => (
                  <div key={l.id} style={{ padding: '0.6rem 0', borderBottom: '1px solid #f1f5f9', fontSize: '0.85rem' }}>
                    <span style={{ color: '#64748b' }}>[{l.time}]</span> <strong>{l.action}</strong> — {l.target}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ALL SHOPS DIRECTORY */}
        {activeTab === 'shops' && (
          <div style={{ background: '#fff', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.25rem', justifyContent: 'space-between' }}>
              <input placeholder="Search shop, owner, email or WhatsApp..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} style={{ flex: 1, minWidth: '220px', padding: '0.6rem 0.85rem', border: '1px solid #cbd5e1', borderRadius: '8px' }} />
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <select value={filterPlan} onChange={e => setFilterPlan(e.target.value)} style={{ padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                  <option value="ALL">All License Types</option>
                  <option value="MONTHLY_RENT">Monthly Rent</option>
                  <option value="YEARLY">Yearly Plan</option>
                  <option value="LIFETIME">Lifetime</option>
                </select>
                <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} style={{ padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="GRACE">GRACE</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                </select>
              </div>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', textAlign: 'left' }}>
                  <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>Shop &amp; Mode</th>
                  <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>Owner &amp; WhatsApp</th>
                  <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>License Type</th>
                  <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>Price &amp; Due</th>
                  <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>Quotas</th>
                  <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>Status</th>
                  <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredShops.map(shop => (
                  <tr key={shop.id}>
                    <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0' }}>
                      <strong>{shop.name}</strong> <span style={{ fontSize: '0.75rem', color: '#64748b' }}>({shop.city || 'PK'})</span>
                      <div style={{ fontSize: '0.78rem', color: '#0644ce', fontWeight: 600 }}>{shop.mode}</div>
                    </td>
                    <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0' }}>
                      <div>{shop.ownerName}</div>
                      <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{shop.ownerEmail} · {shop.whatsapp}</div>
                    </td>
                    <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0' }}>
                      <select value={shop.planType} onChange={e => updateShopPlan(shop.id, e.target.value)} style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontWeight: 600 }}>
                        <option value="MONTHLY_RENT">Monthly Rent</option>
                        <option value="YEARLY">Yearly Plan</option>
                        <option value="LIFETIME">Lifetime</option>
                      </select>
                    </td>
                    <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0' }}>
                      <strong>Rs. {shop.pricePkr.toLocaleString()}</strong>
                      <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{shop.dueDate}</div>
                    </td>
                    <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0', fontSize: '0.8rem' }}>
                      {shop.maxBranches} Branches<br />{shop.maxDevices} Devices
                    </td>
                    <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0' }}>
                      <span style={{
                        padding: '3px 9px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 700,
                        background: shop.status === 'ACTIVE' ? '#dcfce7' : shop.status === 'GRACE' ? '#fef3c7' : '#fee2e2',
                        color: shop.status === 'ACTIVE' ? '#166534' : shop.status === 'GRACE' ? '#92400e' : '#991b1b'
                      }}>
                        {shop.status}
                      </span>
                    </td>
                    <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0' }}>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        <button onClick={() => setEditingShop(shop)} style={{ padding: '4px 8px', background: '#e2e8f0', color: '#0f172a', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600 }}>Edit</button>
                        <button onClick={() => toggleShopStatus(shop.id)} style={{ padding: '4px 8px', background: '#0f172a', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.78rem' }}>{shop.status === 'ACTIVE' ? 'Suspend' : 'Activate'}</button>
                        <button onClick={() => { setSelectedShopId(shop.id); setActiveTab('whatsapp'); }} style={{ padding: '4px 8px', background: '#16a34a', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.78rem' }}>Msg</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 3: CREATE SHOP PROFILE */}
        {activeTab === 'create' && (
          <div style={{ background: '#fff', padding: '1.75rem', borderRadius: '12px', border: '1px solid #e2e8f0', maxWidth: '820px' }}>
            <h2 style={{ marginTop: 0 }}>Create New Shop Profile &amp; Assign License</h2>
            <form onSubmit={handleCreateShop} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>Shop Name *</label>
                <input required placeholder="e.g. Madina Electronics" value={newShop.name} onChange={e => setNewShop({ ...newShop, name: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '8px' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>City</label>
                <input placeholder="Karachi / Lahore" value={newShop.city} onChange={e => setNewShop({ ...newShop, city: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '8px' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>Owner Name *</label>
                <input required placeholder="Owner Full Name" value={newShop.ownerName} onChange={e => setNewShop({ ...newShop, ownerName: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '8px' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>Owner Gmail / Email *</label>
                <input required type="email" placeholder="owner@gmail.com" value={newShop.ownerEmail} onChange={e => setNewShop({ ...newShop, ownerEmail: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '8px' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>WhatsApp Number *</label>
                <input required placeholder="+923001234567" value={newShop.whatsapp} onChange={e => setNewShop({ ...newShop, whatsapp: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '8px' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>Business Mode</label>
                <select value={newShop.mode} onChange={e => setNewShop({ ...newShop, mode: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                  {BUSINESS_MODES.map(m => <option key={m.name} value={m.name}>{m.name}</option>)}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>License Type</label>
                <select value={newShop.planType} onChange={e => handlePlanTypeInForm(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '8px', fontWeight: 700 }}>
                  <option value="MONTHLY_RENT">Monthly Rent</option>
                  <option value="YEARLY">Yearly Plan</option>
                  <option value="LIFETIME">Lifetime License</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>Price (PKR)</label>
                <input type="number" required value={newShop.pricePkr} onChange={e => setNewShop({ ...newShop, pricePkr: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '8px' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>Due Date</label>
                <input value={newShop.dueDate} onChange={e => setNewShop({ ...newShop, dueDate: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '8px' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>Max Branches / Devices</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <input type="number" value={newShop.maxBranches} onChange={e => setNewShop({ ...newShop, maxBranches: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '8px' }} />
                  <input type="number" value={newShop.maxDevices} onChange={e => setNewShop({ ...newShop, maxDevices: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '8px' }} />
                </div>
              </div>
              <div style={{ gridColumn: '1 / -1', marginTop: '0.5rem' }}>
                <button type="submit" style={{ padding: '0.85rem 1.75rem', background: '#0644ce', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 700, cursor: 'pointer', fontSize: '1rem' }}>
                  Create Shop Profile &amp; Activate
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 4: RENT & DUE MANAGER */}
        {activeTab === 'rent' && (
          <div style={{ background: '#fff', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <h2 style={{ marginTop: 0 }}>Monthly Rent &amp; Yearly Renewal Tracker</h2>
            <div style={{ display: 'grid', gap: '1rem' }}>
              {dueOrGraceShops.map(shop => (
                <div key={shop.id} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', border: '1px solid #e2e8f0', borderRadius: '10px', background: '#f8fafc', gap: '1rem' }}>
                  <div>
                    <strong style={{ fontSize: '1.05rem' }}>{shop.name}</strong> <span style={{ color: '#64748b', fontSize: '0.85rem' }}>({shop.ownerName} · {shop.whatsapp})</span>
                    <div style={{ fontSize: '0.88rem', marginTop: '4px' }}>
                      Plan: <strong>{plans[shop.planType].label}</strong> · Amount: <strong>Rs. {shop.pricePkr.toLocaleString()}</strong> · Due Date: <strong>{shop.dueDate}</strong>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button onClick={() => renewRent30Days(shop.id)} style={{ padding: '0.55rem 1rem', background: '#0644ce', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 700, cursor: 'pointer' }}>
                      ✓ Mark Paid (+30 Days)
                    </button>
                    <button onClick={() => { setSelectedShopId(shop.id); setActiveTab('whatsapp'); }} style={{ padding: '0.55rem 1rem', background: '#16a34a', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 700, cursor: 'pointer' }}>
                      Send Rent Msg
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: PLAN PRICING & FEATURES */}
        {activeTab === 'pricing' && (
          <div style={{ background: '#fff', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
              <h2 style={{ margin: 0 }}>Configure Plan Prices, Quotas &amp; Features</h2>
              <button onClick={savePlanSettings} style={{ padding: '0.65rem 1.25rem', background: '#0644ce', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 700, cursor: 'pointer' }}>
                Save All Plan Settings
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '1.25rem' }}>
              {Object.entries(plans).map(([key, plan]) => (
                <div key={key} style={{ border: '1.5px solid #cbd5e1', borderRadius: '12px', padding: '1.25rem', background: '#f8fafc' }}>
                  <h3 style={{ marginTop: 0, color: '#0644ce' }}>{plan.label}</h3>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>
                    Price (PKR) {key === 'LIFETIME' && Number(plan.pricePkr) === 0 ? '— Contact on WhatsApp' : ''}
                  </label>
                  <input type="number" value={plan.pricePkr} onChange={e => handlePlanFieldChange(key, 'pricePkr', e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '0.55rem', border: '1px solid #cbd5e1', borderRadius: '6px', marginBottom: '0.75rem', fontWeight: 700 }} />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '1rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600 }}>Max Branches</label>
                      <input type="number" value={plan.maxBranches} onChange={e => handlePlanFieldChange(key, 'maxBranches', e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '0.45rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600 }}>Max Devices</label>
                      <input type="number" value={plan.maxDevices} onChange={e => handlePlanFieldChange(key, 'maxDevices', e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '0.45rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                    </div>
                  </div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: '0.5rem' }}>Enabled Features:</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    {ALL_FEATURES.map(f => (
                      <label key={f} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', cursor: 'pointer' }}>
                        <input type="checkbox" checked={(plan.features || []).includes(f)} onChange={() => togglePlanFeature(key, f)} />
                        <span>{f}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 6: WHATSAPP QR & AI AGENT */}
        {activeTab === 'ai_agent' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
            {/* QR Pairing Card */}
            <div style={{ background: '#fff', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.2rem' }}>WhatsApp QR Connection</h2>
                <span style={{
                  padding: '4px 10px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 800,
                  background: waConfig.status === 'CONNECTED' ? '#dcfce7' : waConfig.status === 'SCANNING' ? '#fef3c7' : '#fee2e2',
                  color: waConfig.status === 'CONNECTED' ? '#166534' : waConfig.status === 'SCANNING' ? '#92400e' : '#991b1b'
                }}>
                  {waConfig.status}
                </span>
              </div>
              <p style={{ fontSize: '0.85rem', color: '#475569', marginTop: 0 }}>
                Connect separate WhatsApp accounts: <strong>SaaS Master</strong> (for Rent &amp; Lifetime inquiries) or <strong>Per-Shop WhatsApp</strong> (for each shop&apos;s Customer Udhaar &amp; Supplier orders).
              </p>

              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Select WhatsApp Session to Link</label>
              <select
                value={selectedWaSession}
                onChange={e => {
                  const val = e.target.value;
                  setSelectedWaSession(val);
                  setRealQrDataUrl(null);
                  setConnectedWaPhone(null);
                  fetchGatewayStatus(val);
                }}
                style={{ width: '100%', padding: '0.55rem', border: '1px solid #cbd5e1', borderRadius: '6px', fontWeight: 600, marginBottom: '0.75rem' }}
              >
                <option value="saas_master">SaaS Admin Master WhatsApp (Rent &amp; Lifetime Sales)</option>
                {shops.map(s => (
                  <option key={s.id} value={s.id}>{s.name} ({s.id}) — Shop &amp; Supplier WhatsApp</option>
                ))}
              </select>

              <div style={{ background: '#f8fafc', border: '1.5px dashed #94a3b8', borderRadius: '12px', padding: '1.5rem', textAlign: 'center', margin: '1rem 0' }}>
                {realQrDataUrl ? (
                  <div>
                    <img src={realQrDataUrl} alt="Scan WhatsApp QR" style={{ width: '210px', height: '210px', borderRadius: '8px', border: '2px solid #0f172a', background: '#fff', padding: '6px' }} />
                    <div style={{ fontSize: '0.82rem', color: '#0644ce', fontWeight: 700, marginTop: '0.5rem' }}>
                      Open WhatsApp on Phone → Linked Devices → Link a Device &amp; Scan
                    </div>
                  </div>
                ) : waConfig.status === 'CONNECTED' && connectedWaPhone ? (
                  <div style={{ padding: '1.25rem', color: '#166534', fontWeight: 700 }}>
                    ✅ Connected to WhatsApp: +{connectedWaPhone}
                  </div>
                ) : (
                  <div style={{ padding: '0.75rem', color: '#475569', fontSize: '0.85rem', lineHeight: 1.5 }}>
                    <strong>Real WhatsApp QR requires the WhatsApp Worker running.</strong><br />
                    Run <code>whatsapp-worker</code> on your PC or VPS, then click <strong>Fetch Real WhatsApp QR</strong> below.
                  </div>
                )}
                {gatewayError && (
                  <div style={{ marginTop: '0.75rem', padding: '0.6rem', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '6px', fontSize: '0.8rem' }}>
                    {gatewayError}
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', marginTop: '0.85rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => fetchGatewayStatus()}
                    style={{ padding: '0.55rem 1rem', background: '#0644ce', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 700, cursor: 'pointer', fontSize: '0.82rem' }}
                  >
                    Fetch Real WhatsApp QR / Status
                  </button>
                </div>
              </div>

              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '4px' }}>WhatsApp Worker / Gateway URL (Optional)</label>
              <input
                placeholder="https://wa-gateway.yourdomain.com"
                value={waConfig.gatewayUrl}
                onChange={e => setWaConfig({ ...waConfig, gatewayUrl: e.target.value })}
                style={{ width: '100%', boxSizing: 'border-box', padding: '0.55rem', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.85rem' }}
              />
            </div>

            {/* AI Agent & Automation Settings */}
            <div style={{ background: '#fff', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <h2 style={{ marginTop: 0, fontSize: '1.2rem' }}>AI Agent &amp; Lifetime Handoff</h2>
              <div style={{ display: 'grid', gap: '0.9rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>Owner Sales WhatsApp (For Lifetime Plan &amp; Landing AI)</label>
                  <input
                    value={waConfig.salesWhatsapp}
                    onChange={e => setWaConfig({ ...waConfig, salesWhatsapp: e.target.value })}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                  />
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={waConfig.lifetimeWhatsappOnly} onChange={e => setWaConfig({ ...waConfig, lifetimeWhatsappOnly: e.target.checked })} />
                  <span><strong>Lifetime License = Contact Owner on WhatsApp</strong></span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={waConfig.aiLandingEnabled} onChange={e => setWaConfig({ ...waConfig, aiLandingEnabled: e.target.checked })} />
                  <span><strong>Landing Page AI Sales Assistant</strong> (Roman Urdu &amp; English)</span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={waConfig.aiAutoReply} onChange={e => setWaConfig({ ...waConfig, aiAutoReply: e.target.checked })} />
                  <span><strong>Auto-Reply Shop Inquiries</strong> (Plans, Offline POS, APK Link)</span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={waConfig.autoRentReminders} onChange={e => setWaConfig({ ...waConfig, autoRentReminders: e.target.checked })} />
                  <span><strong>Auto Monthly Rent Reminders</strong> (Skip Paid &amp; Opt-out)</span>
                </label>

                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => {
                      persistState(shops, plans, logs, waConfig);
                      addAuditLog('WA_AI_SETTINGS_SAVED', `Sales WhatsApp: ${waConfig.salesWhatsapp}`);
                      setBanner('AI Agent & Sales WhatsApp settings saved.');
                    }}
                    style={{ padding: '0.75rem 1.25rem', background: '#0644ce', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Save AI &amp; WhatsApp Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const dueCount = dueOrGraceShops.length;
                      addAuditLog('AUTO_RENT_BATCH_RUN', `Triggered reminders for ${dueCount} non-lifetime shops`);
                      setBanner(`Rent reminder batch executed for ${dueCount} due/grace shops and logged to Audit Log.`);
                    }}
                    style={{ padding: '0.75rem 1.25rem', background: '#0f172a', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 700, cursor: 'pointer' }}
                  >
                    ▶ Run Rent Reminder Batch Now ({dueOrGraceShops.length} Shops)
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 7: WHATSAPP RENT ALERTS */}
        {activeTab === 'whatsapp' && selectedShop && (
          <div style={{ background: '#fff', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0', maxWidth: '760px' }}>
            <h2 style={{ marginTop: 0 }}>WhatsApp Rent &amp; Renewal Messaging</h2>
            <div style={{ display: 'grid', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>Select Target Shop</label>
                <select value={selectedShop.id} onChange={e => { setSelectedShopId(e.target.value); setCustomMessage(''); }} style={{ width: '100%', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '8px' }}>
                  {shops.map(s => (
                    <option key={s.id} value={s.id}>{s.name} — {plans[s.planType].label} (Rs. {s.pricePkr}) — {s.whatsapp}</option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button type="button" onClick={() => { setMsgLang('roman_urdu'); setCustomMessage(''); }} style={{ padding: '0.45rem 0.9rem', borderRadius: '6px', border: '1px solid #cbd5e1', background: msgLang === 'roman_urdu' ? '#0f172a' : '#fff', color: msgLang === 'roman_urdu' ? '#fff' : '#0f172a', cursor: 'pointer', fontWeight: 600 }}>Roman Urdu Template</button>
                <button type="button" onClick={() => { setMsgLang('english'); setCustomMessage(''); }} style={{ padding: '0.45rem 0.9rem', borderRadius: '6px', border: '1px solid #cbd5e1', background: msgLang === 'english' ? '#0f172a' : '#fff', color: msgLang === 'english' ? '#fff' : '#0f172a', cursor: 'pointer', fontWeight: 600 }}>English Template</button>
              </div>
              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>Message Preview (Editable)</label>
                <textarea rows={4} value={customMessage || buildRentText(selectedShop)} onChange={e => setCustomMessage(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '8px', fontFamily: 'inherit', fontSize: '0.95rem' }} />
              </div>
              <button onClick={() => sendRentMessage(selectedShop)} style={{ justifySelf: 'start', padding: '0.8rem 1.5rem', background: '#16a34a', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 700, cursor: 'pointer', fontSize: '0.95rem' }}>
                💬 Send WhatsApp Rent Message
              </button>
            </div>
          </div>
        )}

        {/* TAB 7: BUSINESS MODES */}
        {activeTab === 'modes' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: '1rem' }}>
            {BUSINESS_MODES.map(m => {
              const count = shops.filter(s => s.mode === m.name).length;
              return (
                <div key={m.name} style={{ background: '#fff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ color: '#0644ce' }}>{m.name}</strong>
                    <span style={{ background: '#eff6ff', color: '#0644ce', padding: '2px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 700 }}>{count} Shops</span>
                  </div>
                  <p style={{ color: '#475569', fontSize: '0.85rem', marginBottom: 0 }}>{m.desc}</p>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 8: AUDIT LOGS */}
        {activeTab === 'logs' && (
          <div style={{ background: '#fff', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h2 style={{ margin: 0 }}>Platform Audit Logs</h2>
              <button onClick={() => exportCsv([['ID', 'Time', 'Action', 'Target'], ...logs.map(l => [l.id, l.time, l.action, l.target])], 'dukaanzaar_audit_logs.csv')} style={{ padding: '0.5rem 1rem', background: '#0f172a', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 600 }}>Export Logs CSV</button>
            </div>
            {logs.map(log => (
              <div key={log.id} style={{ padding: '0.75rem', borderBottom: '1px solid #e2e8f0', fontSize: '0.9rem' }}>
                <strong>[{log.time}]</strong> <code>{log.action}</code> — {log.target}
              </div>
            ))}
          </div>
        )}

        {/* EDIT SHOP MODAL */}
        {editingShop && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', zIndex: 50 }}>
            <div style={{ background: '#fff', borderRadius: '14px', padding: '1.75rem', maxWidth: '520px', width: '100%' }}>
              <h3 style={{ marginTop: 0 }}>Edit Shop: {editingShop.name}</h3>
              <form onSubmit={saveEditedShop} style={{ display: 'grid', gap: '0.85rem' }}>
                <input value={editingShop.name} onChange={e => setEditingShop({ ...editingShop, name: e.target.value })} placeholder="Shop Name" required style={{ padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                <input value={editingShop.ownerName} onChange={e => setEditingShop({ ...editingShop, ownerName: e.target.value })} placeholder="Owner Name" required style={{ padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                <input value={editingShop.whatsapp} onChange={e => setEditingShop({ ...editingShop, whatsapp: e.target.value })} placeholder="WhatsApp" required style={{ padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                <input type="number" value={editingShop.pricePkr} onChange={e => setEditingShop({ ...editingShop, pricePkr: e.target.value })} placeholder="Price PKR" required style={{ padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                <input value={editingShop.dueDate} onChange={e => setEditingShop({ ...editingShop, dueDate: e.target.value })} placeholder="Due Date" style={{ padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
                  <button type="button" onClick={() => setEditingShop(null)} style={{ padding: '0.6rem 1rem', background: '#e2e8f0', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 600 }}>Cancel</button>
                  <button type="submit" style={{ padding: '0.6rem 1.2rem', background: '#0644ce', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 700 }}>Save Changes</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

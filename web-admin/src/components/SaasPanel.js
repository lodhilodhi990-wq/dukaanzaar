import { useState, useEffect } from 'react';
import AuthGate from './AuthGate';

const STORAGE_KEY = 'dukaanzaar_saas_state_v1';

const BUSINESS_MODES = [
  'Tech & Mobile Accessories',
  'General Store / Kiryana',
  'Medical Store / Pharmacy',
  'Garments & Shoes',
  'Bakery & Mithai',
  'Restaurant & Cafe',
  'Custom Business'
];

const DEFAULT_PLANS = {
  MONTHLY_RENT: {
    label: 'Monthly Rent',
    pricePkr: 2500,
    maxBranches: 2,
    maxDevices: 4,
    features: ['Offline Android POS', 'Cloud Sync & Backup', 'WhatsApp Rent Alerts', 'QR Product Labels', '58/80mm Thermal Print']
  },
  YEARLY: {
    label: 'Yearly Plan',
    pricePkr: 24000,
    maxBranches: 5,
    maxDevices: 10,
    features: ['All Monthly Features', '2 Months Free Discount', 'Multi-Branch Stock Transfer', 'Roman Urdu Voice Cart', 'Priority Support']
  },
  LIFETIME: {
    label: 'Lifetime License',
    pricePkr: 65000,
    maxBranches: 15,
    maxDevices: 30,
    features: ['One-Time Payment', 'Unlimited Offline Billing', 'Dedicated Cloud Tenant', 'Custom Shop Branding', 'All 7 Business Modes']
  }
};

const DEFAULT_SHOPS = [
  {
    id: 'SHOP-101',
    name: 'Shop Alpha Electronics',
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
  { id: 'LOG-1', action: 'SHOP_CREATED', target: 'Shop Alpha Electronics (Monthly Rent)', time: '2026-11-28 09:00' },
  { id: 'LOG-2', action: 'RENT_REMINDER_SENT', target: 'Beta Grocery Mart (+923217654321)', time: '2026-11-28 11:30' }
];

export default function SaasPanel() {
  return (
    <AuthGate requiredRole="superadmin" title="DukaanZaar SaaS Control Panel">
      <SaasPanelContent />
    </AuthGate>
  );
}

function SaasPanelContent() {
  const [activeTab, setActiveTab] = useState('shops');
  const [shops, setShops] = useState(DEFAULT_SHOPS);
  const [plans, setPlans] = useState(DEFAULT_PLANS);
  const [logs, setLogs] = useState(DEFAULT_LOGS);
  const [filterPlan, setFilterPlan] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [banner, setBanner] = useState('');

  // Create Shop form state
  const [newShop, setNewShop] = useState({
    name: '',
    ownerName: '',
    ownerEmail: '',
    whatsapp: '+92',
    mode: BUSINESS_MODES[0],
    planType: 'MONTHLY_RENT',
    pricePkr: DEFAULT_PLANS.MONTHLY_RENT.pricePkr,
    dueDate: '2026-12-28',
    maxBranches: 2,
    maxDevices: 4
  });

  // Rent Messaging state
  const [selectedShopId, setSelectedShopId] = useState('SHOP-101');
  const [customMessage, setCustomMessage] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.shops) setShops(parsed.shops);
        if (parsed.plans) setPlans(parsed.plans);
        if (parsed.logs) setLogs(parsed.logs);
      }
    } catch {
      // ignore storage parse error
    }
  }, []);

  const persistState = (nextShops, nextPlans, nextLogs) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        shops: nextShops,
        plans: nextPlans,
        logs: nextLogs
      }));
    } catch {
      // ignore storage quota error
    }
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
    setBanner(`Shop "${created.name}" created successfully under ${plans[created.planType].label}.`);
    setNewShop({
      name: '',
      ownerName: '',
      ownerEmail: '',
      whatsapp: '+92',
      mode: BUSINESS_MODES[0],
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
    setBanner(`${target.name} is now ${target.status}.`);
  };

  const handlePlanPriceChange = (planKey, field, value) => {
    const nextPlans = {
      ...plans,
      [planKey]: {
        ...plans[planKey],
        [field]: Number(value) || 0
      }
    };
    setPlans(nextPlans);
    persistState(shops, nextPlans, logs);
  };

  const savePlanSettings = () => {
    persistState(shops, plans, logs);
    addAuditLog('PLAN_PRICING_SAVED', `Monthly: Rs.${plans.MONTHLY_RENT.pricePkr} | Yearly: Rs.${plans.YEARLY.pricePkr} | Lifetime: Rs.${plans.LIFETIME.pricePkr}`);
    setBanner('Plan pricing & feature limits saved.');
  };

  const selectedShop = shops.find(s => s.id === selectedShopId) || shops[0];
  const defaultRentText = selectedShop
    ? `Assalam-o-Alaikum ${selectedShop.ownerName}, aap ki dukaan "${selectedShop.name}" ka DukaanZaar POS (${plans[selectedShop.planType].label}) bill Rs. ${selectedShop.pricePkr.toLocaleString()} due hai (Due Date: ${selectedShop.dueDate}). Baraye meherbani renewal confirm karein taake cloud sync aur app access chalta rahe. Shukriya!`
    : '';

  const sendRentMessage = (shop) => {
    const msg = customMessage.trim() || defaultRentText;
    const cleanPhone = (shop.whatsapp || '').replace(/[^0-9]/g, '');
    addAuditLog('RENT_WHATSAPP_MSG', `${shop.name} (${shop.whatsapp}) — Rs. ${shop.pricePkr}`);
    setBanner(`Rent reminder logged for ${shop.name} (${shop.whatsapp}).`);
    if (typeof window !== 'undefined' && cleanPhone) {
      window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    }
  };

  const filteredShops = shops.filter(s => {
    if (filterPlan !== 'ALL' && s.planType !== filterPlan) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return s.name.toLowerCase().includes(q) || s.ownerName.toLowerCase().includes(q) || s.ownerEmail.toLowerCase().includes(q);
    }
    return true;
  });

  const activeCount = shops.filter(s => s.status === 'ACTIVE').length;
  const rentCount = shops.filter(s => s.planType === 'MONTHLY_RENT').length;
  const yearlyCount = shops.filter(s => s.planType === 'YEARLY').length;
  const lifetimeCount = shops.filter(s => s.planType === 'LIFETIME').length;

  return (
    <div style={{ fontFamily: 'system-ui, -apple-system, sans-serif', background: '#f1f5f9', minHeight: '100vh', padding: '1.5rem' }}>
      <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', gap: '1rem' }}>
          <div>
            <h1 style={{ margin: 0, color: '#0f172a', fontSize: '1.75rem' }}>DukaanZaar SaaS Control Panel</h1>
            <p style={{ margin: '0.25rem 0 0 0', color: '#475569', fontSize: '0.9rem' }}>
              Create Shop Profiles · Manage Monthly Rent / Yearly / Lifetime Licenses · Set Plan Pricing · Send Rent Messages
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {[
              { id: 'shops', label: 'Shops & Licenses' },
              { id: 'pricing', label: 'Plan Prices & Features' },
              { id: 'messaging', label: 'Rent Messaging' },
              { id: 'logs', label: 'Audit Log' }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: '0.6rem 1rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: activeTab === tab.id ? '#0644ce' : '#fff',
                  color: activeTab === tab.id ? '#fff' : '#1e293b',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {banner && (
          <div style={{ background: '#dcfce7', border: '1px solid #86efac', color: '#166534', padding: '0.75rem 1rem', borderRadius: '8px', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>{banner}</span>
            <button onClick={() => setBanner('')} style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 'bold', color: '#166534' }}>✕</button>
          </div>
        )}

        {/* KPI Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
          <div style={{ background: '#fff', padding: '1rem 1.25rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
            <div style={{ color: '#64748b', fontSize: '0.85rem' }}>Total Shops ({activeCount} Active)</div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0f172a' }}>{shops.length}</div>
          </div>
          <div style={{ background: '#fff', padding: '1rem 1.25rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
            <div style={{ color: '#64748b', fontSize: '0.85rem' }}>Monthly Rent Shops</div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0644ce' }}>{rentCount}</div>
          </div>
          <div style={{ background: '#fff', padding: '1rem 1.25rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
            <div style={{ color: '#64748b', fontSize: '0.85rem' }}>Yearly Plan Shops</div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#7c3aed' }}>{yearlyCount}</div>
          </div>
          <div style={{ background: '#fff', padding: '1rem 1.25rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
            <div style={{ color: '#64748b', fontSize: '0.85rem' }}>Lifetime License Shops</div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#16a34a' }}>{lifetimeCount}</div>
          </div>
        </div>

        {/* TAB 1: SHOPS & LICENSES */}
        {activeTab === 'shops' && (
          <div style={{ display: 'grid', gap: '1.5rem' }}>
            {/* Create Shop Form */}
            <div style={{ background: '#fff', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <h2 style={{ marginTop: 0, fontSize: '1.2rem', color: '#0f172a' }}>+ Create New Shop Profile</h2>
              <form onSubmit={handleCreateShop} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.85rem' }}>
                <input placeholder="Shop Name *" required value={newShop.name} onChange={e => setNewShop({ ...newShop, name: e.target.value })} style={{ padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                <input placeholder="Owner Name *" required value={newShop.ownerName} onChange={e => setNewShop({ ...newShop, ownerName: e.target.value })} style={{ padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                <input type="email" placeholder="Owner Gmail / Email *" required value={newShop.ownerEmail} onChange={e => setNewShop({ ...newShop, ownerEmail: e.target.value })} style={{ padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                <input placeholder="WhatsApp (+92...)" required value={newShop.whatsapp} onChange={e => setNewShop({ ...newShop, whatsapp: e.target.value })} style={{ padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                <select value={newShop.mode} onChange={e => setNewShop({ ...newShop, mode: e.target.value })} style={{ padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px' }}>
                  {BUSINESS_MODES.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
                <select value={newShop.planType} onChange={e => handlePlanTypeInForm(e.target.value)} style={{ padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px', fontWeight: 600 }}>
                  <option value="MONTHLY_RENT">Monthly Rent</option>
                  <option value="YEARLY">Yearly Plan</option>
                  <option value="LIFETIME">Lifetime License</option>
                </select>
                <input type="number" placeholder="Price (PKR)" required value={newShop.pricePkr} onChange={e => setNewShop({ ...newShop, pricePkr: e.target.value })} style={{ padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                <input placeholder="Due Date (YYYY-MM-DD)" value={newShop.dueDate} onChange={e => setNewShop({ ...newShop, dueDate: e.target.value })} style={{ padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                <button type="submit" style={{ padding: '0.65rem 1rem', background: '#0644ce', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 700, cursor: 'pointer' }}>
                  Create Shop Profile
                </button>
              </form>
            </div>

            {/* All Shops Table */}
            <div style={{ background: '#fff', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', gap: '0.75rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.2rem', color: '#0f172a' }}>All Managed Shops</h2>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <input placeholder="Search shop or owner..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} style={{ padding: '0.5rem 0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                  <select value={filterPlan} onChange={e => setFilterPlan(e.target.value)} style={{ padding: '0.5rem', border: '1px solid #cbd5e1', borderRadius: '6px' }}>
                    <option value="ALL">All Plans</option>
                    <option value="MONTHLY_RENT">Monthly Rent</option>
                    <option value="YEARLY">Yearly Plan</option>
                    <option value="LIFETIME">Lifetime License</option>
                  </select>
                </div>
              </div>

              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', textAlign: 'left' }}>
                    <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>Shop & Mode</th>
                    <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>Owner / WhatsApp</th>
                    <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>License Type</th>
                    <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>Price & Due</th>
                    <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>Status</th>
                    <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredShops.map(shop => (
                    <tr key={shop.id}>
                      <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0' }}>
                        <strong>{shop.name}</strong>
                        <div style={{ fontSize: '0.8rem', color: '#64748b' }}>{shop.id} · {shop.mode}</div>
                      </td>
                      <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0' }}>
                        <div>{shop.ownerName} ({shop.ownerEmail})</div>
                        <div style={{ fontSize: '0.8rem', color: '#475569' }}>{shop.whatsapp}</div>
                      </td>
                      <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0' }}>
                        <select value={shop.planType} onChange={e => updateShopPlan(shop.id, e.target.value)} style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', fontWeight: 600 }}>
                          <option value="MONTHLY_RENT">Monthly Rent</option>
                          <option value="YEARLY">Yearly Plan</option>
                          <option value="LIFETIME">Lifetime</option>
                        </select>
                      </td>
                      <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0' }}>
                        <strong>Rs. {shop.pricePkr.toLocaleString()}</strong>
                        <div style={{ fontSize: '0.8rem', color: '#64748b' }}>Due: {shop.dueDate}</div>
                      </td>
                      <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0' }}>
                        <span style={{
                          padding: '3px 8px',
                          borderRadius: '12px',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          background: shop.status === 'ACTIVE' ? '#dcfce7' : shop.status === 'GRACE' ? '#fef3c7' : '#fee2e2',
                          color: shop.status === 'ACTIVE' ? '#166534' : shop.status === 'GRACE' ? '#92400e' : '#991b1b'
                        }}>
                          {shop.status}
                        </span>
                      </td>
                      <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0', display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <button onClick={() => toggleShopStatus(shop.id)} style={{ padding: '5px 10px', background: '#0f172a', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem' }}>
                          {shop.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                        </button>
                        <button onClick={() => { setSelectedShopId(shop.id); setActiveTab('messaging'); }} style={{ padding: '5px 10px', background: '#16a34a', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem' }}>
                          Rent Msg
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: PLAN PRICING & FEATURES */}
        {activeTab === 'pricing' && (
          <div style={{ background: '#fff', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.25rem', color: '#0f172a' }}>Configure Plan Prices & Limits</h2>
              <button onClick={savePlanSettings} style={{ padding: '0.6rem 1.25rem', background: '#0644ce', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 700, cursor: 'pointer' }}>
                Save Plan Settings
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
              {Object.entries(plans).map(([key, plan]) => (
                <div key={key} style={{ border: '1px solid #cbd5e1', borderRadius: '10px', padding: '1.25rem', background: '#f8fafc' }}>
                  <h3 style={{ marginTop: 0, color: '#0644ce' }}>{plan.label}</h3>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '4px' }}>Price (PKR)</label>
                  <input type="number" value={plan.pricePkr} onChange={e => handlePlanPriceChange(key, 'pricePkr', e.target.value)} style={{ width: '100%', padding: '0.5rem', border: '1px solid #cbd5e1', borderRadius: '6px', marginBottom: '0.75rem' }} />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.75rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600 }}>Max Branches</label>
                      <input type="number" value={plan.maxBranches} onChange={e => handlePlanPriceChange(key, 'maxBranches', e.target.value)} style={{ width: '100%', padding: '0.45rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600 }}>Max Devices</label>
                      <input type="number" value={plan.maxDevices} onChange={e => handlePlanPriceChange(key, 'maxDevices', e.target.value)} style={{ width: '100%', padding: '0.45rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
                    </div>
                  </div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.4rem' }}>Included Features:</div>
                  <ul style={{ margin: 0, paddingLeft: '1.1rem', color: '#334155', fontSize: '0.85rem', lineHeight: '1.6' }}>
                    {plan.features.map(f => <li key={f}>{f}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: RENT & WHATSAPP MESSAGING */}
        {activeTab === 'messaging' && selectedShop && (
          <div style={{ background: '#fff', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <h2 style={{ marginTop: 0, fontSize: '1.25rem', color: '#0f172a' }}>Send SaaS Rent / Renewal WhatsApp Message</h2>
            <div style={{ display: 'grid', gap: '1rem', maxWidth: '720px' }}>
              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>Select Shop:</label>
                <select value={selectedShop.id} onChange={e => { setSelectedShopId(e.target.value); setCustomMessage(''); }} style={{ width: '100%', padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px' }}>
                  {shops.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} — {plans[s.planType].label} (Rs. {s.pricePkr}) — {s.whatsapp}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>Message Preview (Editable):</label>
                <textarea
                  rows={4}
                  value={customMessage || defaultRentText}
                  onChange={e => setCustomMessage(e.target.value)}
                  style={{ width: '100%', padding: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px', fontFamily: 'inherit', fontSize: '0.95rem' }}
                />
              </div>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button onClick={() => sendRentMessage(selectedShop)} style={{ padding: '0.75rem 1.5rem', background: '#16a34a', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 700, cursor: 'pointer' }}>
                  Send WhatsApp Rent Message
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: AUDIT LOG */}
        {activeTab === 'logs' && (
          <div style={{ background: '#fff', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <h2 style={{ marginTop: 0, fontSize: '1.25rem', color: '#0f172a' }}>SaaS Platform Audit Log</h2>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {logs.map(log => (
                <li key={log.id} style={{ padding: '0.75rem', borderBottom: '1px solid #e2e8f0', fontSize: '0.9rem' }}>
                  <strong>[{log.time}]</strong> <code>{log.action}</code> — {log.target}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

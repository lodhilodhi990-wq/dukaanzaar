import { useState, useEffect, useCallback } from 'react';
import Head from 'next/head';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { apiFetch } from '../lib/apiClient';
import AuthGate from './AuthGate';
import ShopOnboardingWizard from './ShopOnboardingWizard';
import {
  BUSINESS_CATEGORIES,
  BUSINESS_TYPES,
  SPECIALIZED_MODULES,
  getBusinessTypeById
} from '../lib/businessRegistry';

function getSaasApiOrigin() {
  if (process.env.NEXT_PUBLIC_SAAS_API_ORIGIN) {
    return process.env.NEXT_PUBLIC_SAAS_API_ORIGIN.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname || '';
    if (host.endsWith('.web.app') || host.endsWith('.firebaseapp.com')) {
      return 'https://dukaanzaarr.vercel.app';
    }
  }
  return '';
}

function getPublicPortalOrigin() {
  if (process.env.NEXT_PUBLIC_PORTAL_ORIGIN) {
    return process.env.NEXT_PUBLIC_PORTAL_ORIGIN.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname || '';
    if (host.endsWith('.web.app') || host.endsWith('.firebaseapp.com')) {
      return 'https://dukaanzaarr.vercel.app';
    }
  }
  return '';
}

const MENU_ITEMS = [
  { id: 'overview', label: 'Overview & Revenue', icon: '📊' },
  { id: 'shops', label: 'All Shops Directory', icon: '🏪' },
  { id: 'create', label: 'Onboard Shop', icon: '➕' },
  { id: 'rent', label: 'Rent & Subscriptions', icon: '💳' },
  { id: 'pricing', label: 'Plans & Restrictions', icon: '🏷️' },
  { id: 'ai_agent', label: 'WhatsApp QR & Worker', icon: '🤖' },
  { id: 'whatsapp', label: 'WhatsApp Rent Alerts', icon: '💬' },
  { id: 'support', label: 'Support Tickets', icon: '🎫' },
  { id: 'taxonomy', label: 'Business Management (25×175)', icon: '🗂️' },
  { id: 'catalogue', label: 'Universal Catalogue & AI Review', icon: '📚' },
  { id: 'devices', label: 'POS Devices & Sync Health', icon: '📱' },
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
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [editingShop, setEditingShop] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const [rentForm, setRentForm] = useState({ tenantId: '', amountPkr: '2500', method: 'EASYPAISA', reference: '', period: '2026-12' });
  const [ticketForm, setTicketForm] = useState({ tenantId: '', subject: '', message: '', priority: 'NORMAL' });
  const [planEdits, setPlanEdits] = useState({});

  // Multi-session Baileys Worker QR state
  const [gatewayUrl, setGatewayUrl] = useState('http://localhost:3005');
  const [workerSecret, setWorkerSecret] = useState('');
  const [selectedWaSession, setSelectedWaSession] = useState('saas_master');
  const [waStatus, setWaStatus] = useState('DISCONNECTED');
  const [qrDataUrl, setQrDataUrl] = useState(null);
  const [connectedPhone, setConnectedPhone] = useState(null);
  const [gatewayError, setGatewayError] = useState('');
  const [salesWhatsapp, setSalesWhatsapp] = useState('+923001234567');
  const [catList, setCatList] = useState(BUSINESS_CATEGORIES);
  const [btList, setBtList] = useState(BUSINESS_TYPES);
  const [modList, setModList] = useState(SPECIALIZED_MODULES);
  const [newCat, setNewCat] = useState({ code: '', name: '', urduName: '', icon: '🏪' });
  const [newBt, setNewBt] = useState({ categoryId: 'CAT-01', name: '', defaultUnits: 'pcs,pack', enabledModules: 'GROCERY' });
  const [newGlobalProd, setNewGlobalProd] = useState({ name: '', brand: '', categoryCode: 'CAT-01', defaultUnit: 'pcs' });

  const loadSaas = useCallback(async () => {
    setError('');
    // Stale-while-revalidate: hydrate cached snapshot immediately so SaaS Panel opens in <20ms
    if (typeof window !== 'undefined') {
      try {
        const cachedRaw = window.localStorage.getItem('dz_saas_snapshot_v1');
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw);
          if (cached?.tenants) {
            setData((prev) => prev || cached);
            const cmap = {};
            for (const p of cached.plans || []) cmap[p.code] = { ...p };
            setPlanEdits((prev) => (Object.keys(prev).length ? prev : cmap));
            setLoading(false);
          }
        }
      } catch {}
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 14000) : null;
    try {
      const origin = getSaasApiOrigin();
      const res = await apiFetch(`${origin}/api/admin/saas`, controller ? { signal: controller.signal } : {});
      setData(res);
      const map = {};
      for (const p of res.plans || []) map[p.code] = { ...p };
      setPlanEdits(map);
      if (typeof window !== 'undefined') {
        try { window.localStorage.setItem('dz_saas_snapshot_v1', JSON.stringify(res)); } catch {}
      }
      // Refresh registry lazily in background (built-in 25x175x15 is already loaded)
      apiFetch(`${origin}/api/business/registry`)
        .then((regRes) => {
          if (regRes?.categories?.length) setCatList(regRes.categories);
          if (regRes?.types?.length) setBtList(regRes.types);
          if (regRes?.modules?.length) setModList(regRes.modules);
        })
        .catch(() => {});
    } catch (err) {
      setError(
        err?.name === 'AbortError'
          ? 'API request timed out. Check that Vercel Root Directory = web-admin and DATABASE_URL is configured.'
          : (err.message || 'Failed to load SaaS data.')
      );
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSaas();
  }, [loadSaas]);

  const runAdminAction = async (action, payload, msg) => {
    setError('');
    setBanner('');
    try {
      await apiFetch(`${getSaasApiOrigin()}/api/admin/saas`, {
        method: 'POST',
        body: JSON.stringify({ action, data: payload })
      });
      if (msg) setBanner(msg);
      await loadSaas();
    } catch (err) {
      setError(err.message || 'Admin action failed');
    }
  };

  const syncPublicPricingToFirestore = async () => {
    try {
      await setDoc(doc(db, 'saas_config', 'public'), {
        salesWhatsapp,
        monthlyPricePkr: Number(planEdits.MONTHLY_RENT?.pricePkr || 2500),
        yearlyPricePkr: Number(planEdits.YEARLY?.pricePkr || 24000),
        lifetimeWhatsappOnly: true,
        updatedBy: user?.email || 'superadmin',
        updatedAt: new Date().toISOString()
      });
      setBanner('Public landing pricing & WhatsApp number synced to Firestore.');
    } catch (err) {
      setError(err.message || 'Firestore public sync failed.');
    }
  };

  const callWorker = async (endpoint, method = 'GET') => {
    setGatewayError('');
    const base = gatewayUrl.trim().replace(/\/+$/, '');
    if (!base) {
      setGatewayError('Enter WhatsApp Worker URL.');
      return;
    }
    try {
      const res = await fetch(`${base}/sessions/${encodeURIComponent(selectedWaSession)}/${endpoint}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(workerSecret ? { 'x-worker-secret': workerSecret } : {})
        }
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setWaStatus(json.status || 'DISCONNECTED');
      setQrDataUrl(json.qrDataUrl || null);
      setConnectedPhone(json.connectedPhone || null);
    } catch (err) {
      setGatewayError(err.message || 'Cannot reach whatsapp-worker.');
    }
  };

  const sendRentReminder = async (shop) => {
    setError('');
    setBanner('');
    try {
      const resp = await apiFetch(`${getSaasApiOrigin()}/api/whatsapp/scheduler`, {
        method: 'POST',
        body: JSON.stringify({
          jobType: 'SAAS_RENT_REMINDER',
          tenantId: shop.id,
          recipient: shop.whatsapp,
          shopName: shop.name,
          amountDue: Number(shop.pricePkr || 2500) * 100,
          dueDate: shop.dueDate || 'upcoming date'
        })
      });
      setBanner(`Rent reminder (${resp.provider || resp.status}): ${resp.status} -> ${shop.name}`);
    } catch (err) {
      setError(err.message);
    }
  };

  const cardStyle = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '18px', marginBottom: '16px' };
  const inputStyle = { padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' };
  const btnPrimary = { background: '#0644ce', color: '#fff', border: 'none', padding: '8px 14px', borderRadius: '6px', cursor: 'pointer', fontWeight: 700, fontSize: '13px' };

  const tenants = (data?.tenants || []).filter((t) => {
    if (filterStatus !== 'ALL' && t.status !== filterStatus) return false;
    if (searchQuery && !t.name.toLowerCase().includes(searchQuery.toLowerCase()) && !(t.ownerEmail || '').toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  const portalOrigin = getPublicPortalOrigin() || 'https://dukaanzaarr.vercel.app';

  return (
    <div style={{ display: 'flex', minHeight: '100vh', fontFamily: 'system-ui, -apple-system, sans-serif', background: '#f1f5f9', color: '#0f172a' }}>
      <Head>
        <title>DukaanZaar Super Admin SaaS Panel</title>
        <meta name="robots" content="noindex,nofollow" />
        <link rel="preconnect" href="https://dukaanzaarr.vercel.app" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://dukaanzaarr.vercel.app" />
      </Head>
      {/* Sidebar */}
      <aside style={{ width: '250px', background: '#0b192c', color: '#e2e8f0', padding: '18px 14px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', flexShrink: 0 }}>
        <div>
          <div style={{ fontWeight: 900, fontSize: '17px', color: '#38bdf8', marginBottom: '4px' }}>DukaanZaar SaaS</div>
          <div style={{ fontSize: '11px', color: '#94a3b8', marginBottom: '18px' }}>{user?.email}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {MENU_ITEMS.map((m) => (
              <button
                key={m.id}
                onClick={() => setActiveTab(m.id)}
                style={{
                  textAlign: 'left',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: 600,
                  background: activeTab === m.id ? '#0644ce' : 'transparent',
                  color: activeTab === m.id ? '#fff' : '#cbd5e1'
                }}
              >
                {m.icon} {m.label}
              </button>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <a href={`${portalOrigin}/`} target="_blank" rel="noreferrer" style={{ color: '#93c5fd', fontSize: '12px', textDecoration: 'none' }}>🌐 Public Website</a>
          <a href={`${portalOrigin}/merchant`} target="_blank" rel="noreferrer" style={{ color: '#93c5fd', fontSize: '12px', textDecoration: 'none' }}>🏪 Shop / Merchant Portal</a>
          <a href={`${portalOrigin}/supplier`} target="_blank" rel="noreferrer" style={{ color: '#93c5fd', fontSize: '12px', textDecoration: 'none' }}>🚚 Supplier Portal</a>
          <button onClick={signOutUser} style={{ ...btnPrimary, background: '#ef4444' }}>Sign Out</button>
        </div>
      </aside>

      {/* Main Content */}
      <main style={{ flex: 1, padding: '24px', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h1 style={{ margin: 0, fontSize: '22px' }}>Super Admin SaaS Control Panel</h1>
          <button onClick={loadSaas} style={btnPrimary}>↻ Refresh DB</button>
        </div>

        {error && <div style={{ padding: '12px', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '8px', marginBottom: '14px' }}>{error}</div>}
        {banner && <div style={{ padding: '12px', background: '#dcfce7', border: '1px solid #86efac', color: '#15803d', borderRadius: '8px', marginBottom: '14px' }}>{banner}</div>}

        {loading && !data ? (
          <div style={cardStyle}>Loading SaaS platform data...</div>
        ) : !data ? null : (
          <>
            {activeTab === 'overview' && (
              <div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '18px' }}>
                  <div style={{ ...cardStyle, borderLeft: '4px solid #10b981', marginBottom: 0 }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>Total Revenue Collected</div>
                    <div style={{ fontSize: '24px', fontWeight: 800 }}>Rs. {(data.revenue?.revenueCollectedPkr || 0).toLocaleString()}</div>
                  </div>
                  <div style={{ ...cardStyle, borderLeft: '4px solid #0644ce', marginBottom: 0 }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>Monthly Recurring (Active)</div>
                    <div style={{ fontSize: '24px', fontWeight: 800 }}>Rs. {(data.revenue?.activeMonthlyRecurringPkr || 0).toLocaleString()}</div>
                  </div>
                  <div style={{ ...cardStyle, borderLeft: '4px solid #38bdf8', marginBottom: 0 }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>Active / Trial / Suspended</div>
                    <div style={{ fontSize: '20px', fontWeight: 800 }}>{data.revenue?.activeShops} / {data.revenue?.trialShops} / {data.revenue?.suspendedShops}</div>
                  </div>
                  <div style={{ ...cardStyle, borderLeft: '4px solid #ef4444', marginBottom: 0 }}>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>Expired Trials</div>
                    <div style={{ fontSize: '24px', fontWeight: 800 }}>{data.revenue?.expiringTrials || 0}</div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'shops' && (
              <div style={cardStyle}>
                <div style={{ display: 'flex', gap: '10px', marginBottom: '14px', flexWrap: 'wrap' }}>
                  <input placeholder="Search shop or owner email..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} style={{ ...inputStyle, minWidth: '240px' }} />
                  <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} style={inputStyle}>
                    <option value="ALL">All Statuses</option>
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="TRIAL">TRIAL</option>
                    <option value="GRACE">GRACE</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                  </select>
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead><tr style={{ background: '#f8fafc', textAlign: 'left' }}><th style={{ padding: '8px' }}>Shop</th><th>Owner</th><th>Category & Type</th><th>Plan & Limits</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>
                    {tenants.map((t) => {
                      const btObj = getBusinessTypeById(t.businessTypeId);
                      const secTypes = Array.isArray(t.additionalBusinessTypeIds)
                        ? t.additionalBusinessTypeIds.map((id) => getBusinessTypeById(id)?.name || id)
                        : [];
                      const mods = Array.isArray(t.enabledModules) ? t.enabledModules.join(', ') : '';
                      return (
                      <tr key={t.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={{ padding: '8px', fontWeight: 700 }}>{t.name}<div style={{ fontSize: '11px', color: '#64748b' }}>{t.city || 'PK'} • {t.id}</div></td>
                        <td>{t.ownerEmail || '—'}</td>
                        <td>
                          <strong>{btObj?.name || t.businessTypeId || t.mode}{secTypes.length > 0 ? ` + ${secTypes.join(', ')}` : ''}</strong>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>{t.businessCategoryId || t.mode}{mods ? ` • ${mods}` : ''}</div>
                        </td>
                        <td>{t.plan} (Rs. {t.pricePkr})<div style={{ fontSize: '11px', color: '#64748b' }}>{t.maxBranches} Branches • {t.maxDevices} Devices</div></td>
                        <td style={{ fontWeight: 700 }}>{t.status}</td>
                        <td style={{ display: 'flex', gap: '6px', padding: '8px 0', flexWrap: 'wrap' }}>
                          <button
                            onClick={() => setEditingShop({
                              tenantId: t.id,
                              name: t.name || '',
                              city: t.city || '',
                              ownerName: t.ownerName || '',
                              ownerEmail: t.ownerEmail || '',
                              whatsapp: t.whatsapp || '',
                              businessCategoryId: t.businessCategoryId || 'CAT-01',
                              businessTypeId: t.businessTypeId || '',
                              additionalBusinessTypeIds: Array.isArray(t.additionalBusinessTypeIds) ? t.additionalBusinessTypeIds : [],
                              plan: t.plan || 'MONTHLY_RENT',
                              status: t.status || 'ACTIVE',
                              pricePkr: Number(t.pricePkr || 2500),
                              maxBranches: Number(t.maxBranches || 2),
                              maxDevices: Number(t.maxDevices || 4),
                              maxStaff: Number(t.maxStaff || 5),
                              dueDate: t.dueDate || ''
                            })}
                            style={{ ...btnPrimary, background: '#2563eb', padding: '4px 10px', fontSize: '11px' }}
                          >
                            ✏️ Edit
                          </button>
                          {t.status !== 'ACTIVE' && (
                            <button onClick={() => runAdminAction('UPDATE_SHOP_STATUS', { tenantId: t.id, status: 'ACTIVE' }, `Enabled ${t.name}`)} style={{ ...btnPrimary, background: '#10b981', padding: '4px 10px', fontSize: '11px' }}>
                              Enable
                            </button>
                          )}
                          {t.status !== 'SUSPENDED' && (
                            <button onClick={() => runAdminAction('UPDATE_SHOP_STATUS', { tenantId: t.id, status: 'SUSPENDED' }, `Disabled ${t.name}`)} style={{ ...btnPrimary, background: '#f59e0b', padding: '4px 10px', fontSize: '11px' }}>
                              Disable
                            </button>
                          )}
                          <button onClick={() => runAdminAction('UPDATE_SHOP_STATUS', { tenantId: t.id, status: 'GRACE' }, `Set ${t.name} to GRACE`)} style={{ ...btnPrimary, background: '#64748b', padding: '4px 10px', fontSize: '11px' }}>
                            Grace
                          </button>
                          {t.ownerEmail && (
                            <button
                              onClick={() => runAdminAction('SEND_PASSWORD_RESET', { tenantId: t.id, ownerEmail: t.ownerEmail }, `Password setup/reset email sent to ${t.ownerEmail}!`)}
                              style={{ ...btnPrimary, background: '#0ea5e9', padding: '4px 10px', fontSize: '11px' }}
                            >
                              🔑 Reset PW
                            </button>
                          )}
                          {confirmDeleteId === t.id ? (
                            <>
                              <button
                                onClick={async () => {
                                  setConfirmDeleteId(null);
                                  await runAdminAction('DELETE_SHOP', { tenantId: t.id }, `Deleted ${t.name}`);
                                }}
                                style={{ ...btnPrimary, background: '#991b1b', padding: '4px 10px', fontSize: '11px' }}
                              >
                                ✓ Confirm Delete
                              </button>
                              <button
                                onClick={() => setConfirmDeleteId(null)}
                                style={{ ...btnPrimary, background: '#64748b', padding: '4px 10px', fontSize: '11px' }}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => setConfirmDeleteId(t.id)}
                              style={{ ...btnPrimary, background: '#dc2626', padding: '4px 10px', fontSize: '11px' }}
                            >
                              🗑️ Delete
                            </button>
                          )}
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>

                {editingShop && (
                  <div style={{ marginTop: '16px', padding: '16px', background: '#f8fafc', border: '2px solid #2563eb', borderRadius: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                      <h4 style={{ margin: 0 }}>Edit Shop: {editingShop.name}</h4>
                      <button type="button" onClick={() => setEditingShop(null)} style={{ ...btnPrimary, background: '#64748b', padding: '4px 10px', fontSize: '12px' }}>Cancel</button>
                    </div>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        await runAdminAction('UPDATE_SHOP', editingShop, `Updated ${editingShop.name}!`);
                        setEditingShop(null);
                      }}
                      style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}
                    >
                      <input placeholder="Shop Name *" value={editingShop.name} onChange={(e) => setEditingShop({ ...editingShop, name: e.target.value })} required style={inputStyle} />
                      <input placeholder="City" value={editingShop.city} onChange={(e) => setEditingShop({ ...editingShop, city: e.target.value })} style={inputStyle} />
                      <input placeholder="Owner Name" value={editingShop.ownerName} onChange={(e) => setEditingShop({ ...editingShop, ownerName: e.target.value })} style={inputStyle} />
                      <input type="email" placeholder="Owner Gmail *" value={editingShop.ownerEmail} onChange={(e) => setEditingShop({ ...editingShop, ownerEmail: e.target.value })} required style={inputStyle} />
                      <input placeholder="WhatsApp" value={editingShop.whatsapp} onChange={(e) => setEditingShop({ ...editingShop, whatsapp: e.target.value })} style={inputStyle} />
                      <select
                        value={editingShop.businessCategoryId}
                        onChange={(e) => {
                          const cid = e.target.value;
                          const firstBt = btList.find((b) => b.categoryId === cid);
                          setEditingShop({ ...editingShop, businessCategoryId: cid, businessTypeId: firstBt?.id || '' });
                        }}
                        style={inputStyle}
                      >
                        {catList.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
                      </select>
                      <select value={editingShop.businessTypeId} onChange={(e) => setEditingShop({ ...editingShop, businessTypeId: e.target.value })} style={inputStyle}>
                        {btList.filter((b) => b.categoryId === editingShop.businessCategoryId).map((b) => (
                          <option key={b.id} value={b.id}>{b.name}</option>
                        ))}
                      </select>
                      <select value={editingShop.plan} onChange={(e) => setEditingShop({ ...editingShop, plan: e.target.value })} style={inputStyle}>
                        <option value="TRIAL">TRIAL</option>
                        <option value="MONTHLY_RENT">MONTHLY_RENT</option>
                        <option value="YEARLY">YEARLY</option>
                        <option value="LIFETIME">LIFETIME</option>
                        <option value="CUSTOM">CUSTOM</option>
                      </select>
                      <select value={editingShop.status} onChange={(e) => setEditingShop({ ...editingShop, status: e.target.value })} style={inputStyle}>
                        <option value="ACTIVE">ACTIVE</option>
                        <option value="TRIAL">TRIAL</option>
                        <option value="GRACE">GRACE</option>
                        <option value="SUSPENDED">DISABLED (SUSPENDED)</option>
                      </select>
                      <input type="number" placeholder="Price PKR" value={editingShop.pricePkr} onChange={(e) => setEditingShop({ ...editingShop, pricePkr: Number(e.target.value) })} style={inputStyle} />
                      <input type="number" placeholder="Max Branches" value={editingShop.maxBranches} onChange={(e) => setEditingShop({ ...editingShop, maxBranches: Number(e.target.value) })} style={inputStyle} />
                      <input type="number" placeholder="Max Devices" value={editingShop.maxDevices} onChange={(e) => setEditingShop({ ...editingShop, maxDevices: Number(e.target.value) })} style={inputStyle} />
                      <input type="number" placeholder="Max Staff" value={editingShop.maxStaff} onChange={(e) => setEditingShop({ ...editingShop, maxStaff: Number(e.target.value) })} style={inputStyle} />
                      <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700 }}>Additional Business Types in Shop:</span>
                        {btList.filter((b) => b.id !== editingShop.businessTypeId && b.categoryId === editingShop.businessCategoryId).map((b) => {
                          const checked = (editingShop.additionalBusinessTypeIds || []).includes(b.id);
                          return (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => setEditingShop((prev) => ({
                                ...prev,
                                additionalBusinessTypeIds: checked
                                  ? (prev.additionalBusinessTypeIds || []).filter((id) => id !== b.id)
                                  : [...(prev.additionalBusinessTypeIds || []), b.id]
                              }))}
                              style={{
                                padding: '4px 10px',
                                borderRadius: '99px',
                                border: checked ? '1px solid #2563eb' : '1px solid #cbd5e1',
                                background: checked ? '#2563eb' : '#fff',
                                color: checked ? '#fff' : '#0f172a',
                                fontSize: '11px',
                                fontWeight: 600,
                                cursor: 'pointer'
                              }}
                            >
                              {checked ? '✓ ' : '+ '}{b.name}
                            </button>
                          );
                        })}
                      </div>
                      <button type="submit" style={{ ...btnPrimary, background: '#10b981' }}>Save Changes</button>
                    </form>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'create' && (
              <ShopOnboardingWizard
                categories={catList}
                businessTypes={btList}
                modules={modList}
                plans={data.plans || []}
                onReloadRegistry={loadSaas}
                onSubmitShop={(payload) => runAdminAction('ONBOARD_SHOP', payload, `Shop "${payload.name}" onboarded & Gmail provisioned!`)}
              />
            )}

            {activeTab === 'rent' && (
              <div style={{ display: 'grid', gap: '16px' }}>
                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Record Rent / License Collection</h3>
                  <form onSubmit={(e) => { e.preventDefault(); runAdminAction('RECORD_RENT_PAYMENT', { ...rentForm, amountPkr: Number(rentForm.amountPkr) }, 'Rent payment recorded & subscription extended!'); }} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <select value={rentForm.tenantId} onChange={(e) => setRentForm({ ...rentForm, tenantId: e.target.value })} required style={inputStyle}>
                      <option value="">Select Shop</option>
                      {(data.tenants || []).map((t) => <option key={t.id} value={t.id}>{t.name} ({t.plan})</option>)}
                    </select>
                    <input type="number" placeholder="Amount PKR" value={rentForm.amountPkr} onChange={(e) => setRentForm({ ...rentForm, amountPkr: e.target.value })} required style={inputStyle} />
                    <select value={rentForm.method} onChange={(e) => setRentForm({ ...rentForm, method: e.target.value })} style={inputStyle}>
                      <option value="EASYPAISA">EasyPaisa</option>
                      <option value="JAZZCASH">JazzCash</option>
                      <option value="BANK">Bank Transfer</option>
                      <option value="CASH">Cash</option>
                    </select>
                    <input placeholder="Transaction Ref" value={rentForm.reference} onChange={(e) => setRentForm({ ...rentForm, reference: e.target.value })} style={inputStyle} />
                    <input placeholder="Period (e.g. 2026-12)" value={rentForm.period} onChange={(e) => setRentForm({ ...rentForm, period: e.target.value })} style={inputStyle} />
                    <button type="submit" style={btnPrimary}>Record Payment</button>
                  </form>
                </div>
                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Rent Collection History ({(data.rentPayments || []).length})</h3>
                  {(data.rentPayments || []).map((rp) => (
                    <div key={rp.id} style={{ padding: '8px 0', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between' }}>
                      <span><strong>{rp.tenant?.name}</strong> • {rp.period} • {rp.method} ({rp.reference || '—'})</span>
                      <span style={{ fontWeight: 700, color: '#059669' }}>Rs. {rp.amountPkr.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'pricing' && (
              <div style={cardStyle}>
                <h3 style={{ marginTop: 0 }}>Plan Pricing & Branch/Device Restrictions</h3>
                {Object.values(planEdits).map((p) => (
                  <div key={p.code} style={{ padding: '12px', border: '1px solid #e2e8f0', borderRadius: '8px', marginBottom: '10px', display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <strong style={{ minWidth: '140px' }}>{p.code}</strong>
                    <input type="number" value={p.pricePkr} onChange={(e) => setPlanEdits({ ...planEdits, [p.code]: { ...p, pricePkr: Number(e.target.value) } })} style={inputStyle} />
                    <input type="number" value={p.maxBranches} onChange={(e) => setPlanEdits({ ...planEdits, [p.code]: { ...p, maxBranches: Number(e.target.value) } })} style={inputStyle} />
                    <input type="number" value={p.maxDevices} onChange={(e) => setPlanEdits({ ...planEdits, [p.code]: { ...p, maxDevices: Number(e.target.value) } })} style={inputStyle} />
                    <button onClick={() => runAdminAction('UPSERT_PLAN', planEdits[p.code], `Saved ${p.code} plan!`)} style={btnPrimary}>Save Plan</button>
                  </div>
                ))}
                <div style={{ marginTop: '14px', display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <input value={salesWhatsapp} onChange={(e) => setSalesWhatsapp(e.target.value)} placeholder="Public Sales WhatsApp" style={inputStyle} />
                  <button onClick={syncPublicPricingToFirestore} style={{ ...btnPrimary, background: '#10b981' }}>Sync Public Landing Pricing</button>
                </div>
              </div>
            )}

            {activeTab === 'ai_agent' && (
              <div style={cardStyle}>
                <h3 style={{ marginTop: 0 }}>Multi-Session WhatsApp QR (Unofficial Baileys Worker)</h3>
                <p style={{ fontSize: '13px', color: '#475569' }}>
                  Note: Official WhatsApp Business messaging uses <strong>Meta Cloud API</strong> when configured on the server; this QR console connects isolated per-shop sessions via the <strong>Unofficial Baileys Worker</strong>.
                </p>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
                  <input value={gatewayUrl} onChange={(e) => setGatewayUrl(e.target.value)} placeholder="Worker URL (e.g. http://localhost:3005)" style={{ ...inputStyle, minWidth: '240px' }} />
                  <input type="password" value={workerSecret} onChange={(e) => setWorkerSecret(e.target.value)} placeholder="WHATSAPP_WORKER_SECRET" style={inputStyle} />
                  <select value={selectedWaSession} onChange={(e) => setSelectedWaSession(e.target.value)} style={inputStyle}>
                    <option value="saas_master">saas_master (Super Admin)</option>
                    {(data.tenants || []).map((t) => <option key={t.id} value={t.id}>{t.name} ({t.id})</option>)}
                  </select>
                  <button onClick={() => callWorker('status', 'GET')} style={btnPrimary}>Fetch QR / Status</button>
                  <button onClick={() => callWorker('connect', 'POST')} style={{ ...btnPrimary, background: '#10b981' }}>Reconnect</button>
                  <button onClick={() => callWorker('logout', 'POST')} style={{ ...btnPrimary, background: '#ef4444' }}>Logout Session</button>
                </div>
                {gatewayError && <div style={{ color: '#b91c1c', fontSize: '13px', marginBottom: '8px' }}>{gatewayError}</div>}
                <div><strong>Session Status:</strong> {waStatus} {connectedPhone ? `(+${connectedPhone})` : ''}</div>
                {qrDataUrl && <img src={qrDataUrl} alt="WhatsApp QR" style={{ width: '220px', marginTop: '12px', border: '1px solid #cbd5e1', borderRadius: '8px' }} />}
              </div>
            )}

            {activeTab === 'whatsapp' && (
              <div style={cardStyle}>
                <h3 style={{ marginTop: 0 }}>Dispatch WhatsApp SaaS Rent Alerts</h3>
                {(data.tenants || []).map((t) => (
                  <div key={t.id} style={{ padding: '10px 0', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span><strong>{t.name}</strong> ({t.whatsapp || 'No WhatsApp'}) — Rs. {t.pricePkr} • Due: {t.dueDate || 'N/A'}</span>
                    <button onClick={() => sendRentReminder(t)} disabled={!t.whatsapp} style={{ ...btnPrimary, background: '#25D366' }}>Send Rent Reminder</button>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'support' && (
              <div style={cardStyle}>
                <h3 style={{ marginTop: 0 }}>Support Tickets</h3>
                <form onSubmit={(e) => { e.preventDefault(); runAdminAction('CREATE_SUPPORT_TICKET', ticketForm, 'Support ticket created.'); setTicketForm({ tenantId: '', subject: '', message: '', priority: 'NORMAL' }); }} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
                  <select value={ticketForm.tenantId} onChange={(e) => setTicketForm({ ...ticketForm, tenantId: e.target.value })} style={inputStyle}>
                    <option value="">Platform / General</option>
                    {(data.tenants || []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                  <input placeholder="Subject*" value={ticketForm.subject} onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })} required style={inputStyle} />
                  <input placeholder="Message*" value={ticketForm.message} onChange={(e) => setTicketForm({ ...ticketForm, message: e.target.value })} required style={{ ...inputStyle, minWidth: '220px' }} />
                  <button type="submit" style={btnPrimary}>Create Ticket</button>
                </form>
                {(data.supportTickets || []).map((tk) => (
                  <div key={tk.id} style={{ padding: '10px 0', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div><strong>{tk.subject}</strong> ({tk.status}) — {tk.message}</div>
                    {tk.status !== 'RESOLVED' && (
                      <button onClick={() => runAdminAction('UPDATE_SUPPORT_TICKET', { ticketId: tk.id, status: 'RESOLVED' }, 'Ticket resolved.')} style={{ ...btnPrimary, background: '#10b981', padding: '4px 10px', fontSize: '11px' }}>Resolve</button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'taxonomy' && (
              <div style={{ display: 'grid', gap: '16px' }}>
                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Merchant Category Change Requests ({(data.categoryChangeRequests || []).length})</h3>
                  {(data.categoryChangeRequests || []).length === 0 ? (
                    <p style={{ fontSize: '13px', color: '#64748b', margin: 0 }}>No pending merchant category change requests.</p>
                  ) : (
                    (data.categoryChangeRequests || []).map((reqItem) => (
                      <div key={reqItem.id} style={{ padding: '10px 0', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <div style={{ fontSize: '13px' }}>
                          <strong>{reqItem.tenant?.name || reqItem.tenantId}</strong> → {reqItem.primaryCategoryId} / {reqItem.primaryBusinessTypeId}
                          <div style={{ fontSize: '11px', color: '#64748b' }}>By {reqItem.requestedByEmail} • Status: <strong>{reqItem.status}</strong>{reqItem.reason ? ` • "${reqItem.reason}"` : ''}</div>
                        </div>
                        {reqItem.status === 'PENDING' && (
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button onClick={() => runAdminAction('REVIEW_CATEGORY_CHANGE_REQUEST', { requestId: reqItem.id, decision: 'APPROVED' }, 'Category change approved & applied!')} style={{ ...btnPrimary, background: '#10b981', padding: '5px 10px', fontSize: '12px' }}>Approve</button>
                            <button onClick={() => runAdminAction('REVIEW_CATEGORY_CHANGE_REQUEST', { requestId: reqItem.id, decision: 'REJECTED' }, 'Category change rejected.')} style={{ ...btnPrimary, background: '#ef4444', padding: '5px 10px', fontSize: '12px' }}>Reject</button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Add or Update Business Category</h3>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setError('');
                      try {
                        await apiFetch(`${getSaasApiOrigin()}/api/business/categories`, {
                          method: 'POST',
                          body: JSON.stringify(newCat)
                        });
                        setBanner(`Category "${newCat.name}" saved!`);
                        setNewCat({ code: '', name: '', urduName: '', icon: '🏪' });
                        await loadSaas();
                      } catch (err) { setError(err.message); }
                    }}
                    style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}
                  >
                    <input placeholder="Code (e.g. CAT-26)" value={newCat.code} onChange={(e) => setNewCat({ ...newCat, code: e.target.value })} style={inputStyle} />
                    <input placeholder="Category Name *" value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} required style={inputStyle} />
                    <input placeholder="Urdu / Roman Urdu" value={newCat.urduName} onChange={(e) => setNewCat({ ...newCat, urduName: e.target.value })} style={inputStyle} />
                    <input placeholder="Icon (e.g. 🏪)" value={newCat.icon} onChange={(e) => setNewCat({ ...newCat, icon: e.target.value })} style={{ ...inputStyle, width: '90px' }} />
                    <button type="submit" style={btnPrimary}>Save Category</button>
                  </form>
                </div>

                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Add or Update Selectable Business Type (Live Without APK Rebuild)</h3>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setError('');
                      try {
                        await apiFetch(`${getSaasApiOrigin()}/api/business/types`, {
                          method: 'POST',
                          body: JSON.stringify({
                            categoryId: newBt.categoryId,
                            name: newBt.name,
                            defaultUnits: newBt.defaultUnits.split(',').map((s) => s.trim()).filter(Boolean),
                            enabledModules: newBt.enabledModules.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
                          })
                        });
                        setBanner(`Business type "${newBt.name}" saved & synced live!`);
                        setNewBt({ ...newBt, name: '' });
                        await loadSaas();
                      } catch (err) { setError(err.message); }
                    }}
                    style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}
                  >
                    <select value={newBt.categoryId} onChange={(e) => setNewBt({ ...newBt, categoryId: e.target.value })} style={inputStyle}>
                      {catList.map((c) => <option key={c.code} value={c.code}>{c.icon} {c.code} — {c.name}</option>)}
                    </select>
                    <input placeholder="Business Type Name *" value={newBt.name} onChange={(e) => setNewBt({ ...newBt, name: e.target.value })} required style={inputStyle} />
                    <input placeholder="Default Units (comma)" value={newBt.defaultUnits} onChange={(e) => setNewBt({ ...newBt, defaultUnits: e.target.value })} style={inputStyle} />
                    <input placeholder="Modules (e.g. GROCERY,DIGITAL_SERVICES)" value={newBt.enabledModules} onChange={(e) => setNewBt({ ...newBt, enabledModules: e.target.value })} style={inputStyle} />
                    <button type="submit" style={btnPrimary}>Save Business Type</button>
                  </form>
                </div>
                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Database-Driven Categories ({catList.length}) & Business Types ({btList.length})</h3>
                  <div style={{ maxHeight: '380px', overflowY: 'auto' }}>
                    {btList.map((bt) => (
                      <div key={bt.id} style={{ padding: '7px 0', borderBottom: '1px solid #e2e8f0', fontSize: '13px', display: 'flex', justifyContent: 'space-between' }}>
                        <span><strong>{bt.name}</strong> <span style={{ color: '#64748b' }}>({bt.categoryId})</span></span>
                        <span style={{ fontSize: '11px', color: '#0644ce' }}>{Array.isArray(bt.enabledModules) ? bt.enabledModules.join(', ') : ''}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'catalogue' && (
              <div style={{ display: 'grid', gap: '16px' }}>
                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Universal Catalogue Governance (v{data.universalStats?.catalogueVersion || 1})</h3>
                  <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginBottom: '12px', fontSize: '13px' }}>
                    <span><strong>Verified Global SKUs:</strong> {(data.universalStats?.totalVerifiedProducts || 0).toLocaleString()}</span>
                    <span><strong>Pending AI Review:</strong> {data.universalStats?.pendingReviewCount || 0}</span>
                    <span><strong>AI Proposals Logged:</strong> {data.universalStats?.aiProposalsCount || 0}</span>
                    <button
                      onClick={async () => {
                        await apiFetch(`${getSaasApiOrigin()}/api/catalogue/version`, { method: 'POST', body: JSON.stringify({ notes: 'Published via Firebase Super Admin' }) });
                        setBanner('Published new Catalogue Version!');
                        loadSaas();
                      }}
                      style={{ ...btnPrimary, background: '#10b981' }}
                    >Publish New Catalogue Release</button>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      runAdminAction('ADD_GLOBAL_PRODUCT', newGlobalProd, 'Verified Global SKU added!');
                      setNewGlobalProd({ ...newGlobalProd, name: '', brand: '' });
                    }}
                    style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}
                  >
                    <input placeholder="Verified Product Name *" value={newGlobalProd.name} onChange={(e) => setNewGlobalProd({ ...newGlobalProd, name: e.target.value })} required style={inputStyle} />
                    <input placeholder="Brand" value={newGlobalProd.brand} onChange={(e) => setNewGlobalProd({ ...newGlobalProd, brand: e.target.value })} style={inputStyle} />
                    <select value={newGlobalProd.categoryCode} onChange={(e) => setNewGlobalProd({ ...newGlobalProd, categoryCode: e.target.value })} style={inputStyle}>
                      {catList.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
                    </select>
                    <button type="submit" style={btnPrimary}>+ Add Global SKU</button>
                  </form>
                </div>
                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Pending AI-Suggested Global Products ({(data.pendingGlobalProducts || []).length})</h3>
                  {(data.pendingGlobalProducts || []).length === 0 ? <p style={{ fontSize: '13px', color: '#64748b' }}>No pending AI catalogue submissions.</p> : (data.pendingGlobalProducts || []).map((gp) => (
                    <div key={gp.id} style={{ padding: '8px 0', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span><strong>{gp.name}</strong> ({gp.categoryCode})</span>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button onClick={() => runAdminAction('REVIEW_GLOBAL_PRODUCT', { productId: gp.id, decision: 'VERIFIED' }, 'Approved!')} style={{ ...btnPrimary, background: '#10b981', padding: '4px 10px' }}>Approve</button>
                        <button onClick={() => runAdminAction('REVIEW_GLOBAL_PRODUCT', { productId: gp.id, decision: 'REJECTED' }, 'Rejected.')} style={{ ...btnPrimary, background: '#ef4444', padding: '4px 10px' }}>Reject</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'devices' && (
              <div style={cardStyle}>
                <h3 style={{ marginTop: 0 }}>Registered POS Devices & Sync Health ({(data.devices || []).length})</h3>
                {(data.devices || []).length === 0 ? <p style={{ fontSize: '13px', color: '#64748b' }}>No active device heartbeats recorded yet.</p> : (data.devices || []).map((d) => (
                  <div key={d.id} style={{ padding: '8px 0', borderBottom: '1px solid #e2e8f0', fontSize: '13px', display: 'flex', justifyContent: 'space-between' }}>
                    <span><strong>{d.deviceName}</strong> ({d.platform}) — {d.tenant?.name || d.tenantId}</span>
                    <span style={{ color: '#059669' }}>{d.active ? 'ACTIVE' : 'INACTIVE'} • {d.lastSeenAt ? new Date(d.lastSeenAt).toLocaleString() : 'Never'}</span>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'logs' && (
              <div style={cardStyle}>
                <h3 style={{ marginTop: 0 }}>Platform Audit Logs</h3>
                {(data.auditLogs || []).map((l) => (
                  <div key={l.id} style={{ padding: '8px 0', borderBottom: '1px solid #e2e8f0', fontSize: '13px' }}>
                    <strong>{l.action}</strong> — {l.target} <span style={{ color: '#64748b' }}>by {l.actorEmail} @ {new Date(l.createdAt).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

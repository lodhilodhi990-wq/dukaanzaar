import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import AuthGate from '../AuthGate';
import PosTerminalPanel from './PosTerminalPanel';
import InventoryLabelsPanel from './InventoryLabelsPanel';
import BackofficeAiSettingsPanel from './BackofficeAiSettingsPanel';
import OperationsPanel from './OperationsPanel';
import { POS_THEMES, POS_STRINGS } from '../../lib/offline/posI18n';
import { getBusinessTypeById } from '../../data/businessTaxonomy';
import {
  cacheShopProductsOffline,
  getOfflineShopProducts,
  flushOfflineOutbox,
  getOfflineOutbox,
  saveHeldBillsOffline,
  loadHeldBillsOffline
} from '../../lib/offline/posIndexedDb';

function PosWorkspace({ user, signOutUser, activeTab = 'pos' }) {
  const router = useRouter();
  const [themeKey, setThemeKey] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('dz_pos_theme');
      if (saved && POS_THEMES[saved]) return saved;
    }
    return 'blue';
  });
  const [langKey, setLangKey] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('dz_pos_lang');
      if (saved && POS_STRINGS[saved]) return saved;
    }
    return 'en';
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [outboxCount, setOutboxCount] = useState(0);
  const [shop, setShop] = useState(null);
  const [availableTenants, setAvailableTenants] = useState([]);
  const [selectedTenantOverride, setSelectedTenantOverride] = useState('');
  const [requiresBusinessSetup, setRequiresBusinessSetup] = useState(false);
  const [products, setProducts] = useState([]);
  const [overview, setOverview] = useState(null);
  const [heldBills, setHeldBills] = useState([{ id: 'BILL-1', label: 'Bill #1', items: [], discount: 0, tenderMethod: 'CASH', customerId: '', note: '' }]);
  const [activeBillIndex, setActiveBillIndex] = useState(0);
  const [toast, setToast] = useState(null);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);

  const searchInputRef = useRef(null);
  const scanInputRef = useRef(null);
  const theme = POS_THEMES[themeKey] || POS_THEMES.blue;
  const strings = POS_STRINGS[langKey] || POS_STRINGS.en;

  const notify = useCallback((msg, tone = 'info') => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 4000);
  }, []);

  // Load persisted sidebar preference OR auto-compact below 1180px desktop width
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = window.localStorage.getItem('dz_sidebar_collapsed');
    if (saved !== null) {
      setSidebarCollapsed(saved === 'true');
    } else if (window.innerWidth <= 1180) {
      setSidebarCollapsed(true);
    }
    const savedTenant = window.sessionStorage.getItem('dz_admin_tenant_override') || '';
    if (savedTenant) setSelectedTenantOverride(savedTenant);
  }, []);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') window.localStorage.setItem('dz_sidebar_collapsed', String(next));
      return next;
    });
  };

  const apiFetch = useCallback(async (url, opts = {}) => {
    let token = '';
    if (typeof user?.getIdToken === 'function') {
      token = await user.getIdToken();
    } else if (typeof window !== 'undefined' && window.__DZ_TEST_TOKEN__) {
      token = window.__DZ_TEST_TOKEN__;
    }
    const tenantHdr = selectedTenantOverride || (typeof window !== 'undefined' ? window.sessionStorage.getItem('dz_admin_tenant_override') : '') || '';
    const res = await fetch(url, {
      method: opts.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(tenantHdr ? { 'x-tenant-id': tenantHdr } : {}),
        ...(opts.headers || {})
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || data.message || `HTTP ${res.status}`);
      err.status = res.status;
      err.payload = data;
      throw err;
    }
    return data;
  }, [user, selectedTenantOverride]);

  const reloadAll = useCallback(async () => {
    // 1. Instant stale-while-revalidate hydration from local cache + IndexedDB (<20ms)
    const userCacheKey = `dz_shop_cache_v2_${String(user?.email || 'anon').toLowerCase()}`;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem('dz_shop_cache_v1');
        const cachedShopRaw = window.localStorage.getItem(userCacheKey);
        if (cachedShopRaw) {
          const cached = JSON.parse(cachedShopRaw);
          if (cached?.tenant) {
            setShop((prev) => prev || cached.tenant);
            if (cached.overview) setOverview((prev) => prev || cached.overview);
          }
        }
      } catch {}
    }
    getOfflineShopProducts().then((cachedProds) => {
      if (cachedProds.length > 0) setProducts((prev) => (prev.length > 0 ? prev : cachedProds));
    }).catch(() => {});

    // 2. Parallel API refresh (eliminates serial waterfall)
    try {
      const [onbRes, prodRes, ovRes] = await Promise.allSettled([
        apiFetch('/api/business/onboarding'),
        apiFetch('/api/products'),
        apiFetch('/api/merchant/overview')
      ]);

      const onb = onbRes.status === 'fulfilled' ? onbRes.value : null;
      const ov = ovRes.status === 'fulfilled' ? ovRes.value : null;
      if (onb?.availableTenants) setAvailableTenants(onb.availableTenants);
      setRequiresBusinessSetup(Boolean(onb?.requiresBusinessSetup));

      const resolvedTenant = onb?.tenant || ov?.tenant || null;
      if (resolvedTenant) {
        setShop(resolvedTenant);
        const savedTheme = typeof window !== 'undefined' ? window.localStorage.getItem('dz_pos_theme') : null;
        const savedLang = typeof window !== 'undefined' ? window.localStorage.getItem('dz_pos_lang') : null;
        if (!savedTheme && resolvedTenant.theme && POS_THEMES[resolvedTenant.theme]) setThemeKey(resolvedTenant.theme);
        if (!savedLang && resolvedTenant.language && POS_STRINGS[resolvedTenant.language]) setLangKey(resolvedTenant.language);
      } else if (onb && !onb.tenant && !ov?.tenant) {
        setShop(null);
      }

      const prodList = prodRes.status === 'fulfilled' ? (prodRes.value?.products || []) : null;
      if (prodList) {
        setProducts(prodList);
        await cacheShopProductsOffline(prodList);
      }
      if (ov) setOverview(ov);

      if (typeof window !== 'undefined' && resolvedTenant) {
        try {
          window.localStorage.setItem(userCacheKey, JSON.stringify({ tenant: resolvedTenant, overview: ov }));
        } catch {}
      }
    } catch {
      const cached = await getOfflineShopProducts();
      if (cached.length > 0) setProducts(cached);
    }
    const q = await getOfflineOutbox();
    setOutboxCount(q.length);
  }, [apiFetch, user?.email]);

  useEffect(() => {
    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    loadHeldBillsOffline().then((hb) => {
      if (hb && hb.length > 0) setHeldBills(hb);
    });
    reloadAll();

    const onOnline = async () => {
      setIsOnline(true);
      const res = await flushOfflineOutbox(apiFetch);
      if (res.synced > 0) notify(`Auto-synced ${res.synced} offline transaction(s)!`, 'success');
      reloadAll();
    };
    const onOffline = () => setIsOnline(false);
    const onInstallPrompt = (e) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onInstallPrompt);

    const syncTimer = setInterval(async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      try {
        const q = await getOfflineOutbox();
        if (q.length > 0) {
          const res = await flushOfflineOutbox(apiFetch);
          if (res.synced > 0) {
            notify(`Auto-synced ${res.synced} offline sale(s)!`, 'success');
            reloadAll();
          }
        }
      } catch { /* ignore */ }
    }, 15000);

    return () => {
      clearInterval(syncTimer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
    };
  }, [reloadAll, apiFetch, notify]);

  useEffect(() => {
    saveHeldBillsOffline(heldBills).catch(() => {});
  }, [heldBills]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F3') {
        e.preventDefault();
        scanInputRef.current?.focus();
      } else if (e.key === 'F6') {
        e.preventDefault();
        setHeldBills((prev) => [...prev, { id: `BILL-${Date.now()}`, label: `Bill #${prev.length + 1}`, items: [], discount: 0, tenderMethod: 'CASH', customerId: '', note: '' }]);
        setActiveBillIndex(heldBills.length);
      } else if (e.key === 'F8' || e.key === 'F9' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('dz:pos-complete'));
      } else if (e.key === 'F10') {
        e.preventDefault();
        setHeldBills((prev) => prev.map((b, i) => (i === activeBillIndex ? { ...b, items: [], discount: 0 } : b)));
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickJumpOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setQuickJumpOpen(false);
      } else if ((e.key === '+' || e.key === '-') && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('dz:pos-qty-delta', { detail: { delta: e.key === '+' ? 1 : -1 } }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [heldBills.length, activeBillIndex]);

  const navItems = [
    { id: 'pos', href: '/pos', icon: '🖥️', label: strings.posCounter },
    { id: 'dashboard', href: '/pos/dashboard', icon: '📊', label: strings.dashboard },
    { id: 'inventory', href: '/pos/inventory', icon: '📦', label: strings.inventory },
    { id: 'add_product', href: '/pos/products/new', icon: '➕', label: strings.addProduct },
    { id: 'labels', href: '/pos/labels', icon: '🏷️', label: strings.labels },
    { id: 'customers', href: '/pos/customers', icon: '👥', label: strings.customers },
    { id: 'udhaar', href: '/pos/udhaar', icon: '📒', label: strings.udhaar },
    { id: 'purchases', href: '/pos/purchases', icon: '🧾', label: strings.purchases },
    { id: 'suppliers', href: '/pos/suppliers', icon: '🚚', label: strings.suppliers },
    { id: 'expenses', href: '/pos/expenses', icon: '💸', label: strings.expenses },
    { id: 'returns', href: '/pos/returns', icon: '↩️', label: strings.returns },
    { id: 'operations', href: '/pos/operations', icon: '🛠️', label: 'Jobs & KOT' },
    { id: 'reports', href: '/pos/reports', icon: '📈', label: strings.reports },
    { id: 'ai', href: '/pos/ai', icon: '🤖', label: strings.aiAssistant },
    { id: 'settings', href: '/pos/settings', icon: '⚙️', label: strings.settings }
  ];

  const activeBt = getBusinessTypeById(shop?.businessTypeId);
  const businessLabel = !shop ? 'Loading...' : (activeBt?.name || (shop?.mode && shop.mode !== 'CUSTOM' ? `${shop.mode} Shop` : 'Standard Shop'));

  return (
    <div dir={strings.dir} className="dz-app-shell" style={{ background: theme.bg, color: theme.text }}>
      {/* Region A: Compact Collapsible Desktop Sidebar */}
      <aside
        data-testid="pos-sidebar"
        className={`dz-sidebar ${sidebarCollapsed ? 'is-collapsed' : ''}`}
        style={{ background: theme.sidebarBg, color: '#F8FAFC' }}
      >
        <div style={{ padding: '12px 10px', display: 'flex', justifyContent: sidebarCollapsed ? 'center' : 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
          {!sidebarCollapsed && <strong style={{ fontSize: 15, whiteSpace: 'nowrap' }}>DukaanZaar</strong>}
          <button
            type="button"
            data-testid="sidebar-toggle-btn"
            onClick={toggleSidebar}
            title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            style={{ background: 'rgba(255,255,255,0.14)', border: 'none', color: '#fff', borderRadius: 6, padding: '4px 8px', cursor: 'pointer', fontSize: 13 }}
          >
            {sidebarCollapsed ? '→' : '←'}
          </button>
        </div>

        <nav className="dz-sidebar-nav">
          {navItems.map((it) => {
            const active = it.id === activeTab;
            return (
              <Link
                key={it.id}
                href={it.href}
                title={it.label}
                className="dz-nav-link"
                style={{
                  background: active ? '#2563EB' : 'transparent',
                  color: active ? '#FFFFFF' : '#CBD5E1',
                  fontWeight: active ? 700 : 500
                }}
              >
                <span style={{ fontSize: 15, flexShrink: 0 }}>{it.icon}</span>
                {!sidebarCollapsed && <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div style={{ padding: 8, borderTop: '1px solid rgba(255,255,255,0.1)', fontSize: 12 }}>
          {!sidebarCollapsed && (
            <Link href="/merchant" style={{ color: '#93C5FD', display: 'block', marginBottom: 6, textDecoration: 'none', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              ↗ Classic ERP
            </Link>
          )}
          <button
            type="button"
            onClick={signOutUser}
            title="Sign Out"
            style={{ width: '100%', padding: sidebarCollapsed ? '8px 4px' : '8px', borderRadius: 6, border: 'none', background: '#DC2626', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: 12 }}
          >
            {sidebarCollapsed ? '⏻' : 'Sign Out'}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="dz-main-column">
        <header className="dz-topbar" style={{ background: theme.surface, borderBottom: `1px solid ${theme.border}` }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 10px', minWidth: 0 }}>
            <strong style={{ fontSize: 15 }}>{shop?.name || 'DukaanZaar Desktop POS'}</strong>
            <span data-testid="active-business-badge" style={{ fontSize: 12, padding: '3px 9px', borderRadius: 99, background: theme.surfaceAlt, color: theme.text, fontWeight: 700 }}>
              {businessLabel}
            </span>
            {availableTenants.length > 0 && (
              <select
                value={selectedTenantOverride}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedTenantOverride(val);
                  if (typeof window !== 'undefined') window.sessionStorage.setItem('dz_admin_tenant_override', val);
                }}
                style={{ padding: '4px 8px', borderRadius: 6, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, fontSize: 12 }}
              >
                <option value="">-- Select Shop Workspace --</option>
                {availableTenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ padding: '4px 10px', borderRadius: 99, fontSize: 12, fontWeight: 700, background: isOnline ? '#DCFCE7' : '#FEE2E2', color: isOnline ? '#166534' : '#991B1B', whiteSpace: 'nowrap' }}>
              {isOnline ? strings.online : strings.offline} {outboxCount > 0 ? `(${outboxCount} queued)` : ''}
            </span>
            {outboxCount > 0 && isOnline && (
              <button onClick={async () => { const r = await flushOfflineOutbox(apiFetch); notify(`Synced ${r.synced} queued bills`, 'success'); reloadAll(); }} style={{ padding: '5px 10px', borderRadius: 6, border: 'none', background: theme.action, color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: 12 }}>Sync Queue</button>
            )}
            <button
              type="button"
              onClick={() => {
                const nextTheme = themeKey === 'dark' ? 'blue' : 'dark';
                setThemeKey(nextTheme);
                if (typeof window !== 'undefined') window.localStorage.setItem('dz_pos_theme', nextTheme);
                apiFetch('/api/business/onboarding', { method: 'POST', body: { theme: nextTheme } }).catch(() => {});
              }}
              style={{ padding: '5px 10px', borderRadius: 6, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, cursor: 'pointer', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}
            >
              {themeKey === 'dark' ? '☀️ Light' : '🌙 Dark'}
            </button>
            <button onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})} style={{ padding: '5px 10px', borderRadius: 6, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, cursor: 'pointer', fontSize: 12, whiteSpace: 'nowrap' }}>⛶ Fullscreen</button>
          </div>
        </header>

        {toast && (
          <div style={{ margin: '8px 14px 0', padding: '9px 14px', borderRadius: 8, background: toast.tone === 'danger' ? '#DC2626' : '#16A34A', color: '#fff', fontWeight: 700, fontSize: 13 }}>
            {toast.msg}
          </div>
        )}

        <div className="dz-content-body">
          {activeTab === 'pos' && (
            <PosTerminalPanel
              theme={theme}
              strings={strings}
              shop={shop}
              products={products}
              customers={overview?.customers || []}
              searchInputRef={searchInputRef}
              scanInputRef={scanInputRef}
              apiFetch={apiFetch}
              onReloadAll={reloadAll}
              isOnline={isOnline}
              heldBills={heldBills}
              activeBillIndex={activeBillIndex}
              setHeldBills={setHeldBills}
              setActiveBillIndex={setActiveBillIndex}
              notify={notify}
            />
          )}

          {activeTab === 'operations' && (
            <OperationsPanel theme={theme} shop={shop} apiFetch={apiFetch} notify={notify} />
          )}

          {['inventory', 'add_product', 'labels'].includes(activeTab) && (
            <InventoryLabelsPanel
              activeTab={activeTab}
              theme={theme}
              shop={shop}
              products={products}
              overview={overview}
              apiFetch={apiFetch}
              onReloadAll={reloadAll}
              isOnline={isOnline}
              notify={notify}
            />
          )}

          {['dashboard', 'reports', 'ai', 'settings', 'customers', 'udhaar', 'suppliers', 'purchases', 'expenses', 'returns'].includes(activeTab) && (
            <BackofficeAiSettingsPanel
              activeTab={activeTab}
              theme={theme}
              shop={shop}
              overview={overview}
              products={products}
              apiFetch={apiFetch}
              onReloadAll={reloadAll}
              onApplyUiSettings={({ themeKey: tk, langKey: lk }) => {
                if (tk && POS_THEMES[tk]) {
                  setThemeKey(tk);
                  if (typeof window !== 'undefined') window.localStorage.setItem('dz_pos_theme', tk);
                }
                if (lk && POS_STRINGS[lk]) {
                  setLangKey(lk);
                  if (typeof window !== 'undefined') window.localStorage.setItem('dz_pos_lang', lk);
                }
                apiFetch('/api/business/onboarding', { method: 'POST', body: { ...(tk ? { theme: tk } : {}), ...(lk ? { language: lk } : {}) } }).catch(() => {});
              }}
              installPromptEvent={installPromptEvent}
              notify={notify}
            />
          )}
        </div>
      </div>

      {quickJumpOpen && (
        <div onClick={() => setQuickJumpOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: 'min(420px, 92vw)', background: theme.surface, borderRadius: 12, padding: 16, border: `1px solid ${theme.border}` }}>
            <h4 style={{ margin: '0 0 10px' }}>Quick Jump (Ctrl+K)</h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {navItems.map((it) => (
                <button key={it.id} onClick={() => { setQuickJumpOpen(false); router.push(it.href); }} style={{ padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, textAlign: 'left', cursor: 'pointer', fontSize: 13 }}>
                  {it.icon} {it.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function WebPosShell({ activeTab = 'pos' }) {
  return (
    <AuthGate requiredRole="merchant" title="DukaanZaar Desktop Web POS">
      {({ user, signOutUser }) => <PosWorkspace user={user} signOutUser={signOutUser} activeTab={activeTab} />}
    </AuthGate>
  );
}

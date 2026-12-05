import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import AuthGate from '../AuthGate';
import PosTerminalPanel from './PosTerminalPanel';
import InventoryLabelsPanel from './InventoryLabelsPanel';
import BackofficeAiSettingsPanel from './BackofficeAiSettingsPanel';
import { POS_THEMES, POS_STRINGS } from '../../lib/offline/posI18n';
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
  const [themeKey, setThemeKey] = useState('blue');
  const [langKey, setLangKey] = useState('en');
  const [uiScale, setUiScale] = useState(100);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [outboxCount, setOutboxCount] = useState(0);
  const [shop, setShop] = useState(null);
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

  const apiFetch = useCallback(async (url, opts = {}) => {
    const token = await user.getIdToken();
    const res = await fetch(url, {
      method: opts.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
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
  }, [user]);

  const reloadAll = useCallback(async () => {
    try {
      const [onb, prodRes, ov] = await Promise.all([
        apiFetch('/api/business/onboarding'),
        apiFetch('/api/products'),
        apiFetch('/api/merchant/overview').catch(() => null)
      ]);
      if (onb?.tenant) {
        setShop(onb.tenant);
        if (onb.tenant.theme && POS_THEMES[onb.tenant.theme]) setThemeKey(onb.tenant.theme);
        if (onb.tenant.language && POS_STRINGS[onb.tenant.language]) setLangKey(onb.tenant.language);
        if (onb.tenant.uiScale) setUiScale(onb.tenant.uiScale);
      }
      const prodList = prodRes?.products || [];
      setProducts(prodList);
      await cacheShopProductsOffline(prodList);
      if (ov) setOverview(ov);
    } catch {
      const cached = await getOfflineShopProducts();
      if (cached.length > 0) setProducts(cached);
    }
    const q = await getOfflineOutbox();
    setOutboxCount(q.length);
  }, [apiFetch]);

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
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
    };
  }, [reloadAll, apiFetch, notify]);

  // Persist multiple held bills locally so reloads never lose counter work
  useEffect(() => {
    saveHeldBillsOffline(heldBills).catch(() => {});
  }, [heldBills]);

  // Desktop POS Keyboard Shortcuts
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
    { id: 'reports', href: '/pos/reports', icon: '📈', label: strings.reports },
    { id: 'ai', href: '/pos/ai', icon: '🤖', label: strings.aiAssistant },
    { id: 'settings', href: '/pos/settings', icon: '⚙️', label: strings.settings }
  ];

  return (
    <div dir={strings.dir} style={{ fontFamily: 'system-ui, -apple-system, sans-serif', background: theme.bg, color: theme.text, minHeight: '100vh', display: 'flex', fontSize: `${uiScale}%` }}>
      {/* Collapsible Sidebar */}
      <aside style={{ width: sidebarCollapsed ? 64 : 216, background: theme.sidebarBg, color: '#F8FAFC', display: 'flex', flexDirection: 'column', transition: 'width 0.15s ease', flexShrink: 0 }}>
        <div style={{ padding: '14px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
          {!sidebarCollapsed && <strong style={{ fontSize: 16 }}>DukaanZaar POS</strong>}
          <button onClick={() => setSidebarCollapsed((v) => !v)} style={{ background: 'rgba(255,255,255,0.12)', border: 'none', color: '#fff', borderRadius: 6, padding: '4px 8px', cursor: 'pointer' }}>
            {sidebarCollapsed ? '→' : '←'}
          </button>
        </div>

        <nav style={{ flex: 1, overflowY: 'auto', padding: '8px 6px' }}>
          {navItems.map((it) => {
            const active = it.id === activeTab;
            return (
              <Link
                key={it.id}
                href={it.href}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: '9px 10px', marginBottom: 3, borderRadius: 8, textDecoration: 'none',
                  background: active ? '#2563EB' : 'transparent', color: active ? '#FFFFFF' : '#CBD5E1', fontWeight: active ? 700 : 500, fontSize: 13
                }}
              >
                <span>{it.icon}</span>
                {!sidebarCollapsed && <span>{it.label}</span>}
              </Link>
            );
          })}
        </nav>

        {!sidebarCollapsed && (
          <div style={{ padding: 10, borderTop: '1px solid rgba(255,255,255,0.1)', fontSize: 12 }}>
            <Link href="/merchant" style={{ color: '#93C5FD', display: 'block', marginBottom: 8, textDecoration: 'none' }}>↗ Classic Merchant ERP</Link>
            <button onClick={signOutUser} style={{ width: '100%', padding: 8, borderRadius: 6, border: 'none', background: '#DC2626', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Sign Out</button>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <header style={{ background: theme.surface, borderBottom: `1px solid ${theme.border}`, padding: '10px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div>
            <strong style={{ fontSize: 16 }}>{shop?.name || 'DukaanZaar Desktop POS'}</strong>
            <span style={{ marginLeft: 10, fontSize: 12, color: theme.muted }}>{shop?.businessTypeId || 'Universal Mode'} • {user.email}</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ padding: '4px 10px', borderRadius: 99, fontSize: 12, fontWeight: 700, background: isOnline ? '#DCFCE7' : '#FEE2E2', color: isOnline ? '#166534' : '#991B1B' }}>
              {isOnline ? strings.online : strings.offline} {outboxCount > 0 ? `(${outboxCount} queued)` : ''}
            </span>
            {outboxCount > 0 && isOnline && (
              <button onClick={async () => { const r = await flushOfflineOutbox(apiFetch); notify(`Synced ${r.synced} queued bills`, 'success'); reloadAll(); }} style={{ padding: '5px 10px', borderRadius: 6, border: 'none', background: theme.action, color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: 12 }}>Sync Queue</button>
            )}
            <button onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})} style={{ padding: '5px 10px', borderRadius: 6, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, cursor: 'pointer', fontSize: 12 }}>⛶ Fullscreen</button>
          </div>
        </header>

        {toast && (
          <div style={{ margin: '8px 16px 0', padding: '9px 14px', borderRadius: 8, background: toast.tone === 'danger' ? '#DC2626' : '#16A34A', color: '#fff', fontWeight: 700, fontSize: 13 }}>
            {toast.msg}
          </div>
        )}

        <div style={{ padding: 14, flex: 1, minHeight: 0, overflowY: 'auto' }}>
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

          {['inventory', 'add_product', 'labels'].includes(activeTab) && (
            <InventoryLabelsPanel
              activeTab={activeTab}
              theme={theme}
              shop={shop}
              products={products}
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
                if (tk) setThemeKey(tk);
                if (lk) setLangKey(lk);
                apiFetch('/api/business/onboarding', { method: 'POST', body: { ...(tk ? { theme: tk } : {}), ...(lk ? { language: lk } : {}) } }).catch(() => {});
              }}
              installPromptEvent={installPromptEvent}
              notify={notify}
            />
          )}
        </div>
      </div>

      {/* Ctrl+K Quick Navigation Modal */}
      {quickJumpOpen && (
        <div onClick={() => setQuickJumpOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: 420, background: theme.surface, borderRadius: 12, padding: 16, border: `1px solid ${theme.border}` }}>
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

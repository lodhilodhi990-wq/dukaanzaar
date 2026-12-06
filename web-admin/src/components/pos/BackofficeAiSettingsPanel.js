import { useState, useEffect } from 'react';
import { BUSINESS_CATEGORIES, BUSINESS_TYPES, SPECIALIZED_MODULES } from '../../data/businessTaxonomy';
import { cacheUniversalCatalogueOffline, getOfflineCatalogueStats, getOfflineOutbox, flushOfflineOutbox } from '../../lib/offline/posIndexedDb';
import {
  connectWebUsbPrinter,
  connectWebSerialPrinter,
  getUsbConnectionStatus,
  getPaperWidthMm,
  setPaperWidthMm,
  getAutoPrintEnabled,
  setAutoPrintEnabled,
  getCashDrawerKickEnabled,
  setCashDrawerKickEnabled,
  openCashDrawer,
  printReceiptSmart
} from '../../lib/usbPrinter';

export default function BackofficeAiSettingsPanel({
  activeTab, // 'dashboard' | 'reports' | 'ai' | 'settings' | 'customers' | 'udhaar' | 'suppliers' | 'purchases' | 'expenses' | 'returns'
  theme,
  shop,
  overview,
  products,
  apiFetch,
  onReloadAll,
  onApplyUiSettings,
  installPromptEvent,
  notify
}) {
  // Reports state
  const [report, setReport] = useState(null);

  // AI Assistant state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiResponse, setAiResponse] = useState(null);
  const [photoHints, setPhotoHints] = useState('');

  // Onboarding / Settings state (explicitly tracks shop's persisted selection without spoofing defaults)
  const [selCatId, setSelCatId] = useState(shop?.businessCategoryId || 'CAT-01');
  const [selTypeId, setSelTypeId] = useState(shop?.businessTypeId || '');
  const [selModules, setSelModules] = useState(Array.isArray(shop?.enabledModules) ? shop.enabledModules : []);
  const [offlineMeta, setOfflineMeta] = useState(null);
  const [downloadingOffline, setDownloadingOffline] = useState(false);

  // Quick backoffice form state
  const [formInput, setFormInput] = useState({ name: '', phone: '', amount: '', reason: '', customerId: '', saleId: '' });

  // Staff / Cashier accounts state
  const [staffList, setStaffList] = useState([]);
  const [maxStaff, setMaxStaff] = useState(5);
  const [staffForm, setStaffForm] = useState({ name: '', email: '', phone: '', role: 'CASHIER', password: '' });
  const [usbStatus, setUsbStatus] = useState(() => getUsbConnectionStatus());
  const [paperMm, setPaperMm] = useState(() => getPaperWidthMm());
  const [autoPrint, setAutoPrint] = useState(() => getAutoPrintEnabled());
  const [drawerKick, setDrawerKick] = useState(() => getCashDrawerKickEnabled());
  const [enterpriseData, setEnterpriseData] = useState(null);
  const [taxForm, setTaxForm] = useState({ taxRatePercent: 0, taxLabel: 'GST', loyaltyRatePkrPerPoint: 100 });
  const [transferForm, setTransferForm] = useState({ variantId: '', fromBranchId: '', toBranchId: '', quantity: 1 });
  const [offlineQueue, setOfflineQueue] = useState([]);
  const [returnMode, setReturnMode] = useState('RETURN'); // 'RETURN' | 'EXCHANGE'
  const [returnForm, setReturnForm] = useState({
    saleId: '',
    returnVariantId: '',
    returnQty: 1,
    exchangeVariantId: '',
    exchangeQty: 1,
    totalRefund: '',
    reason: ''
  });

  useEffect(() => {
    if (shop?.businessCategoryId) setSelCatId(shop.businessCategoryId);
    if (shop?.businessTypeId) setSelTypeId(shop.businessTypeId);
    else if (shop && !shop.businessTypeId) setSelTypeId('');
    if (Array.isArray(shop?.enabledModules)) setSelModules(shop.enabledModules);
  }, [shop]);

  useEffect(() => {
    if (activeTab === 'dashboard' || activeTab === 'reports') {
      apiFetch('/api/reports/summary?days=30').then(setReport).catch(() => {});
      apiFetch('/api/merchant/enterprise?days=30').then((e) => {
        setEnterpriseData(e);
        if (e?.tenant) {
          setTaxForm({
            taxRatePercent: e.tenant.taxRatePercent ?? 0,
            taxLabel: e.tenant.taxLabel || 'GST',
            loyaltyRatePkrPerPoint: e.tenant.loyaltyRatePkrPerPoint || 100
          });
        }
      }).catch(() => {});
    }
    if (activeTab === 'settings') {
      getOfflineCatalogueStats().then(setOfflineMeta).catch(() => {});
      getOfflineOutbox().then(setOfflineQueue).catch(() => {});
      apiFetch('/api/merchant/enterprise?days=30').then((e) => {
        setEnterpriseData(e);
        if (e?.tenant) {
          setTaxForm({
            taxRatePercent: e.tenant.taxRatePercent ?? 0,
            taxLabel: e.tenant.taxLabel || 'GST',
            loyaltyRatePkrPerPoint: e.tenant.loyaltyRatePkrPerPoint || 100
          });
        }
      }).catch(() => {});
      apiFetch('/api/merchant/staff')
        .then((r) => {
          setStaffList(r.staff || []);
          setMaxStaff(r.maxStaff || 5);
        })
        .catch(() => {});
    }
  }, [activeTab]);

  if (activeTab === 'dashboard' || activeTab === 'reports') {
    const r = report || {};
    const cards = [
      { label: "Today's Sales", value: `PKR ${Number(r.todayRevenue || 0).toLocaleString()}`, color: theme.action },
      { label: "Today's Profit", value: `PKR ${Number(r.todayProfit || 0).toLocaleString()}`, color: theme.success },
      { label: '30-Day Net Profit', value: `PKR ${Number(r.netProfit || 0).toLocaleString()}`, color: theme.primary },
      { label: 'Inventory Retail Value', value: `PKR ${Number(r.inventoryRetailValue || 0).toLocaleString()}`, color: theme.text },
      { label: 'Customer Udhaar Due', value: `PKR ${Number(r.totalUdhaarDue || 0).toLocaleString()}`, color: theme.danger },
      { label: 'Low Stock Alerts', value: String(r.lowStockCount || 0), color: theme.danger }
    ];
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
          {cards.map((c) => (
            <div key={c.label} style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 14 }}>
              <div style={{ fontSize: 12, color: theme.muted, fontWeight: 600 }}>{c.label}</div>
              <div style={{ fontSize: 22, fontWeight: 900, color: c.color, marginTop: 4 }}>{c.value}</div>
            </div>
          ))}
        </div>

        <div className="dz-two-col-form">
          <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 16 }}>
            <h3 style={{ marginTop: 0 }}>Top Selling Items</h3>
            {(r.topSelling || []).map((t) => (
              <div key={t.name} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: `1px solid ${theme.border}`, fontSize: 13 }}>
                <span>{t.name}</span><strong>{t.soldQty} sold</strong>
              </div>
            ))}
          </div>
          <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 16 }}>
            <h3 style={{ marginTop: 0 }}>📦 Low Stock &amp; Out-of-Stock Monitor</h3>
            {(products || [])
              .filter((p) => !p.archived && Number(p.variants?.[0]?.quantity ?? 0) <= Number(p.lowStockLimit ?? 5))
              .slice(0, 8)
              .map((p) => {
                const qty = Number(p.variants?.[0]?.quantity ?? 0);
                return (
                  <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: `1px solid ${theme.border}`, fontSize: 13 }}>
                    <span>{p.name}</span>
                    <strong style={{ color: qty === 0 ? theme.danger : '#d97706' }}>{qty === 0 ? 'OUT OF STOCK (0)' : `Left: ${qty}`}</strong>
                  </div>
                );
              })}
            {(r.lowStockItems || []).length === 0 && (
              <div style={{ fontSize: 12, color: theme.success }}>All inventory items are well stocked.</div>
            )}
          </div>
        </div>

        <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 16 }}>
          <h3 style={{ marginTop: 0 }}>🧾 Recent Sales History (Bill-by-Bill &amp; Profit)</h3>
          <div style={{ overflowX: 'auto' }}>
            {(overview?.sales || []).slice(0, 15).map((s) => {
              const profit = Number(s.total || 0) - Number(s.taxAmount || 0) - Number(s.cost || 0);
              return (
                <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: `1px solid ${theme.border}`, fontSize: 13, flexWrap: 'wrap' }}>
                  <div>
                    <strong>{s.localSaleId ? `INV-${s.localSaleId}` : `BILL-${s.id.slice(0, 6).toUpperCase()}`}</strong>
                    <span style={{ color: theme.muted, marginLeft: 8 }}>{new Date(s.createdAt).toLocaleString()}</span>
                    <div style={{ fontSize: 11, color: theme.muted }}>{s.receipt || `${(s.items || []).length} item(s)`}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <strong>PKR {Number(s.total || 0).toLocaleString()}</strong>
                    <div style={{ fontSize: 11, color: profit >= 0 ? theme.success : theme.danger }}>Profit: PKR {profit.toLocaleString()}</div>
                  </div>
                </div>
              );
            })}
            {(overview?.sales || []).length === 0 && (
              <div style={{ fontSize: 12, color: theme.muted }}>No completed sales recorded yet.</div>
            )}
          </div>
        </div>

        <div className="dz-two-col-form" style={{ marginTop: 16 }}>
          <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h3 style={{ margin: 0 }}>⏰ Expiry &amp; Dead-Stock Alerts</h3>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const csv = await apiFetch('/api/merchant/enterprise?days=30&export=csv');
                    const blob = new Blob([typeof csv === 'string' ? csv : JSON.stringify(csv)], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'dukaanzaar-accounting-30d.csv';
                    a.click();
                    URL.revokeObjectURL(url);
                    notify('Accounting CSV downloaded!', 'success');
                  } catch (err) {
                    notify(err.message || 'CSV export failed', 'danger');
                  }
                }}
                style={{ padding: '6px 12px', borderRadius: 8, border: 'none', background: theme.primary, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
              >
                ⬇ Export Accounting CSV
              </button>
            </div>
            <div style={{ fontSize: 12, fontWeight: 700, color: theme.danger, marginBottom: 4 }}>Expiring / Expired ({(enterpriseData?.expiryAlerts || []).length})</div>
            {(enterpriseData?.expiryAlerts || []).slice(0, 6).map((ex, idx) => (
              <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: `1px solid ${theme.border}`, fontSize: 12 }}>
                <span>{ex.productName} ({ex.batchNumber})</span>
                <strong style={{ color: ex.expired ? theme.danger : '#d97706' }}>{new Date(ex.expiryDate).toLocaleDateString()} • Qty {ex.quantity}</strong>
              </div>
            ))}
            <div style={{ fontSize: 12, fontWeight: 700, color: theme.muted, marginTop: 10, marginBottom: 4 }}>Dead-Stock 30d ({(enterpriseData?.deadStock || []).length})</div>
            {(enterpriseData?.deadStock || []).slice(0, 6).map((ds) => (
              <div key={ds.variantId} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: `1px solid ${theme.border}`, fontSize: 12 }}>
                <span>{ds.productName}</span><span>Qty {ds.quantity} (PKR {ds.stockValue.toLocaleString()})</span>
              </div>
            ))}
          </div>

          <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 16 }}>
            <h3 style={{ marginTop: 0 }}>🏢 Multi-Branch Profit &amp; Stock Transfer</h3>
            {(enterpriseData?.branchSummary || []).map((b) => (
              <div key={b.branchId} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: `1px solid ${theme.border}`, fontSize: 12 }}>
                <span><strong>{b.branchName}</strong> ({b.salesCount} bills)</span>
                <strong style={{ color: b.netProfit >= 0 ? theme.success : theme.danger }}>Net: PKR {b.netProfit.toLocaleString()}</strong>
              </div>
            ))}
            {(enterpriseData?.branchSummary || []).length >= 2 && (
              <div style={{ marginTop: 10, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <select value={transferForm.variantId} onChange={(e) => setTransferForm({ ...transferForm, variantId: e.target.value })} style={{ gridColumn: '1 / -1', padding: 7, borderRadius: 6, border: `1px solid ${theme.border}` }}>
                  <option value="">Select Product to Transfer...</option>
                  {(products || []).flatMap((p) => (p.variants || []).map((v) => (
                    <option key={v.id} value={v.id}>{p.name} ({v.quantity} avail)</option>
                  )))}
                </select>
                <select value={transferForm.fromBranchId} onChange={(e) => setTransferForm({ ...transferForm, fromBranchId: e.target.value })} style={{ padding: 7, borderRadius: 6, border: `1px solid ${theme.border}` }}>
                  <option value="">From Branch...</option>
                  {(enterpriseData?.branchSummary || []).map((b) => <option key={b.branchId} value={b.branchId}>{b.branchName}</option>)}
                </select>
                <select value={transferForm.toBranchId} onChange={(e) => setTransferForm({ ...transferForm, toBranchId: e.target.value })} style={{ padding: 7, borderRadius: 6, border: `1px solid ${theme.border}` }}>
                  <option value="">To Branch...</option>
                  {(enterpriseData?.branchSummary || []).map((b) => <option key={b.branchId} value={b.branchId}>{b.branchName}</option>)}
                </select>
                <input type="number" min="1" value={transferForm.quantity} onChange={(e) => setTransferForm({ ...transferForm, quantity: Number(e.target.value || 1) })} style={{ padding: 7, borderRadius: 6, border: `1px solid ${theme.border}` }} />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiFetch('/api/merchant/enterprise', { method: 'POST', body: { action: 'TRANSFER_STOCK', data: transferForm } });
                      notify('Branch stock transfer recorded!', 'success');
                      const e = await apiFetch('/api/merchant/enterprise?days=30');
                      setEnterpriseData(e);
                    } catch (err) {
                      notify(err.message || 'Transfer failed', 'danger');
                    }
                  }}
                  style={{ padding: 8, borderRadius: 6, border: 'none', background: theme.action, color: '#fff', fontWeight: 700, cursor: 'pointer' }}
                >
                  Transfer Stock
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'ai') {
    const runAi = async (textOverride) => {
      const prompt = textOverride || aiPrompt;
      if (!prompt.trim()) return;
      try {
        const res = await apiFetch('/api/ai/interpret', { method: 'POST', body: { text: prompt } });
        setAiResponse(res);
      } catch (e) {
        notify(e.message || 'AI error', 'danger');
      }
    };

    const handlePhotoUpload = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const res = await apiFetch('/api/ai/recognize', {
            method: 'POST',
            body: { filename: file.name, hints: photoHints, imageBase64: reader.result }
          });
          setAiResponse({ ...res, actionType: 'PHOTO_RECOGNIZE' });
        } catch (err) {
          notify(err.message || 'Photo recognition failed', 'danger');
        }
      };
      reader.readAsDataURL(file);
    };

    return (
      <div className="dz-two-col-form">
        <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 18 }}>
          <h2 style={{ marginTop: 0 }}>AI Business Assistant (English + Roman Urdu)</h2>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
            {[
              '20 pieces Samsung Type-C cable 450 ka khareeda 650 me bechna hai',
              'Tapal Danedar ki price 500 kar do',
              'aaj ki sale aur munafa kitna hua',
              'kon sa stock kam hai aur kis customer par udhaar hai'
            ].map((sample) => (
              <button key={sample} onClick={() => { setAiPrompt(sample); runAi(sample); }} style={{ fontSize: 11, padding: '5px 9px', borderRadius: 99, border: `1px solid ${theme.border}`, background: theme.surfaceAlt, color: theme.text, cursor: 'pointer' }}>
                {sample}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <input value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} placeholder="Type command in English or Roman Urdu..." style={{ flex: 1, padding: 10, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
            <button onClick={() => runAi()} style={{ padding: '0 18px', borderRadius: 8, border: 'none', background: theme.action, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Analyze</button>
          </div>

          <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid ${theme.border}` }}>
            <h4 style={{ margin: '0 0 8px' }}>📷 Product Photo Recognition</h4>
            <div style={{ display: 'flex', gap: 8 }}>
              <input placeholder="Optional text/label hint (e.g. Panadol or Anker 20W)..." value={photoHints} onChange={(e) => setPhotoHints(e.target.value)} style={{ flex: 1, padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
              <input type="file" accept="image/*" onChange={handlePhotoUpload} />
            </div>
          </div>
        </div>

        <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 18 }}>
          <h3 style={{ marginTop: 0 }}>AI Proposal & Confirmation</h3>
          {!aiResponse ? <p style={{ color: theme.muted }}>Ask a question or give a stock/price instruction on the left.</p> : (
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: theme.action }}>{aiResponse.actionType} • {aiResponse.provider}</div>
              <p style={{ fontSize: 14, fontWeight: 600 }}>{aiResponse.message}</p>
              {aiResponse.confirmationRequired && aiResponse.proposedPayload && (
                <button
                  onClick={async () => {
                    await apiFetch('/api/ai/confirm', { method: 'POST', body: { proposalId: aiResponse.proposalId, actionType: aiResponse.actionType, payload: aiResponse.proposedPayload } });
                    notify('AI Proposal confirmed & saved!', 'success');
                    onReloadAll();
                  }}
                  style={{ padding: '10px 16px', borderRadius: 8, border: 'none', background: theme.success, color: '#fff', fontWeight: 800, cursor: 'pointer' }}
                >
                  ✓ Confirm & Execute Action
                </button>
              )}
              {(aiResponse.candidates || []).length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <div style={{ fontSize: 12, color: theme.muted, marginBottom: 4 }}>Matched Candidates:</div>
                  {aiResponse.candidates.map((c, idx) => (
                    <div key={idx} style={{ padding: 7, borderBottom: `1px solid ${theme.border}`, fontSize: 12, display: 'flex', justifyContent: 'space-between' }}>
                      <span>{c.name} {c.variantName || ''}</span>
                      <strong>{c.source === 'MERCHANT' && c.suggestedPrice !== null ? `PKR ${c.suggestedPrice}` : 'Enter Price'}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeTab === 'settings') {
    const typesInCat = BUSINESS_TYPES.filter((t) => t.categoryId === selCatId);
    const saveOnboarding = async () => {
      try {
        await apiFetch('/api/business/onboarding', {
          method: 'POST',
          body: { businessCategoryId: selCatId, businessTypeId: selTypeId, enabledModules: selModules, onboardingCompleted: true }
        });
        notify('Business Type & Modules updated cleanly (all existing products & sales preserved)!', 'success');
        await onReloadAll();
      } catch (e) {
        notify(e.message || 'Update failed', 'danger');
      }
    };

    const downloadOfflinePack = async () => {
      setDownloadingOffline(true);
      try {
        const mods = selModules.join(',');
        const pack = await apiFetch(`/api/catalogue/download?businessTypeId=${encodeURIComponent(selTypeId)}&modules=${encodeURIComponent(mods)}`);
        await cacheUniversalCatalogueOffline(pack.items || [], { version: pack.version, businessTypeId: selTypeId });
        setOfflineMeta(await getOfflineCatalogueStats());
        notify(`Downloaded ${(pack.items || []).length} templates to Windows IndexedDB for 100% offline search!`, 'success');
      } catch (e) {
        notify(e.message || 'Download failed', 'danger');
      } finally {
        setDownloadingOffline(false);
      }
    };

    return (
      <div className="dz-two-col-form">
        <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 18 }}>
          <h2 style={{ marginTop: 0 }}>Universal Business Configuration (25 Categories × 175 Types)</h2>
          <p style={{ fontSize: 13, color: theme.muted }}>Changing your shop category or enabling extra modules NEVER deletes products, sales, or Hisaab records.</p>

          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>1. Main Business Category (25)</label>
          <select
            value={selCatId}
            onChange={(e) => {
              const cid = e.target.value;
              setSelCatId(cid);
              const first = BUSINESS_TYPES.find((t) => t.categoryId === cid);
              if (first) {
                setSelTypeId(first.id);
                setSelModules(first.enabledModules);
              }
            }}
            style={{ width: '100%', padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, marginBottom: 10 }}
          >
            {BUSINESS_CATEGORIES.map((c) => <option key={c.code} value={c.code}>{c.icon} {c.code} — {c.name}</option>)}
          </select>

          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>2. Specific Business Type ({typesInCat.length} in category)</label>
          <select
            value={selTypeId}
            onChange={(e) => {
              const bt = BUSINESS_TYPES.find((t) => t.id === e.target.value);
              setSelTypeId(e.target.value);
              if (bt) setSelModules(bt.enabledModules);
            }}
            style={{ width: '100%', padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, marginBottom: 12 }}
          >
            {typesInCat.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>

          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>3. Enable Multi-Module Features for This Shop</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 14 }}>
            {SPECIALIZED_MODULES.map((m) => {
              const checked = selModules.includes(m.code);
              return (
                <label key={m.code} style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12, padding: 6, borderRadius: 6, background: theme.bg, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => setSelModules((prev) => checked ? prev.filter((x) => x !== m.code) : [...prev, m.code])}
                  />
                  <span>{m.icon} {m.name}</span>
                </label>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button onClick={saveOnboarding} style={{ flex: 1, minWidth: 160, padding: 11, borderRadius: 8, border: 'none', background: theme.primary, color: '#fff', fontWeight: 800, cursor: 'pointer' }}>Save Business Configuration</button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await apiFetch('/api/merchant/business-change-request', {
                    method: 'POST',
                    body: {
                      primaryCategoryId: selCatId,
                      primaryBusinessTypeId: selTypeId,
                      requestedModules: selModules,
                      reason: 'Requested via Merchant Shop Setup'
                    }
                  });
                  notify('Category change request submitted for Super Admin approval!', 'success');
                } catch (e) {
                  notify(e.message || 'Request failed', 'danger');
                }
              }}
              style={{ flex: 1, minWidth: 160, padding: 11, borderRadius: 8, border: `1px solid ${theme.primary}`, background: theme.surfaceAlt, color: theme.primary, fontWeight: 800, cursor: 'pointer' }}
            >
              📩 Request Admin Approval
            </button>
            <button onClick={downloadOfflinePack} disabled={downloadingOffline} style={{ flex: 1, minWidth: 160, padding: 11, borderRadius: 8, border: 'none', background: theme.success, color: '#fff', fontWeight: 800, cursor: 'pointer' }}>
              {downloadingOffline ? 'Downloading...' : '⬇ Sync Offline Catalogue'}
            </button>
          </div>
          {offlineMeta && <div style={{ marginTop: 8, fontSize: 12, color: theme.muted }}>IndexedDB Offline Cache: {offlineMeta.count} templates (v{offlineMeta.version})</div>}
        </div>

        <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 18 }}>
          <h3 style={{ marginTop: 0 }}>Windows PWA, Theme & Keyboard Shortcuts</h3>
          {installPromptEvent && (
            <button onClick={() => installPromptEvent.prompt()} style={{ width: '100%', padding: 11, borderRadius: 8, border: 'none', background: theme.action, color: '#fff', fontWeight: 800, cursor: 'pointer', marginBottom: 12 }}>
              ⬇ Install DukaanZaar POS Windows App (PWA)
            </button>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button onClick={() => onApplyUiSettings({ themeKey: 'blue' })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, cursor: 'pointer' }}>Theme: DukaanZaar Navy (#1048B5)</button>
            <button onClick={() => onApplyUiSettings({ themeKey: 'light' })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, cursor: 'pointer' }}>Theme: Crisp Daylight</button>
            <button onClick={() => onApplyUiSettings({ themeKey: 'dark' })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, cursor: 'pointer' }}>Theme: Counter Night</button>
            <div style={{ display: 'flex', gap: 6 }}>
              <button onClick={() => onApplyUiSettings({ langKey: 'en' })} style={{ flex: 1, padding: 8, borderRadius: 8 }}>English</button>
              <button onClick={() => onApplyUiSettings({ langKey: 'roman' })} style={{ flex: 1, padding: 8, borderRadius: 8 }}>Roman Urdu</button>
              <button onClick={() => onApplyUiSettings({ langKey: 'ur' })} style={{ flex: 1, padding: 8, borderRadius: 8 }}>اردو (RTL)</button>
            </div>
          </div>
          <h4 style={{ margin: '14px 0 6px' }}>Desktop Shortcuts</h4>
          <ul style={{ fontSize: 12, color: theme.muted, paddingLeft: 18, lineHeight: 1.7 }}>
            <li><strong>F2</strong>: Product Autocomplete Search</li>
            <li><strong>F3</strong>: Focus QR / Barcode Scanner</li>
            <li><strong>F6</strong>: Hold Bill & Open New Tab</li>
            <li><strong>F9 / Ctrl+Enter</strong>: Complete Bill</li>
            <li><strong>+ / -</strong>: Adjust Selected Line Qty</li>
          </ul>
        </div>

        <div style={{ gridColumn: '1 / -1', background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>🔌 USB Thermal Printer &amp; USB Scanner (PC without Bluetooth)</h3>
            <span style={{ fontSize: 12, fontWeight: 700, color: usbStatus.usbConnected || usbStatus.serialConnected ? theme.success : theme.muted }}>
              {usbStatus.usbConnected
                ? `Connected via WebUSB (${usbStatus.usbDeviceName || 'USB Printer'})`
                : usbStatus.serialConnected
                ? 'Connected via USB Serial (COM)'
                : 'Ready: Browser USB Print (58/80mm) & USB HID Scanner'}
            </span>
          </div>
          <p style={{ margin: '0 0 12px', fontSize: 12, color: theme.muted, lineHeight: 1.6 }}>
            <strong>USB Barcode Scanner:</strong> Plug in via USB, press <strong>F3</strong> (or click the scanner bar) on the POS screen and scan — zero app install needed.
            <br />
            <strong>USB Thermal Printer (58mm / 80mm):</strong> Connect directly in Chrome/Edge via WebUSB or COM Serial, or use built-in Browser USB Print with your Windows/Mac printer driver.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              value={paperMm}
              onChange={(e) => {
                const mm = Number(e.target.value) === 58 ? 58 : 80;
                setPaperWidthMm(mm);
                setPaperMm(mm);
              }}
              style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }}
            >
              <option value={80}>Paper: 80mm Thermal</option>
              <option value={58}>Paper: 58mm Thermal</option>
            </select>
            <button
              type="button"
              onClick={async () => {
                try {
                  const st = await connectWebUsbPrinter();
                  setUsbStatus(st);
                  notify('USB Printer connected via WebUSB!', 'success');
                } catch (err) {
                  notify(err.message || 'Could not connect WebUSB printer', 'danger');
                }
              }}
              style={{ padding: '9px 14px', borderRadius: 8, border: 'none', background: theme.primary, color: '#fff', fontWeight: 700, cursor: 'pointer' }}
            >
              🔌 Connect USB Printer (WebUSB)
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  const st = await connectWebSerialPrinter(9600);
                  setUsbStatus(st);
                  notify('USB Serial (COM) Printer connected!', 'success');
                } catch (err) {
                  notify(err.message || 'Could not connect Serial printer', 'danger');
                }
              }}
              style={{ padding: '9px 14px', borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.surfaceAlt, color: theme.text, fontWeight: 700, cursor: 'pointer' }}
            >
              🔌 Connect USB Serial (COM)
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await printReceiptSmart({
                    shopName: shop?.name || 'DukaanZaar POS',
                    currency: shop?.currency || 'PKR',
                    receipt: { id: 'TEST-USB', total: 100, items: [{ name: 'Test USB Receipt Item', qty: 1, price: 100 }] }
                  });
                  notify(`Test receipt sent via ${res.mode === 'BROWSER_PRINT' ? 'Browser USB Print' : res.mode}`, 'success');
                } catch (err) {
                  notify(err.message || 'Test print failed', 'danger');
                }
              }}
              style={{ padding: '9px 14px', borderRadius: 8, border: 'none', background: theme.success, color: '#fff', fontWeight: 700, cursor: 'pointer' }}
            >
              🖨️ Test USB Print
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await openCashDrawer();
                  notify(`Cash Drawer kicked via ${res.mode}!`, 'success');
                } catch (err) {
                  notify(err.message || 'Cash drawer error', 'danger');
                }
              }}
              style={{ padding: '9px 14px', borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.surfaceAlt, color: theme.text, fontWeight: 700, cursor: 'pointer' }}
            >
              💵 Kick Cash Drawer
            </button>
          </div>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 12, fontSize: 13 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={autoPrint}
                onChange={(e) => {
                  setAutoPrintEnabled(e.target.checked);
                  setAutoPrint(e.target.checked);
                }}
              />
              Auto-Print Receipt After Checkout
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={drawerKick}
                onChange={(e) => {
                  setCashDrawerKickEnabled(e.target.checked);
                  setDrawerKick(e.target.checked);
                }}
              />
              Open Cash Drawer on Print (ESC p)
            </label>
          </div>
        </div>

        <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 18 }}>
          <h3 style={{ marginTop: 0 }}>🧾 Tax / GST &amp; Loyalty Points</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 10 }}>
            <div>
              <label style={{ fontSize: 11, color: theme.muted }}>Tax % (e.g. 18)</label>
              <input type="number" min="0" max="50" step="0.5" value={taxForm.taxRatePercent} onChange={(e) => setTaxForm({ ...taxForm, taxRatePercent: Number(e.target.value || 0) })} style={{ width: '100%', padding: 8, borderRadius: 8, border: `1px solid ${theme.border}` }} />
            </div>
            <div>
              <label style={{ fontSize: 11, color: theme.muted }}>Tax Label</label>
              <input value={taxForm.taxLabel} onChange={(e) => setTaxForm({ ...taxForm, taxLabel: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 8, border: `1px solid ${theme.border}` }} />
            </div>
            <div>
              <label style={{ fontSize: 11, color: theme.muted }}>PKR / 1 Point</label>
              <input type="number" min="10" value={taxForm.loyaltyRatePkrPerPoint} onChange={(e) => setTaxForm({ ...taxForm, loyaltyRatePkrPerPoint: Number(e.target.value || 100) })} style={{ width: '100%', padding: 8, borderRadius: 8, border: `1px solid ${theme.border}` }} />
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              try {
                await apiFetch('/api/merchant/enterprise', { method: 'POST', body: { action: 'UPDATE_TAX_LOYALTY', data: taxForm } });
                notify('Tax & Loyalty settings saved!', 'success');
                onReloadAll();
              } catch (err) {
                notify(err.message || 'Save failed', 'danger');
              }
            }}
            style={{ width: '100%', padding: 10, borderRadius: 8, border: 'none', background: theme.primary, color: '#fff', fontWeight: 700, cursor: 'pointer' }}
          >
            💾 Save Tax &amp; Loyalty Rules
          </button>
        </div>

        <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <h3 style={{ margin: 0 }}>🔄 Offline Sync Center ({offlineQueue.length})</h3>
            <button
              type="button"
              onClick={async () => {
                const res = await flushOfflineOutbox(apiFetch);
                const updated = await getOfflineOutbox();
                setOfflineQueue(updated);
                notify(`Synced ${res.synced} offline item(s); ${res.remaining} remaining.`, 'success');
                if (res.synced > 0) onReloadAll();
              }}
              style={{ padding: '6px 12px', borderRadius: 8, border: 'none', background: theme.success, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
            >
              Sync All Now
            </button>
          </div>
          {offlineQueue.length === 0 ? (
            <div style={{ fontSize: 12, color: theme.muted }}>All offline operations are synced with the cloud.</div>
          ) : (
            offlineQueue.slice(0, 8).map((op) => (
              <div key={op.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: `1px solid ${theme.border}`, fontSize: 12 }}>
                <span>{op.opType} • {new Date(op.createdAt).toLocaleTimeString()}</span>
                <span style={{ color: '#d97706', fontWeight: 700 }}>PENDING</span>
              </div>
            ))
          )}
        </div>

        <div style={{ gridColumn: '1 / -1', background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>👥 Staff &amp; Cashier Accounts ({staffList.length} / {maxStaff})</h3>
            <span style={{ fontSize: 12, color: theme.muted }}>Owner can add Cashier or Manager accounts with Email + Password access</span>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await apiFetch('/api/merchant/staff', { method: 'POST', body: staffForm });
                notify(`Added ${staffForm.email} (${staffForm.role})!${res.firebaseProvisioning?.created ? ' Login password set.' : ''}`, 'success');
                setStaffForm({ name: '', email: '', phone: '', role: 'CASHIER', password: '' });
                const refreshed = await apiFetch('/api/merchant/staff');
                setStaffList(refreshed.staff || []);
              } catch (err) {
                notify(err.message || 'Could not add staff', 'danger');
              }
            }}
            style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8, marginBottom: 12 }}
          >
            <input placeholder="Staff Name" value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} style={{ padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
            <input type="email" required placeholder="Staff Gmail *" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} style={{ padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
            <select value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })} style={{ padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }}>
              <option value="CASHIER">Cashier (POS Billing)</option>
              <option value="MANAGER">Manager (Inventory &amp; POS)</option>
            </select>
            <input type="password" placeholder="Login Password (min 6)" value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} style={{ padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
            <button type="submit" style={{ padding: 9, borderRadius: 8, border: 'none', background: theme.primary, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>+ Add Staff</button>
          </form>
          <div style={{ display: 'grid', gap: 6 }}>
            {staffList.map((st) => (
              <div key={st.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '8px 10px', borderRadius: 8, background: theme.bg, border: `1px solid ${theme.border}`, fontSize: 13 }}>
                <div>
                  <strong>{st.name || st.email}</strong> <span style={{ color: theme.muted }}>({st.email})</span> • <strong>{st.role}</strong> • <span style={{ color: st.active ? '#10b981' : '#ef4444' }}>{st.active ? 'ACTIVE' : 'DISABLED'}</span>
                </div>
                {st.role !== 'OWNER' && (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch('/api/merchant/staff', { method: 'PATCH', body: { userId: st.id, active: !st.active } });
                        const refreshed = await apiFetch('/api/merchant/staff');
                        setStaffList(refreshed.staff || []);
                      }}
                      style={{ padding: '4px 10px', borderRadius: 6, border: 'none', background: st.active ? '#f59e0b' : '#10b981', color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                    >
                      {st.active ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch('/api/merchant/staff', { method: 'PATCH', body: { userId: st.id, action: 'SEND_RESET' } });
                        notify(`Password reset sent to ${st.email}`, 'success');
                      }}
                      style={{ padding: '4px 10px', borderRadius: 6, border: 'none', background: '#0ea5e9', color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                    >
                      🔑 Reset PW
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Customers, Udhaar, Expenses, Suppliers, Purchases, Returns Backoffice View
  const customers = overview?.customers || [];
  const expenses = overview?.expenses || [];
  const sales = overview?.sales || [];
  const suppliers = overview?.suppliers || [];
  const purchaseOrders = overview?.purchaseOrders || [];

  const submitMerchantAction = async (action, data) => {
    await apiFetch('/api/merchant/actions', { method: 'POST', body: { action, data } });
    notify(`${action} saved!`, 'success');
    onReloadAll();
  };

  return (
    <div className="dz-two-col-form">
      <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 16 }}>
        <h3 style={{ marginTop: 0 }}>Quick {activeTab.toUpperCase()} Action</h3>
        {(activeTab === 'customers' || activeTab === 'udhaar') && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <input placeholder="Customer Name" value={formInput.name} onChange={(e) => setFormInput({ ...formInput, name: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}` }} />
            <input placeholder="WhatsApp / Phone" value={formInput.phone} onChange={(e) => setFormInput({ ...formInput, phone: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}` }} />
            <button onClick={() => submitMerchantAction('UPSERT_CUSTOMER', { name: formInput.name, phone: formInput.phone })} style={{ padding: 10, borderRadius: 8, border: 'none', background: theme.primary, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Save Customer</button>
            <hr style={{ width: '100%', borderColor: theme.border }} />
            <select value={formInput.customerId} onChange={(e) => setFormInput({ ...formInput, customerId: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}` }}>
              <option value="">Select Customer for Payment...</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name} (Due: {c.balance})</option>)}
            </select>
            <input type="number" placeholder="Collection Amount (PKR)" value={formInput.amount} onChange={(e) => setFormInput({ ...formInput, amount: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}` }} />
            <button onClick={() => submitMerchantAction('RECORD_UDHAAR', { customerId: formInput.customerId, amount: Number(formInput.amount), type: 'COLLECTION' })} style={{ padding: 10, borderRadius: 8, border: 'none', background: theme.success, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Record Udhaar Payment</button>
          </div>
        )}
        {activeTab === 'expenses' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <input placeholder="Expense Title (Rent, Electricity, Tea)" value={formInput.name} onChange={(e) => setFormInput({ ...formInput, name: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}` }} />
            <input type="number" placeholder="Amount (PKR)" value={formInput.amount} onChange={(e) => setFormInput({ ...formInput, amount: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}` }} />
            <button onClick={() => submitMerchantAction('ADD_EXPENSE', { category: 'General', title: formInput.name, amount: Number(formInput.amount) })} style={{ padding: 10, borderRadius: 8, border: 'none', background: theme.danger, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Record Expense</button>
          </div>
        )}
        {(activeTab === 'suppliers' || activeTab === 'purchases') && (
          <div style={{ fontSize: 13, color: theme.muted }}>Manage Purchase Orders & linked Supplier accounts cleanly below or in Merchant ERP. Active Suppliers: {suppliers.length}.</div>
        )}
        {activeTab === 'returns' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                onClick={() => setReturnMode('RETURN')}
                style={{ flex: 1, padding: 8, borderRadius: 8, border: 'none', background: returnMode === 'RETURN' ? theme.primary : theme.surfaceAlt, color: returnMode === 'RETURN' ? '#fff' : theme.text, fontWeight: 700, cursor: 'pointer' }}
              >
                ↩️ Return / Refund
              </button>
              <button
                type="button"
                onClick={() => setReturnMode('EXCHANGE')}
                style={{ flex: 1, padding: 8, borderRadius: 8, border: 'none', background: returnMode === 'EXCHANGE' ? theme.primary : theme.surfaceAlt, color: returnMode === 'EXCHANGE' ? '#fff' : theme.text, fontWeight: 700, cursor: 'pointer' }}
              >
                🔄 Exchange (Badli)
              </button>
            </div>
            <select
              value={returnForm.saleId}
              onChange={(e) => setReturnForm({ ...returnForm, saleId: e.target.value })}
              style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }}
            >
              <option value="">Select Bill / Receipt #...</option>
              {sales.slice(0, 30).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.localSaleId ? `INV-${s.localSaleId}` : s.id.slice(0, 8)} • PKR {s.total} ({new Date(s.createdAt).toLocaleDateString()})
                </option>
              ))}
            </select>
            <select
              value={returnForm.returnVariantId}
              onChange={(e) => setReturnForm({ ...returnForm, returnVariantId: e.target.value })}
              style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }}
            >
              <option value="">Returned Item (Restock +Qty)...</option>
              {(products || []).flatMap((p) => (p.variants || []).map((v) => (
                <option key={v.id} value={v.id}>{p.name} (PKR {v.price})</option>
              )))}
            </select>
            {returnMode === 'RETURN' ? (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <input
                  type="number"
                  min="1"
                  placeholder="Return Qty"
                  value={returnForm.returnQty}
                  onChange={(e) => setReturnForm({ ...returnForm, returnQty: Number(e.target.value || 1) })}
                  style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}` }}
                />
                <input
                  type="number"
                  min="1"
                  placeholder="Refund PKR"
                  value={returnForm.totalRefund}
                  onChange={(e) => setReturnForm({ ...returnForm, totalRefund: e.target.value })}
                  style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}` }}
                />
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <select
                  value={returnForm.exchangeVariantId}
                  onChange={(e) => setReturnForm({ ...returnForm, exchangeVariantId: e.target.value })}
                  style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }}
                >
                  <option value="">Replacement Item (Issue New)...</option>
                  {(products || []).flatMap((p) => (p.variants || []).map((v) => (
                    <option key={v.id} value={v.id}>{p.name} (PKR {v.price} • Stock: {v.quantity})</option>
                  )))}
                </select>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  <input type="number" min="1" placeholder="Return Qty" value={returnForm.returnQty} onChange={(e) => setReturnForm({ ...returnForm, returnQty: Number(e.target.value || 1) })} style={{ padding: 8, borderRadius: 8, border: `1px solid ${theme.border}` }} />
                  <input type="number" min="1" placeholder="New Item Qty" value={returnForm.exchangeQty} onChange={(e) => setReturnForm({ ...returnForm, exchangeQty: Number(e.target.value || 1) })} style={{ padding: 8, borderRadius: 8, border: `1px solid ${theme.border}` }} />
                </div>
              </div>
            )}
            <input
              placeholder="Reason (e.g. Defective / Size exchange)"
              value={returnForm.reason}
              onChange={(e) => setReturnForm({ ...returnForm, reason: e.target.value })}
              style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}` }}
            />
            <button
              type="button"
              onClick={async () => {
                try {
                  if (returnMode === 'RETURN') {
                    await submitMerchantAction('RECORD_RETURN', {
                      saleId: returnForm.saleId,
                      totalRefund: Number(returnForm.totalRefund || 0),
                      restockVariantId: returnForm.returnVariantId || null,
                      restockQty: Number(returnForm.returnQty || 1),
                      reason: returnForm.reason || 'Customer return'
                    });
                  } else {
                    const r = await apiFetch('/api/merchant/actions', {
                      method: 'POST',
                      body: { action: 'PROCESS_EXCHANGE', data: returnForm }
                    });
                    const diff = Number(r.result?.differencePkr || 0);
                    notify(
                      diff > 0
                        ? `Exchange done! Collect extra PKR ${diff.toLocaleString()}`
                        : diff < 0
                        ? `Exchange done! Refund PKR ${Math.abs(diff).toLocaleString()}`
                        : 'Even Exchange completed (PKR 0 difference)!',
                      'success'
                    );
                    onReloadAll();
                  }
                  setReturnForm({ saleId: '', returnVariantId: '', returnQty: 1, exchangeVariantId: '', exchangeQty: 1, totalRefund: '', reason: '' });
                } catch (err) {
                  notify(err.message || 'Return/Exchange failed', 'danger');
                }
              }}
              style={{ padding: 10, borderRadius: 8, border: 'none', background: theme.success, color: '#fff', fontWeight: 800, cursor: 'pointer' }}
            >
              {returnMode === 'RETURN' ? '✓ Process Return & Restock' : '✓ Process Exchange (Badli)'}
            </button>
          </div>
        )}
      </div>

      <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 16, maxHeight: '75vh', overflowY: 'auto' }}>
        <h3 style={{ marginTop: 0 }}>Records</h3>
        {(activeTab === 'customers' || activeTab === 'udhaar') && customers.map((c) => (
          <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: `1px solid ${theme.border}` }}>
            <span><strong>{c.name}</strong> ({c.phone || 'No phone'})</span>
            <strong style={{ color: c.balance > 0 ? theme.danger : theme.success }}>PKR {c.balance}</strong>
          </div>
        ))}
        {activeTab === 'expenses' && expenses.map((e) => (
          <div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: `1px solid ${theme.border}` }}>
            <span>{e.title || e.category}</span><strong>PKR {e.amount}</strong>
          </div>
        ))}
        {(activeTab === 'suppliers' || activeTab === 'purchases') && purchaseOrders.map((po) => (
          <div key={po.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: `1px solid ${theme.border}` }}>
            <span>PO #{po.poNumber} ({po.status})</span><strong>PKR {po.totalCost}</strong>
          </div>
        ))}
        {activeTab === 'returns' && sales.slice(0, 20).map((s) => (
          <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: `1px solid ${theme.border}`, fontSize: 13 }}>
            <div>
              <strong>{s.localSaleId ? `INV-${s.localSaleId}` : `BILL-${s.id.slice(0, 6).toUpperCase()}`}</strong> • {new Date(s.createdAt).toLocaleString()}
              <div style={{ fontSize: 11, color: theme.muted }}>{s.receipt || ''}</div>
            </div>
            <strong>PKR {s.total}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

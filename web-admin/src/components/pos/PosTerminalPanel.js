import { useState, useRef, useEffect } from 'react';
import {
  offlineSearchAutocomplete,
  offlineResolveScanCode,
  enqueueOfflineOperation
} from '../../lib/offline/posIndexedDb';

export default function PosTerminalPanel({
  theme,
  strings,
  shop,
  products,
  customers,
  searchInputRef,
  scanInputRef,
  apiFetch,
  onReloadAll,
  isOnline,
  heldBills,
  activeBillIndex,
  setHeldBills,
  setActiveBillIndex,
  notify
}) {
  const [scanCode, setScanCode] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [selectedCartIdx, setSelectedCartIdx] = useState(0);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastReceipt, setLastReceipt] = useState(null);
  const videoRef = useRef(null);
  const lastScanRef = useRef({ code: '', ts: 0 });

  const currentBill = heldBills[activeBillIndex] || {
    id: 'BILL-1',
    label: 'Bill #1',
    items: [],
    discount: 0,
    tenderMethod: 'CASH',
    splitCash: '',
    splitDigital: '',
    customerId: '',
    note: ''
  };

  const updateCurrentBill = (updater) => {
    setHeldBills((prev) =>
      prev.map((b, idx) => (idx === activeBillIndex ? (typeof updater === 'function' ? updater(b) : { ...b, ...updater }) : b))
    );
  };

  // Debounced 2-character autocomplete
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        if (isOnline) {
          const res = await apiFetch(`/api/catalogue/search?q=${encodeURIComponent(q)}&limit=12`);
          if (!cancelled) setSuggestions(res.suggestions || []);
        } else {
          const local = await offlineSearchAutocomplete(q, shop?.businessTypeId, shop?.enabledModules || [], 12);
          if (!cancelled) setSuggestions(local);
        }
      } catch {
        const local = await offlineSearchAutocomplete(q, shop?.businessTypeId, shop?.enabledModules || [], 12);
        if (!cancelled) setSuggestions(local);
      }
    }, 110);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, isOnline, shop?.businessTypeId]);

  const addItemToCart = (item) => {
    const unitPrice = Number(item.price ?? item.suggestedPrice ?? 0);
    const unitCost = Number(item.cost ?? item.suggestedCost ?? 0);
    updateCurrentBill((b) => {
      const idx = b.items.findIndex(
        (x) => (item.variantId && x.variantId === item.variantId) || (!item.variantId && x.name === item.name)
      );
      if (idx >= 0) {
        const nextItems = b.items.map((x, i) => (i === idx ? { ...x, qty: x.qty + 1 } : x));
        return { ...b, items: nextItems };
      }
      return {
        ...b,
        items: [
          ...b.items,
          {
            productId: item.productId || null,
            variantId: item.variantId || null,
            name: item.name,
            variantName: item.variantName || '',
            sku: item.sku || '',
            price: unitPrice,
            cost: unitCost,
            basis: Number(item.basis || 1),
            unit: item.unit || item.defaultUnit || 'pcs',
            qty: 1,
            isService: Boolean(item.isService || !item.variantId)
          }
        ]
      };
    });
    setSearchQuery('');
    setSuggestions([]);
  };

  const handleScanResolve = async (raw) => {
    const code = String(raw || '').trim();
    if (!code) return;
    // Rapid-frame debounce (prevents duplicate line increments on optical scanners)
    const now = Date.now();
    if (lastScanRef.current.code === code && now - lastScanRef.current.ts < 900) return;
    lastScanRef.current = { code, ts: now };

    try {
      let resolved = null;
      if (isOnline) {
        resolved = await apiFetch('/api/identifiers/resolve', { method: 'POST', body: { code } });
      } else {
        resolved = await offlineResolveScanCode(code, shop?.id);
        if (resolved?.error) throw new Error(resolved.error);
      }
      if (resolved?.isExpired) {
        notify(`Warning: ${resolved.name} batch is EXPIRED (${String(resolved.expiryDate).slice(0, 10)})!`, 'danger');
        return;
      }
      addItemToCart(resolved);
      notify(`Scanned: ${resolved.name} (${shop?.currency || 'PKR'} ${resolved.price})`, 'success');
      setScanCode('');
    } catch (err) {
      notify(err.message || 'Scan code not found', 'danger');
      setScanCode('');
    }
  };

  // Optional Webcam BarcodeDetector scanner (Chrome / Edge Windows)
  useEffect(() => {
    if (!cameraOpen) return;
    let stream = null;
    let raf = null;
    let stopped = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        if ('BarcodeDetector' in window) {
          const detector = new window.BarcodeDetector({ formats: ['qr_code', 'code_128', 'ean_13', 'upc_a'] });
          const tick = async () => {
            if (stopped || !videoRef.current) return;
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes.length > 0 && codes[0].rawValue) {
                await handleScanResolve(codes[0].rawValue);
              }
            } catch { /* ignore frame decode err */ }
            raf = setTimeout(tick, 400);
          };
          tick();
        } else {
          setCameraError('Browser BarcodeDetector unavailable; use USB/Bluetooth scanner or paste code above.');
        }
      } catch (e) {
        setCameraError(e.message || 'Camera permission denied');
      }
    })();
    return () => {
      stopped = true;
      if (raf) clearTimeout(raf);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [cameraOpen]);

  const subtotal = currentBill.items.reduce(
    (sum, it) => sum + Math.round((Number(it.price || 0) * Number(it.qty || 1)) / Math.max(1, Number(it.basis || 1))),
    0
  );
  const grandTotal = Math.max(0, subtotal - Number(currentBill.discount || 0));

  const completeCheckout = async () => {
    if (currentBill.items.length === 0) {
      notify('Add at least one item to bill', 'danger');
      return;
    }
    setSubmitting(true);
    const opId = `WEB-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const tenders = currentBill.tenderMethod === 'SPLIT'
      ? [
          ...(Number(currentBill.splitCash) > 0 ? [{ method: 'CASH', amount: Number(currentBill.splitCash) }] : []),
          ...(Number(currentBill.splitDigital) > 0 ? [{ method: 'EASYPAISA', amount: Number(currentBill.splitDigital) }] : [])
        ]
      : [{ method: currentBill.tenderMethod || 'CASH', amount: grandTotal }];

    const payload = {
      operationId: opId,
      items: currentBill.items,
      tenders,
      discount: Number(currentBill.discount || 0),
      customerId: currentBill.customerId || null,
      receiptNote: currentBill.note || null
    };

    try {
      if (isOnline) {
        const res = await apiFetch('/api/checkout', { method: 'POST', body: payload });
        setLastReceipt({
          id: res.sale?.id,
          total: grandTotal,
          items: currentBill.items,
          url: res.publicBillUrl,
          offline: false
        });
        notify(`Bill completed! ${shop?.currency || 'PKR'} ${grandTotal.toLocaleString()}`, 'success');
        await onReloadAll();
      } else {
        await enqueueOfflineOperation('SALE', '/api/checkout', 'POST', payload);
        setLastReceipt({
          id: opId,
          total: grandTotal,
          items: currentBill.items,
          offline: true
        });
        notify(`Saved Offline (${opId}). Will auto-sync on reconnect.`, 'success');
      }
      updateCurrentBill((b) => ({ ...b, items: [], discount: 0, note: '' }));
    } catch (e) {
      notify(e.message || 'Checkout failed', 'danger');
    } finally {
      setSubmitting(false);
    }
  };

  // Listen for F8/F9 shortcut events emitted by WebPosShell
  useEffect(() => {
    const onCompleteTrigger = () => completeCheckout();
    const onQtyDelta = (e) => {
      const delta = e.detail?.delta || 0;
      updateCurrentBill((b) => ({
        ...b,
        items: b.items
          .map((it, idx) => (idx === selectedCartIdx ? { ...it, qty: it.qty + delta } : it))
          .filter((it) => it.qty > 0)
      }));
    };
    window.addEventListener('dz:pos-complete', onCompleteTrigger);
    window.addEventListener('dz:pos-qty-delta', onQtyDelta);
    return () => {
      window.removeEventListener('dz:pos-complete', onCompleteTrigger);
      window.removeEventListener('dz:pos-qty-delta', onQtyDelta);
    };
  });

  const categories = ['ALL', ...new Set(products.map((p) => p.category || 'General').filter(Boolean))];
  const filteredProducts = products.filter(
    (p) => !p.archived && (categoryFilter === 'ALL' || (p.category || 'General') === categoryFilter)
  );

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '210px minmax(0, 1fr) 390px', gap: '12px', height: 'calc(100vh - 82px)' }}>
      {/* Left Pane: Categories & Active Business Modules */}
      <aside style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 12, overflowY: 'auto' }}>
        <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: theme.muted, marginBottom: 8 }}>Categories</div>
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategoryFilter(cat)}
            style={{
              width: '100%', textAlign: 'left', padding: '8px 10px', marginBottom: 4, borderRadius: 8, border: 'none', cursor: 'pointer',
              background: categoryFilter === cat ? theme.primary : 'transparent',
              color: categoryFilter === cat ? '#fff' : theme.text,
              fontWeight: categoryFilter === cat ? 700 : 500, fontSize: 13
            }}
          >
            {cat}
          </button>
        ))}

        <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: theme.muted, margin: '14px 0 6px' }}>Enabled Modules</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {(shop?.enabledModules || []).map((m) => (
            <span key={m} style={{ fontSize: 11, padding: '3px 7px', borderRadius: 99, background: theme.surfaceAlt, color: theme.text, fontWeight: 600 }}>{m}</span>
          ))}
        </div>
      </aside>

      {/* Center Pane: Scan Input + 2-Char Autocomplete + Quick Product Cards */}
      <main style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
        <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 12, display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8 }}>
          <form onSubmit={(e) => { e.preventDefault(); handleScanResolve(scanCode); }}>
            <input
              ref={scanInputRef}
              value={scanCode}
              onChange={(e) => setScanCode(e.target.value)}
              placeholder={strings.scanPlaceholder}
              style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: `2px solid ${theme.action}`, background: theme.bg, color: theme.text, fontSize: 14, boxSizing: 'border-box' }}
            />
          </form>

          <div style={{ position: 'relative' }}>
            <input
              ref={searchInputRef}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={strings.searchPlaceholder}
              style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, fontSize: 14, boxSizing: 'border-box' }}
            />
            {suggestions.length > 0 && (
              <div style={{ position: 'absolute', left: 0, right: 0, top: '105%', zIndex: 40, background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 10, boxShadow: '0 14px 28px rgba(0,0,0,0.2)', maxHeight: 320, overflowY: 'auto' }}>
                {suggestions.map((s, idx) => (
                  <button
                    key={`${s.globalSku || s.variantId}-${idx}`}
                    type="button"
                    onClick={() => addItemToCart(s)}
                    style={{ width: '100%', padding: '9px 12px', border: 'none', borderBottom: `1px solid ${theme.border}`, background: 'transparent', color: theme.text, textAlign: 'left', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{s.name} {s.variantName ? `• ${s.variantName}` : ''}</div>
                      <div style={{ fontSize: 11, color: theme.muted }}>
                        {s.source === 'MERCHANT' ? `In Stock: ${s.currentQty} ${s.defaultUnit}` : `Universal Template (${s.categoryName || 'Catalogue'})`}
                      </div>
                    </div>
                    <strong style={{ color: theme.success, fontSize: 13 }}>{shop?.currency || 'PKR'} {s.suggestedPrice}</strong>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => { setCameraError(''); setCameraOpen((v) => !v); }}
            style={{ padding: '0 14px', borderRadius: 8, border: 'none', background: cameraOpen ? theme.danger : theme.primary, color: '#fff', fontWeight: 700, cursor: 'pointer' }}
          >
            {cameraOpen ? 'Close Cam' : '📷 Camera Scan'}
          </button>
        </div>

        {cameraOpen && (
          <div style={{ background: '#000', borderRadius: 10, padding: 8, textAlign: 'center', color: '#fff' }}>
            <video ref={videoRef} style={{ maxHeight: 170, borderRadius: 8 }} muted playsInline />
            {cameraError && <div style={{ color: '#fca5a5', fontSize: 12, marginTop: 4 }}>{cameraError}</div>}
          </div>
        )}

        <div style={{ flex: 1, overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 10, alignContent: 'start' }}>
          {filteredProducts.map((p) => {
            const v = (p.variants || [])[0] || {};
            const qty = Number(v.quantity ?? 0);
            return (
              <div
                key={p.id}
                onClick={() => addItemToCart({
                  productId: p.id, variantId: v.id, name: p.name, variantName: v.name, sku: v.skuBarcode,
                  price: v.price || 0, cost: v.cost || 0, basis: v.basis || 1, unit: v.unit || 'pcs'
                })}
                style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 10, padding: 11, cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: 96 }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13, color: theme.text, marginBottom: 3 }}>{p.name}</div>
                  <div style={{ fontSize: 11, color: theme.muted }}>{p.brand || p.category || 'Item'} {v.name && v.name !== 'Standard' ? `• ${v.name}` : ''}</div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                  <span style={{ fontWeight: 800, color: theme.action, fontSize: 14 }}>{shop?.currency || 'PKR'} {v.price || 0}</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: qty <= (p.lowStockLimit || 5) ? theme.danger : theme.success }}>
                    Qty: {qty}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* Right Pane: Multi-Held Bills Cart & Atomic Checkout */}
      <aside style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div style={{ display: 'flex', gap: 4, overflowX: 'auto', paddingBottom: 8, borderBottom: `1px solid ${theme.border}` }}>
          {heldBills.map((b, idx) => (
            <button
              key={b.id}
              onClick={() => setActiveBillIndex(idx)}
              style={{
                padding: '5px 10px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap',
                background: idx === activeBillIndex ? theme.primary : theme.surfaceAlt,
                color: idx === activeBillIndex ? '#fff' : theme.text
              }}
            >
              {b.label} ({b.items.length})
            </button>
          ))}
          <button
            onClick={() => {
              const nextNum = heldBills.length + 1;
              setHeldBills((prev) => [...prev, { id: `BILL-${Date.now()}`, label: `Bill #${nextNum}`, items: [], discount: 0, tenderMethod: 'CASH', customerId: '', note: '' }]);
              setActiveBillIndex(heldBills.length);
            }}
            title="Hold & New Bill (F6)"
            style={{ padding: '5px 9px', borderRadius: 6, border: `1px dashed ${theme.action}`, background: 'transparent', color: theme.action, fontWeight: 700, cursor: 'pointer', fontSize: 12 }}
          >
            + Hold (F6)
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', margin: '8px 0' }}>
          {currentBill.items.length === 0 && (
            <div style={{ textAlign: 'center', color: theme.muted, padding: '40px 10px', fontSize: 13 }}>
              Scan a QR/barcode or click a product card to start billing.
            </div>
          )}
          {currentBill.items.map((it, idx) => (
            <div
              key={`${it.variantId || it.name}-${idx}`}
              onClick={() => setSelectedCartIdx(idx)}
              style={{
                padding: 8, marginBottom: 6, borderRadius: 8,
                background: idx === selectedCartIdx ? theme.surfaceAlt : 'transparent',
                border: `1px solid ${theme.border}`
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700 }}>
                <span>{it.name}</span>
                <span>{shop?.currency || 'PKR'} {(it.price * it.qty).toLocaleString()}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                <span style={{ fontSize: 11, color: theme.muted }}>{it.price} / {it.unit}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    onClick={() => updateCurrentBill((b) => ({ ...b, items: b.items.map((x, i) => (i === idx ? { ...x, qty: x.qty - 1 } : x)).filter((x) => x.qty > 0) }))}
                    style={{ width: 24, height: 24, borderRadius: 6, border: `1px solid ${theme.border}`, background: theme.surface, color: theme.text, cursor: 'pointer', fontWeight: 700 }}
                  >-</button>
                  <strong style={{ minWidth: 22, textAlign: 'center', fontSize: 13 }}>{it.qty}</strong>
                  <button
                    onClick={() => updateCurrentBill((b) => ({ ...b, items: b.items.map((x, i) => (i === idx ? { ...x, qty: x.qty + 1 } : x)) }))}
                    style={{ width: 24, height: 24, borderRadius: 6, border: `1px solid ${theme.border}`, background: theme.surface, color: theme.text, cursor: 'pointer', fontWeight: 700 }}
                  >+</button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div style={{ borderTop: `1px solid ${theme.border}`, paddingTop: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 8 }}>
            <select
              value={currentBill.tenderMethod}
              onChange={(e) => updateCurrentBill({ tenderMethod: e.target.value })}
              style={{ padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, fontSize: 13 }}
            >
              <option value="CASH">Cash</option>
              <option value="EASYPAISA">EasyPaisa</option>
              <option value="JAZZCASH">JazzCash</option>
              <option value="CARD">Card / Bank</option>
              <option value="UDHAAR">Udhaar (Credit)</option>
              <option value="SPLIT">Split Cash + Digital</option>
            </select>
            <input
              type="number"
              min="0"
              placeholder="Discount"
              value={currentBill.discount || ''}
              onChange={(e) => updateCurrentBill({ discount: Number(e.target.value || 0) })}
              style={{ padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, fontSize: 13 }}
            />
          </div>

          {currentBill.tenderMethod === 'UDHAAR' && (
            <select
              value={currentBill.customerId || ''}
              onChange={(e) => updateCurrentBill({ customerId: e.target.value })}
              style={{ width: '100%', padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, fontSize: 13, marginBottom: 8 }}
            >
              <option value="">-- Select Udhaar Customer --</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name} (Due: {c.balance})</option>)}
            </select>
          )}

          {currentBill.tenderMethod === 'SPLIT' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 8 }}>
              <input type="number" placeholder="Cash PKR" value={currentBill.splitCash || ''} onChange={(e) => updateCurrentBill({ splitCash: e.target.value })} style={{ padding: 7, borderRadius: 6, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
              <input type="number" placeholder="EasyPaisa/JazzCash" value={currentBill.splitDigital || ''} onChange={(e) => updateCurrentBill({ splitDigital: e.target.value })} style={{ padding: 7, borderRadius: 6, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 18, fontWeight: 900, marginBottom: 8 }}>
            <span>TOTAL</span>
            <span style={{ color: theme.success }}>{shop?.currency || 'PKR'} {grandTotal.toLocaleString()}</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 8 }}>
            <button
              type="button"
              onClick={() => updateCurrentBill((b) => ({ ...b, items: [], discount: 0 }))}
              style={{ padding: '11px', borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.surfaceAlt, color: theme.text, fontWeight: 700, cursor: 'pointer' }}
            >
              {strings.clearCart}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={completeCheckout}
              style={{ padding: '11px', borderRadius: 8, border: 'none', background: theme.success, color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}
            >
              {submitting ? 'Processing...' : strings.checkout}
            </button>
          </div>

          {lastReceipt && (
            <div style={{ marginTop: 8, padding: 8, borderRadius: 8, background: theme.surfaceAlt, fontSize: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Last Bill: {shop?.currency || 'PKR'} {lastReceipt.total} {lastReceipt.offline ? '(Offline Queued)' : ''}</span>
              {lastReceipt.url && <a href={lastReceipt.url} target="_blank" rel="noreferrer" style={{ color: theme.action, fontWeight: 700 }}>Open Receipt ↗</a>}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

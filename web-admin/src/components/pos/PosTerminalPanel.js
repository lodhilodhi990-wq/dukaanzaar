import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { searchSmartAutocomplete } from '../../lib/catalogueEngine';
import { printReceiptSmart, getAutoPrintEnabled } from '../../lib/usbPrinter';
import { shopSupportsWeightBilling } from '../../data/businessTaxonomy';
import ProductThumbnail from './ProductThumbnail';
import {
  offlineSearchAutocomplete,
  offlineResolveScanCode,
  enqueueOfflineOperation,
  getOfflineOutbox,
  flushOfflineOutbox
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
  const [searching, setSearching] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState('GRID'); // GRID | LIST
  const [selectedCartIdx, setSelectedCartIdx] = useState(0);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cashReceived, setCashReceived] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastReceipt, setLastReceipt] = useState(null);
  const [offlineCount, setOfflineCount] = useState(0);

  const refreshOfflineCount = async () => {
    try {
      const q = await getOfflineOutbox();
      setOfflineCount(q.length);
    } catch { /* ignore */ }
  };

  useEffect(() => {
    refreshOfflineCount();
  }, []);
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

  const allowWeightToggle = shopSupportsWeightBilling(shop);

  // Clean up any stale g/kg weight-mode items in held bills when shop does not use weight billing
  useEffect(() => {
    if (!shop?.businessTypeId || allowWeightToggle) return;
    const hasStaleWeightItem = heldBills.some((b) =>
      (b.items || []).some((it) => Number(it.basis || 1) === 1000 && !['g', 'gram', 'kg', 'ml', 'l'].includes(String(it.unit || '').toLowerCase()))
    );
    if (!hasStaleWeightItem) return;
    setHeldBills((prev) =>
      prev.map((b) => ({
        ...b,
        items: (b.items || []).map((it) =>
          Number(it.basis || 1) === 1000 && !['g', 'gram', 'kg', 'ml', 'l'].includes(String(it.unit || '').toLowerCase())
            ? { ...it, basis: 1, qty: 1 }
            : it
        )
      }))
    );
  }, [shop?.businessTypeId, allowWeightToggle, heldBills, setHeldBills]);

  const updateCurrentBill = (updater) => {
    setHeldBills((prev) =>
      prev.map((b, idx) => (idx === activeBillIndex ? (typeof updater === 'function' ? updater(b) : { ...b, ...updater }) : b))
    );
  };

  // Instant (<5ms) 2-character search (local inventory + scoped universal lookup, API fallback only when empty)
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    const localRes = searchSmartAutocomplete({
      query: q,
      tenantProducts: products || [],
      businessTypeId: shop?.businessTypeId,
      additionalBusinessTypeIds: Array.isArray(shop?.additionalBusinessTypeIds) ? shop.additionalBusinessTypeIds : [],
      enabledModules: shop?.enabledModules || [],
      limit: 12
    });
    const localSuggestions = localRes?.suggestions || [];
    if (localSuggestions.length > 0 || !isOnline) {
      setSuggestions(localSuggestions);
      setHighlightIdx(0);
      setSearching(false);
      return () => {
        cancelled = true;
      };
    }

    setSuggestions([]);
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch(`/api/catalogue/search?q=${encodeURIComponent(q)}&limit=12`);
        if (!cancelled) {
          setSuggestions(res.suggestions || []);
          setHighlightIdx(0);
        }
      } catch {
        const local = await offlineSearchAutocomplete(q, shop?.businessTypeId, shop?.enabledModules || [], 12);
        if (!cancelled) {
          setSuggestions(local);
          setHighlightIdx(0);
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, isOnline, shop?.businessTypeId, products, apiFetch]);

  const addItemToCart = (item) => {
    // Only shop products with a valid saved price can be billed directly; global unpriced templates prompt quick price/add
    if (item.source === 'GLOBAL_CATALOGUE' && (item.suggestedPrice === null || item.suggestedPrice === undefined)) {
      notify(`"${item.name}" is not in shop stock yet — open Add Product to set your selling price & stock.`, 'danger');
      return;
    }
    const unitPrice = Number(item.price ?? item.suggestedPrice ?? 0);
    const unitCost = Number(item.cost ?? item.suggestedCost ?? 0);
    updateCurrentBill((b) => {
      const idx = b.items.findIndex(
        (x) => (item.variantId && x.variantId === item.variantId) || (!item.variantId && x.name === item.name)
      );
      if (idx >= 0) {
        return { ...b, items: b.items.map((x, i) => (i === idx ? { ...x, qty: x.qty + 1 } : x)) };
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
        notify(`Warning: ${resolved.name} batch expired (${String(resolved.expiryDate).slice(0, 10)})!`, 'danger');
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
          setCameraError('Browser BarcodeDetector unavailable; use USB scanner or paste code.');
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
  const selectedCustomer = customers.find((c) => c.id === currentBill.customerId) || null;
  const afterDiscount = Math.max(0, subtotal - Number(currentBill.discount || 0));
  const loyaltyDiscount = currentBill.useLoyalty && selectedCustomer?.loyaltyPoints > 0
    ? Math.min(Number(selectedCustomer.loyaltyPoints || 0), afterDiscount)
    : 0;
  const taxableBase = Math.max(0, afterDiscount - loyaltyDiscount);
  const taxRate = Number(shop?.taxRatePercent || 0);
  const taxAmount = taxRate > 0 ? Math.round((taxableBase * taxRate) / 100) : 0;
  const grandTotal = taxableBase + taxAmount;
  const numericReceived = Number(cashReceived || 0);
  const changeDue = cashReceived !== '' && numericReceived >= grandTotal ? numericReceived - grandTotal : 0;

  const completeCheckout = async () => {
    if (submitting) return;
    if (currentBill.items.length === 0) {
      notify('Add at least one item to bill', 'danger');
      return;
    }

    const opId = `WEB-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const billItems = currentBill.items.map((it) => ({ ...it }));
    const billSubtotal = subtotal;
    const billDiscount = Number(currentBill.discount || 0);
    const billTax = taxAmount;
    const billTotal = grandTotal;
    const billLoyaltyDiscount = loyaltyDiscount;
    const paidAmount = currentBill.tenderMethod === 'CASH' && cashReceived !== '' ? numericReceived : billTotal;
    const changeReturned = Math.max(0, paidAmount - billTotal);
    const tenders = currentBill.tenderMethod === 'SPLIT'
      ? [
          ...(Number(currentBill.splitCash) > 0 ? [{ method: 'CASH', amount: Number(currentBill.splitCash) }] : []),
          ...(Number(currentBill.splitDigital) > 0 ? [{ method: 'EASYPAISA', amount: Number(currentBill.splitDigital) }] : [])
        ]
      : [{
          method: currentBill.tenderMethod || 'CASH',
          amount: billTotal,
          reference: currentBill.tenderMethod === 'CASH' ? `PAID:${paidAmount}|CHG:${changeReturned}` : null
        }];

    const payload = {
      operationId: opId,
      items: billItems,
      tenders,
      discount: billDiscount,
      redeemLoyaltyPoints: billLoyaltyDiscount,
      paidAmount,
      changeReturned,
      customerId: currentBill.customerId || null,
      receiptNote: currentBill.note || null
    };

    // Optimistic local receipt + instant cart clear (<10ms) so counter never freezes!
    const optimisticReceipt = {
      opId,
      id: `INV-${opId.slice(-5).toUpperCase()}`,
      subtotal: billSubtotal,
      discount: billDiscount,
      total: billTotal,
      paidAmount,
      changeReturned,
      taxAmount: billTax,
      taxLabel: shop?.taxLabel || 'GST',
      loyaltyRedeemed: billLoyaltyDiscount,
      loyaltyEarned: 0,
      shopPhone: shop?.whatsapp || '',
      shopAddress: shop?.city || '',
      items: billItems,
      url: null,
      offline: !isOnline,
      syncing: isOnline
    };

    setLastReceipt(optimisticReceipt);
    setCashReceived('');
    updateCurrentBill((b) => ({ ...b, items: [], discount: 0, useLoyalty: false, note: '' }));
    notify(
      isOnline
        ? `Bill completed! ${shop?.currency || 'PKR'} ${billTotal.toLocaleString()}`
        : `Saved Offline! ${shop?.currency || 'PKR'} ${billTotal.toLocaleString()} (Auto-sync on net)`,
      'success'
    );

    if (getAutoPrintEnabled()) {
      printReceiptSmart({
        shopName: shop?.name || 'DukaanZaar POS',
        shopPhone: shop?.whatsapp || '',
        shopAddress: shop?.city || '',
        currency: shop?.currency || 'PKR',
        receipt: optimisticReceipt
      }).catch(() => {});
    }

    // Background sync: never blocks next customer at the counter
    if (isOnline) {
      apiFetch('/api/checkout', { method: 'POST', body: payload })
        .then((res) => {
          setLastReceipt((prev) =>
            prev?.opId === opId
              ? {
                  ...prev,
                  id: res.serialNumber ? `INV-${res.serialNumber}` : prev.id,
                  taxAmount: res.taxAmount ?? billTax,
                  taxLabel: res.taxLabel || shop?.taxLabel || 'GST',
                  loyaltyRedeemed: res.loyaltyRedeemed ?? billLoyaltyDiscount,
                  loyaltyEarned: res.loyaltyEarned ?? 0,
                  url: res.publicBillUrl || null,
                  syncing: false,
                  offline: false
                }
              : prev
          );
          Promise.resolve(onReloadAll()).catch(() => {});
        })
        .catch(async (err) => {
          // If network drops or server is temporarily unreachable, save safely to offline queue
          const isBusinessReject = /insufficient stock|expired|blocked|less than total/i.test(String(err?.message || ''));
          if (isBusinessReject) {
            notify(err.message || 'Bill sync warning', 'danger');
            return;
          }
          await enqueueOfflineOperation('SALE', '/api/checkout', 'POST', payload);
          await refreshOfflineCount();
          setLastReceipt((prev) => (prev?.opId === opId ? { ...prev, syncing: false, offline: true } : prev));
        });
    } else {
      await enqueueOfflineOperation('SALE', '/api/checkout', 'POST', payload);
      await refreshOfflineCount();
    }
  };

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

  // Dynamic categories purely from actual shop inventory (no empty permanent side panel!)
  const dynamicCategories = ['ALL', ...new Set(products.filter((p) => !p.archived).map((p) => p.category).filter(Boolean))];
  const visibleProducts = products.filter((p) => {
    if (p.archived) return false;
    if (categoryFilter !== 'ALL' && (p.category || 'Uncategorized') !== categoryFilter) return false;
    if (searchQuery.trim().length >= 2) {
      const qL = searchQuery.toLowerCase();
      const hit = `${p.name} ${p.brand || ''} ${p.model || ''} ${p.variants?.[0]?.skuBarcode || ''}`.toLowerCase();
      return hit.includes(qL);
    }
    return true;
  });

  const handleSearchKeyDown = (e) => {
    if (suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(suggestions.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && suggestions[highlightIdx]) {
      e.preventDefault();
      addItemToCart(suggestions[highlightIdx]);
    } else if (e.key === 'Escape') {
      setSuggestions([]);
    }
  };

  return (
    <div className="dz-pos-workspace">
      {/* Region B: Flexible Product Workspace */}
      <div className="dz-product-workspace">
        {/* Responsive Search & Scanner Toolbar */}
        <div className="dz-pos-toolbar" style={{ background: theme.surface, border: `1px solid ${theme.border}` }}>
          <form className="dz-scan-box" onSubmit={(e) => { e.preventDefault(); handleScanResolve(scanCode); }}>
            <input
              ref={scanInputRef}
              value={scanCode}
              onChange={(e) => setScanCode(e.target.value)}
              placeholder={strings.scanPlaceholder}
              aria-label="Scan barcode or QR"
              style={{ width: '100%', padding: '9px 11px', borderRadius: 8, border: `2px solid ${theme.action}`, background: theme.bg, color: theme.text, fontSize: 13 }}
            />
          </form>

          <div className="dz-search-box">
            <input
              ref={searchInputRef}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={strings.searchPlaceholder}
              aria-label="Search shop inventory"
              style={{ width: '100%', padding: '9px 11px', borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, fontSize: 13 }}
            />
            {searchQuery.trim().length >= 2 && (searching || suggestions.length > 0) && (
              <div style={{ position: 'absolute', left: 0, right: 0, top: '106%', zIndex: 40, background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 10, boxShadow: '0 14px 28px rgba(0,0,0,0.22)', maxHeight: 280, overflowY: 'auto' }}>
                {searching && suggestions.length === 0 && (
                  <div style={{ padding: 10, fontSize: 12, color: theme.muted }}>Searching inventory...</div>
                )}
                {suggestions.map((s, idx) => (
                  <button
                    key={`${s.globalSku || s.variantId}-${idx}`}
                    type="button"
                    onClick={() => addItemToCart(s)}
                    style={{
                      width: '100%', padding: '9px 12px', border: 'none', borderBottom: `1px solid ${theme.border}`,
                      background: idx === highlightIdx ? theme.surfaceAlt : 'transparent',
                      color: theme.text, textAlign: 'left', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{s.name} {s.variantName ? `• ${s.variantName}` : ''}</div>
                      <div style={{ fontSize: 11, color: theme.muted }}>
                        {s.source === 'MERCHANT' ? `In Stock: ${s.currentQty} ${s.defaultUnit}` : 'Universal Template (Add via Add Product)'}
                      </div>
                    </div>
                    <strong style={{ color: s.source === 'MERCHANT' ? theme.success : theme.muted, fontSize: 12, flexShrink: 0 }}>
                      {s.source === 'MERCHANT' ? `${shop?.currency || 'PKR'} ${s.suggestedPrice}` : 'Set Price'}
                    </strong>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="dz-toolbar-actions">
            <button
              type="button"
              data-testid="camera-scan-btn"
              onClick={() => { setCameraError(''); setCameraOpen((v) => !v); }}
              title="Open Camera Scanner"
              style={{ padding: '9px 12px', borderRadius: 8, border: 'none', background: cameraOpen ? theme.danger : theme.primary, color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: 13, whiteSpace: 'nowrap' }}
            >
              {cameraOpen ? 'Close Cam' : '📷 Scan'}
            </button>
            <Link
              href="/pos/ai"
              title="AI Entry Assistant"
              style={{ padding: '9px 11px', borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.surfaceAlt, color: theme.text, fontWeight: 700, textDecoration: 'none', fontSize: 13, whiteSpace: 'nowrap' }}
            >
              🤖 AI
            </Link>
            <button
              type="button"
              onClick={() => setViewMode((v) => (v === 'GRID' ? 'LIST' : 'GRID'))}
              title="Toggle Grid / List View"
              style={{ padding: '9px 10px', borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, cursor: 'pointer', fontSize: 13 }}
            >
              {viewMode === 'GRID' ? '☰' : '⊞'}
            </button>
          </div>
        </div>

        {cameraOpen && (
          <div style={{ background: '#000', borderRadius: 10, padding: 8, textAlign: 'center', color: '#fff' }}>
            <video ref={videoRef} style={{ maxHeight: 165, borderRadius: 8 }} muted playsInline />
            {cameraError && <div style={{ color: '#fca5a5', fontSize: 12, marginTop: 4 }}>{cameraError}</div>}
          </div>
        )}

        {/* Horizontal Category Chips + Enabled Modules Strip */}
        <div className="dz-category-strip" style={{ background: theme.surface, border: `1px solid ${theme.border}` }}>
          <span style={{ fontSize: 11, fontWeight: 800, color: theme.muted, textTransform: 'uppercase', marginRight: 4 }}>Categories:</span>
          {dynamicCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              style={{
                padding: '5px 11px', borderRadius: 99, border: `1px solid ${categoryFilter === cat ? theme.primary : theme.border}`,
                background: categoryFilter === cat ? theme.primary : theme.bg,
                color: categoryFilter === cat ? '#fff' : theme.text,
                fontWeight: categoryFilter === cat ? 700 : 500, fontSize: 12, cursor: 'pointer'
              }}
            >
              {cat === 'ALL' ? `All (${products.filter((p) => !p.archived).length})` : cat}
            </button>
          ))}
          {(shop?.enabledModules || []).length > 0 && (
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {(shop.enabledModules || []).map((m) => (
                <span key={m} style={{ fontSize: 11, padding: '3px 8px', borderRadius: 99, background: theme.surfaceAlt, color: theme.text, fontWeight: 700 }}>{m}</span>
              ))}
            </div>
          )}
        </div>

        {/* Product Grid / List or Helpful Empty State */}
        {visibleProducts.length === 0 ? (
          <div style={{ background: theme.surface, border: `1px dashed ${theme.border}`, borderRadius: 12, padding: '44px 20px', textAlign: 'center' }}>
            <div style={{ fontSize: 28, marginBottom: 8 }}>📦</div>
            <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 6 }}>No products available. Add your first product.</div>
            <p style={{ fontSize: 13, color: theme.muted, marginBottom: 16 }}>
              Use smart 2-character search, QR/Barcode generation, or CSV bulk import to populate your store.
            </p>
            <Link
              href="/pos/products/new"
              style={{ display: 'inline-block', padding: '10px 18px', borderRadius: 8, background: theme.primary, color: '#fff', fontWeight: 700, textDecoration: 'none', fontSize: 13 }}
            >
              ➕ Add First Product
            </Link>
          </div>
        ) : (
          <div className={viewMode === 'GRID' ? 'dz-product-grid' : 'dz-product-list'}>
            {visibleProducts.map((p) => {
              const v = (p.variants || [])[0] || {};
              const qty = Number(v.quantity ?? 0);
              const isLow = qty <= (p.lowStockLimit || 5);
              return (
                <div
                  key={p.id}
                  onClick={() => addItemToCart({
                    productId: p.id, variantId: v.id, name: p.name, variantName: v.name, sku: v.skuBarcode,
                    price: v.price || 0, cost: v.cost || 0, basis: v.basis || 1, unit: v.unit || 'pcs'
                  })}
                  style={{
                    background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 10, padding: 10, cursor: 'pointer',
                    display: 'flex', flexDirection: viewMode === 'GRID' ? 'column' : 'row',
                    justifyContent: 'space-between', alignItems: viewMode === 'GRID' ? 'stretch' : 'center', gap: 8
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                    <ProductThumbnail product={p} apiFetch={apiFetch} theme={theme} size={viewMode === 'GRID' ? 48 : 40} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 13, color: theme.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</div>
                      <div style={{ fontSize: 11, color: theme.muted }}>
                        {p.brand || p.category || 'Item'} {v.name && v.name !== 'Standard' ? `• ${v.name}` : ''}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontWeight: 800, color: theme.action, fontSize: 14 }}>
                      {shop?.currency || 'PKR'} {v.price || 0}{Number(v.basis) === 1000 ? '/kg' : ''}
                    </span>
                    <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 6px', borderRadius: 99, background: isLow ? '#FEE2E2' : '#DCFCE7', color: isLow ? '#991B1B' : '#166534' }}>
                      Qty: {qty}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Region C: Checkout Panel (~30-35% width on desktop, full width below on narrow viewports) */}
      <aside className="dz-checkout-panel" style={{ background: theme.surface, border: `1px solid ${theme.border}` }}>
        <div style={{ display: 'flex', gap: 4, overflowX: 'auto', paddingBottom: 6, borderBottom: `1px solid ${theme.border}` }}>
          {heldBills.map((b, idx) => (
            <button
              key={b.id}
              type="button"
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
            type="button"
            onClick={() => {
              const nextNum = heldBills.length + 1;
              setHeldBills((prev) => [...prev, { id: `BILL-${Date.now()}`, label: `Bill #${nextNum}`, items: [], discount: 0, tenderMethod: 'CASH', customerId: '', note: '' }]);
              setActiveBillIndex(heldBills.length);
            }}
            style={{ padding: '5px 9px', borderRadius: 6, border: `1px dashed ${theme.action}`, background: 'transparent', color: theme.action, fontWeight: 700, cursor: 'pointer', fontSize: 12, whiteSpace: 'nowrap' }}
          >
            + Hold (F6)
          </button>
        </div>

        <div className="dz-cart-scroll">
          {currentBill.items.length === 0 ? (
            <div style={{ textAlign: 'center', color: theme.muted, padding: '28px 10px', fontSize: 13 }}>
              Cart is empty. Scan QR/barcode or click a product card to bill.
            </div>
          ) : currentBill.items.map((it, idx) => {
            const lineBasis = Math.max(1, Number(it.basis || 1));
            const lineTotal = Math.round((Number(it.price || 0) * Number(it.qty || 0)) / lineBasis);
            const isWeightUnit = ['g', 'gram', 'kg', 'ml', 'l'].includes(String(it.unit || '').toLowerCase());
            const isWeight = allowWeightToggle && (lineBasis === 1000 || isWeightUnit);
            return (
              <div
                key={`${it.variantId || it.name}-${idx}`}
                onClick={() => setSelectedCartIdx(idx)}
                style={{
                  padding: 8, marginBottom: 6, borderRadius: 8,
                  background: idx === selectedCartIdx ? theme.surfaceAlt : 'transparent',
                  border: `1px solid ${theme.border}`
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, gap: 6 }}>
                  <span>{it.name} {lineBasis === 1000 ? `(${it.qty >= 1000 ? `${(it.qty / 1000).toFixed(2).replace(/\.00$/, '')}kg` : `${it.qty}g`})` : ''}</span>
                  <span>{shop?.currency || 'PKR'} {lineTotal.toLocaleString()}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, gap: 6, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ fontSize: 11, color: theme.muted }}>{it.price} / {lineBasis === 1000 ? 'kg' : it.unit}</span>
                    {(allowWeightToggle || isWeight) && (
                      <button
                        type="button"
                        title="Toggle per-KG / gram weight billing"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateCurrentBill((b) => ({
                            ...b,
                            items: b.items.map((x, i) => {
                              if (i !== idx) return x;
                              const nextBasis = Number(x.basis || 1) === 1000 ? 1 : 1000;
                              return { ...x, basis: nextBasis, qty: nextBasis === 1000 ? 250 : 1 };
                            })
                          }));
                        }}
                        style={{ fontSize: 10, padding: '2px 5px', borderRadius: 5, border: `1px solid ${theme.border}`, background: lineBasis === 1000 ? theme.primary : theme.bg, color: lineBasis === 1000 ? '#fff' : theme.muted, cursor: 'pointer', fontWeight: 700 }}
                      >
                        {lineBasis === 1000 ? '⚖️ g/kg ON' : '⚖️ g/kg'}
                      </button>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <button type="button" onClick={() => updateCurrentBill((b) => ({ ...b, items: b.items.map((x, i) => (i === idx ? { ...x, qty: Math.max(0, Number(x.qty || 0) - (lineBasis === 1000 ? 50 : 1)) } : x)).filter((x) => Number(x.qty) > 0) }))} style={{ width: 24, height: 24, borderRadius: 6, border: `1px solid ${theme.border}`, background: theme.surface, color: theme.text, cursor: 'pointer', fontWeight: 700 }}>-</button>
                    <input
                      type="number"
                      min="1"
                      placeholder={lineBasis === 1000 ? 'grams' : 'qty'}
                      value={it.qty}
                      onFocus={(e) => e.target.select()}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const val = raw === '' ? '' : Math.max(0, Number(raw));
                        updateCurrentBill((b) => ({ ...b, items: b.items.map((x, i) => (i === idx ? { ...x, qty: val } : x)) }));
                      }}
                      onBlur={() => {
                        if (it.qty === '' || Number(it.qty) <= 0) {
                          updateCurrentBill((b) => ({ ...b, items: b.items.map((x, i) => (i === idx ? { ...x, qty: 1 } : x)) }));
                        }
                      }}
                      aria-label={lineBasis === 1000 ? 'Weight in grams' : 'Quantity'}
                      style={{ width: lineBasis === 1000 ? 58 : 42, textAlign: 'center', fontSize: 12, fontWeight: 700, padding: '3px 4px', borderRadius: 5, border: `1px solid ${theme.action}`, background: theme.bg, color: theme.text }}
                    />
                    {lineBasis === 1000 && <span style={{ fontSize: 11, fontWeight: 700, color: theme.muted }}>g</span>}
                    <button type="button" onClick={() => updateCurrentBill((b) => ({ ...b, items: b.items.map((x, i) => (i === idx ? { ...x, qty: Number(x.qty || 0) + (lineBasis === 1000 ? 50 : 1) } : x)) }))} style={{ width: 24, height: 24, borderRadius: 6, border: `1px solid ${theme.border}`, background: theme.surface, color: theme.text, cursor: 'pointer', fontWeight: 700 }}>+</button>
                    <button type="button" onClick={() => updateCurrentBill((b) => ({ ...b, items: b.items.filter((_, i) => i !== idx) }))} title="Remove" style={{ width: 24, height: 24, borderRadius: 6, border: 'none', background: theme.danger, color: '#fff', cursor: 'pointer', fontWeight: 700 }}>×</button>
                  </div>
                </div>
                {(isWeight || lineBasis === 1000) && (
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 5 }}>
                    {[
                      { label: '20g', g: 20 },
                      { label: '50g', g: 50 },
                      { label: '100g', g: 100 },
                      { label: '250g', g: 250 },
                      { label: '500g', g: 500 },
                      { label: '1kg', g: 1000 },
                      { label: '2kg', g: 2000 }
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateCurrentBill((b) => ({
                            ...b,
                            items: b.items.map((x, i) => (i === idx ? { ...x, basis: 1000, qty: preset.g } : x))
                          }));
                        }}
                        style={{
                          fontSize: 10, padding: '2px 6px', borderRadius: 5,
                          border: `1px solid ${theme.border}`,
                          background: lineBasis === 1000 && Number(it.qty) === preset.g ? theme.action : theme.bg,
                          color: lineBasis === 1000 && Number(it.qty) === preset.g ? '#fff' : theme.text,
                          cursor: 'pointer', fontWeight: 700
                        }}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div style={{ borderTop: `1px solid ${theme.border}`, paddingTop: 8 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 6 }}>
            <select
              value={currentBill.tenderMethod}
              onChange={(e) => updateCurrentBill({ tenderMethod: e.target.value })}
              style={{ padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, fontSize: 12, width: '100%' }}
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
              placeholder="Discount (PKR)"
              value={currentBill.discount || ''}
              onChange={(e) => updateCurrentBill({ discount: Number(e.target.value || 0) })}
              style={{ padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, fontSize: 12, width: '100%' }}
            />
          </div>

          {currentBill.tenderMethod === 'CASH' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 6, fontSize: 12 }}>
              <input
                type="number"
                min="0"
                placeholder="Received (PKR)"
                value={cashReceived}
                onChange={(e) => setCashReceived(e.target.value)}
                style={{ padding: 7, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, width: '100%' }}
              />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 8px', borderRadius: 8, background: theme.bg, border: `1px solid ${theme.border}` }}>
                <span style={{ color: theme.muted }}>Change:</span>
                <strong>{changeDue.toLocaleString()}</strong>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: 6, marginBottom: 6, alignItems: 'center' }}>
            <select
              value={currentBill.customerId || ''}
              onChange={(e) => updateCurrentBill({ customerId: e.target.value, useLoyalty: false })}
              style={{ flex: 1, padding: 7, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, fontSize: 12 }}
            >
              <option value="">Walk-in Customer (Optional)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}{c.balance > 0 ? ` (Due: ${c.balance})` : ''}{c.loyaltyPoints > 0 ? ` (${c.loyaltyPoints} pts)` : ''}
                </option>
              ))}
            </select>
            {selectedCustomer?.loyaltyPoints > 0 && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                <input
                  type="checkbox"
                  checked={Boolean(currentBill.useLoyalty)}
                  onChange={(e) => updateCurrentBill({ useLoyalty: e.target.checked })}
                />
                Redeem {selectedCustomer.loyaltyPoints} pts
              </label>
            )}
          </div>

          {currentBill.tenderMethod === 'SPLIT' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 6 }}>
              <input type="number" placeholder="Cash PKR" value={currentBill.splitCash || ''} onChange={(e) => updateCurrentBill({ splitCash: e.target.value })} style={{ padding: 7, borderRadius: 6, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, width: '100%' }} />
              <input type="number" placeholder="EasyPaisa/JazzCash" value={currentBill.splitDigital || ''} onChange={(e) => updateCurrentBill({ splitDigital: e.target.value })} style={{ padding: 7, borderRadius: 6, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, width: '100%' }} />
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: theme.muted, marginBottom: 2 }}>
            <span>Subtotal</span><span>{shop?.currency || 'PKR'} {subtotal.toLocaleString()}</span>
          </div>
          {loyaltyDiscount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: theme.action, marginBottom: 2 }}>
              <span>Loyalty Redeemed</span><span>-{shop?.currency || 'PKR'} {loyaltyDiscount.toLocaleString()}</span>
            </div>
          )}
          {taxAmount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: theme.muted, marginBottom: 2 }}>
              <span>{shop?.taxLabel || 'GST'} ({taxRate}%)</span><span>{shop?.currency || 'PKR'} {taxAmount.toLocaleString()}</span>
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
              style={{ padding: '10px', borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.surfaceAlt, color: theme.text, fontWeight: 700, cursor: 'pointer', fontSize: 13 }}
            >
              {strings.clearCart}
            </button>
            <button
              type="button"
              data-testid="complete-bill-btn"
              disabled={submitting}
              onClick={completeCheckout}
              style={{ padding: '10px', borderRadius: 8, border: 'none', background: theme.success, color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}
            >
              {submitting ? 'Processing...' : strings.checkout}
            </button>
          </div>

          {offlineCount > 0 && (
            <div style={{ marginTop: 8, padding: 8, borderRadius: 8, background: 'rgba(245, 158, 11, 0.14)', border: '1px solid #f59e0b', fontSize: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>⏳ {offlineCount} offline bill(s) waiting to sync</span>
              <button
                type="button"
                onClick={async () => {
                  const res = await flushOfflineOutbox(apiFetch);
                  await refreshOfflineCount();
                  notify(`Synced ${res.synced} offline bill(s)!`, res.synced > 0 ? 'success' : 'info');
                  if (res.synced > 0) await onReloadAll();
                }}
                style={{ padding: '4px 8px', borderRadius: 6, border: 'none', background: '#f59e0b', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: 11 }}
              >
                Sync Now
              </button>
            </div>
          )}
          {lastReceipt && (
            <div style={{ marginTop: 8, padding: 8, borderRadius: 8, background: theme.surfaceAlt, fontSize: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span>Last Bill: {shop?.currency || 'PKR'} {lastReceipt.total} {lastReceipt.offline ? '(Offline Queued)' : ''}</span>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await printReceiptSmart({
                        shopName: shop?.name || 'DukaanZaar POS',
                        shopPhone: shop?.whatsapp || '',
                        shopAddress: shop?.city || '',
                        currency: shop?.currency || 'PKR',
                        receipt: lastReceipt
                      });
                      notify(`Printed via ${res.mode === 'BROWSER_PRINT' ? 'USB/Browser Thermal Print' : res.mode}`, 'success');
                    } catch (err) {
                      notify(err.message || 'Print failed', 'danger');
                    }
                  }}
                  style={{ padding: '4px 8px', borderRadius: 6, border: `1px solid ${theme.border}`, background: theme.surface, color: theme.text, fontWeight: 700, cursor: 'pointer', fontSize: 11 }}
                >
                  🖨️ Print USB
                </button>
                {lastReceipt.url && <a href={lastReceipt.url} target="_blank" rel="noreferrer" style={{ color: theme.action, fontWeight: 700 }}>Open Receipt ↗</a>}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

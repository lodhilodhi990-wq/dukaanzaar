import { useState, useEffect } from 'react';
import { getBusinessTypeById } from '../../data/businessTaxonomy';
import { offlineSearchAutocomplete } from '../../lib/offline/posIndexedDb';

export default function InventoryLabelsPanel({
  activeTab, // 'inventory' | 'add_product' | 'labels'
  theme,
  shop,
  products,
  apiFetch,
  onReloadAll,
  isOnline,
  notify
}) {
  // Smart Add Product state
  const [acQuery, setAcQuery] = useState('');
  const [acHits, setAcHits] = useState([]);
  const [form, setForm] = useState({
    name: '', brand: '', model: '', variantName: 'Standard', category: '',
    price: '', cost: '', quantity: '10', unit: 'pcs', skuBarcode: '',
    warrantyMonths: '', batchNumber: '', expiryDate: ''
  });
  const [duplicateAlert, setDuplicateAlert] = useState(null);
  const [createdQrPreview, setCreatedQrPreview] = useState(null);

  // Inventory & Bulk CSV Import state
  const [filterText, setFilterText] = useState('');
  const [csvText, setCsvText] = useState('name,brand,variant,price,cost,qty,unit\nTapal Danedar Tea,Tapal,190g Soft Pack,420,350,24,pack');
  const [bulkPreview, setBulkPreview] = useState(null);

  // Label Studio state
  const [labelCart, setLabelCart] = useState([]); // [{ productId, variantId, name, sku, price, copies }]
  const [labelFormat, setLabelFormat] = useState('THERMAL_50x30');
  const [labelLayout, setLabelLayout] = useState('FULL_LABEL');
  const [labelResult, setLabelResult] = useState(null);
  const [printJobs, setPrintJobs] = useState([]);

  const activeBt = getBusinessTypeById(shop?.businessTypeId);
  const activeModules = shop?.enabledModules || activeBt?.enabledModules || [];

  useEffect(() => {
    if (activeTab === 'labels' && isOnline) {
      apiFetch('/api/labels/generate').then((r) => setPrintJobs(r.jobs || [])).catch(() => {});
    }
  }, [activeTab, isOnline]);

  useEffect(() => {
    if (acQuery.trim().length < 2) {
      setAcHits([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        if (isOnline) {
          const r = await apiFetch(`/api/catalogue/search?q=${encodeURIComponent(acQuery.trim())}&limit=10`);
          setAcHits(r.suggestions || []);
        } else {
          setAcHits(await offlineSearchAutocomplete(acQuery.trim(), shop?.businessTypeId, activeModules, 10));
        }
      } catch { /* ignore */ }
    }, 120);
    return () => clearTimeout(timer);
  }, [acQuery, isOnline, shop?.businessTypeId]);

  const applySuggestion = (s) => {
    setForm((f) => ({
      ...f,
      name: s.name || f.name,
      brand: s.brand || '',
      model: s.model || '',
      variantName: s.variantName || 'Standard',
      category: s.categoryName || s.categoryCode || f.category,
      price: String(s.suggestedPrice || ''),
      cost: String(s.suggestedCost || ''),
      unit: s.defaultUnit || 'pcs',
      skuBarcode: s.sku || ''
    }));
    setAcHits([]);
    setAcQuery('');
  };

  const submitNewProduct = async (actionOnDuplicate = null) => {
    try {
      const resp = await apiFetch('/api/products', {
        method: 'POST',
        body: { ...form, businessTypeId: shop?.businessTypeId, actionOnDuplicate }
      });
      setDuplicateAlert(null);
      notify(resp.restocked ? 'Existing product restocked (permanent QR preserved)!' : 'Product created with unique SKU & permanent QR!', 'success');
      const vId = resp.product?.variants?.[0]?.id || resp.variant?.id;
      if (vId) {
        const gen = await apiFetch('/api/identifiers/generate', { method: 'POST', body: { variantId: vId } });
        setCreatedQrPreview(gen);
      }
      await onReloadAll();
    } catch (err) {
      if (err.payload?.duplicateDetected) {
        setDuplicateAlert(err.payload);
      } else {
        notify(err.message || 'Save failed', 'danger');
      }
    }
  };

  if (activeTab === 'add_product') {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 16 }}>
        <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 18 }}>
          <h2 style={{ marginTop: 0 }}>Smart Product Entry & 2-Char Autocomplete</h2>
          <p style={{ fontSize: 13, color: theme.muted }}>
            Active Business: <strong>{activeBt?.name || 'Universal Store'}</strong> • Modules: {(activeModules || []).join(', ') || 'Default'}
          </p>

          <div style={{ position: 'relative', marginBottom: 14 }}>
            <input
              value={acQuery}
              onChange={(e) => setAcQuery(e.target.value)}
              placeholder="Type 2+ chars (e.g. 'pa', 'tap', 'sam', 'cd') to auto-fill from Universal Catalogue..."
              style={{ width: '100%', padding: 11, borderRadius: 8, border: `2px solid ${theme.action}`, background: theme.bg, color: theme.text, boxSizing: 'border-box' }}
            />
            {acHits.length > 0 && (
              <div style={{ position: 'absolute', left: 0, right: 0, top: '104%', zIndex: 30, background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 10, maxHeight: 280, overflowY: 'auto', boxShadow: '0 12px 24px rgba(0,0,0,0.2)' }}>
                {acHits.map((s, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => applySuggestion(s)}
                    style={{ width: '100%', padding: '9px 12px', border: 'none', borderBottom: `1px solid ${theme.border}`, background: 'transparent', color: theme.text, textAlign: 'left', cursor: 'pointer', display: 'flex', justifyContent: 'space-between' }}
                  >
                    <span><strong>{s.name}</strong> {s.variantName ? `(${s.variantName})` : ''} • <em>{s.source === 'MERCHANT' ? 'Already in Shop' : 'Universal Template'}</em></span>
                    <strong>PKR {s.suggestedPrice}</strong>
                  </button>
                ))}
              </div>
            )}
          </div>

          {duplicateAlert && (
            <div style={{ padding: 12, borderRadius: 10, background: '#FEF2F2', border: '1px solid #DC2626', color: '#991B1B', marginBottom: 14 }}>
              <strong>Duplicate Detected:</strong> {duplicateAlert.candidates?.[0]?.name} (Current Stock: {duplicateAlert.candidates?.[0]?.qty})
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button type="button" onClick={() => submitNewProduct('RESTOCK')} style={{ padding: '7px 12px', borderRadius: 6, border: 'none', background: '#16A34A', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Restock Existing (Keep QR)</button>
                <button type="button" onClick={() => submitNewProduct('ADD_VARIANT')} style={{ padding: '7px 12px', borderRadius: 6, border: 'none', background: '#2563EB', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Add as Variant</button>
                <button type="button" onClick={() => submitNewProduct('FORCE_CREATE')} style={{ padding: '7px 12px', borderRadius: 6, border: '1px solid #991B1B', background: '#fff', color: '#991B1B', fontWeight: 700, cursor: 'pointer' }}>Create New Anyway</button>
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <input placeholder="Product Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
            <input placeholder="Brand" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
            <input placeholder="Model / Formulation" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
            <input placeholder="Variant (Size / Strength / Color)" value={form.variantName} onChange={(e) => setForm({ ...form, variantName: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
            <input type="number" placeholder="Selling Price (PKR) *" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
            <input type="number" placeholder="Purchase Cost (PKR)" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
            <input type="number" placeholder="Opening Stock Qty" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
            <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }}>
              {['pcs', 'pack', 'kg', 'g', 'ltr', 'strip', 'box', 'carton', 'pair', 'suit', 'ft', 'mtr', 'service'].map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
            <input placeholder="Barcode / Leave Blank for Auto SKU" value={form.skuBarcode} onChange={(e) => setForm({ ...form, skuBarcode: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
            <input placeholder="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
            {activeModules.includes('PHARMACY') && (
              <>
                <input placeholder="Batch Number" value={form.batchNumber} onChange={(e) => setForm({ ...form, batchNumber: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
                <input type="date" placeholder="Expiry Date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
              </>
            )}
            {activeModules.includes('TECHNOLOGY') && (
              <input type="number" placeholder="Warranty (Months)" value={form.warrantyMonths} onChange={(e) => setForm({ ...form, warrantyMonths: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
            )}
          </div>

          <button type="button" onClick={() => submitNewProduct(null)} style={{ marginTop: 14, width: '100%', padding: 12, borderRadius: 8, border: 'none', background: theme.success, color: '#fff', fontWeight: 800, cursor: 'pointer', fontSize: 15 }}>
            Save Product & Generate Permanent QR / Barcode
          </button>
        </div>

        <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 18 }}>
          <h3 style={{ marginTop: 0 }}>Live QR & Code 128 Preview</h3>
          {!createdQrPreview ? (
            <p style={{ color: theme.muted, fontSize: 13 }}>Save any product on the left to generate its permanent scannable ISO-18004 QR code & Code 128 barcode.</p>
          ) : (
            <div style={{ textAlign: 'center', background: '#fff', color: '#000', padding: 16, borderRadius: 10, border: '1px solid #cbd5e1' }}>
              <div style={{ fontWeight: 800 }}>{createdQrPreview.productName}</div>
              <div style={{ fontSize: 16, fontWeight: 900, margin: '4px 0' }}>PKR {createdQrPreview.price}</div>
              <div dangerouslySetInnerHTML={{ __html: createdQrPreview.qrSvg }} />
              <div style={{ marginTop: 6 }} dangerouslySetInnerHTML={{ __html: createdQrPreview.barcodeSvg }} />
              <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#475569', marginTop: 6 }}>{createdQrPreview.qrPayload}</div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeTab === 'labels') {
    const generateAndPreview = async () => {
      try {
        const res = await apiFetch('/api/labels/generate', {
          method: 'POST',
          body: { items: labelCart.map((l) => ({ variantId: l.variantId, copies: l.copies })), format: labelFormat, layout: labelLayout }
        });
        setLabelResult(res);
        notify(`Generated ${res.totalLabels} printable stickers!`, 'success');
        const h = await apiFetch('/api/labels/generate');
        setPrintJobs(h.jobs || []);
      } catch (e) {
        notify(e.message || 'Label error', 'danger');
      }
    };

    const openPrintDialog = () => {
      if (!labelResult?.printableHtml) return;
      const win = window.open('', '_blank', 'width=840,height=640');
      if (win) {
        win.document.write(labelResult.printableHtml);
        win.document.close();
        setTimeout(() => win.print(), 250);
      }
    };

    return (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: 16 }}>
        <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 16 }}>
          <h2 style={{ marginTop: 0 }}>QR & Barcode Sticker Queue</h2>
          <select
            onChange={(e) => {
              const p = products.find((x) => x.id === e.target.value);
              const v = p?.variants?.[0];
              if (p && v) {
                setLabelCart((prev) => [...prev, { productId: p.id, variantId: v.id, name: p.name, sku: v.skuBarcode || 'AUTO', price: v.price, copies: 5 }]);
              }
            }}
            value=""
            style={{ width: '100%', padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, marginBottom: 10 }}
          >
            <option value="">+ Select Product to Queue Labels...</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name} (PKR {p.variants?.[0]?.price || 0})</option>)}
          </select>

          {labelCart.map((it, idx) => (
            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 8, borderBottom: `1px solid ${theme.border}` }}>
              <div><strong>{it.name}</strong><div style={{ fontSize: 11, color: theme.muted }}>PKR {it.price} • {it.sku}</div></div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="number" min="1" max="200" value={it.copies} onChange={(e) => setLabelCart((prev) => prev.map((x, i) => (i === idx ? { ...x, copies: Number(e.target.value || 1) } : x)))} style={{ width: 62, padding: 5, borderRadius: 6, border: `1px solid ${theme.border}` }} />
                <button onClick={() => setLabelCart((prev) => prev.filter((_, i) => i !== idx))} style={{ background: theme.danger, color: '#fff', border: 'none', borderRadius: 6, padding: '5px 8px', cursor: 'pointer' }}>×</button>
              </div>
            </div>
          ))}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12 }}>
            <select value={labelFormat} onChange={(e) => setLabelFormat(e.target.value)} style={{ padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }}>
              <option value="THERMAL_50x30">Thermal 50x30mm Sticker</option>
              <option value="THERMAL_40x25">Thermal 40x25mm Jewellery/Mini</option>
              <option value="A4_30_UP">A4 Sheet (30 Stickers/Page)</option>
              <option value="A4_21_UP">A4 Sheet (21 Stickers/Page)</option>
            </select>
            <select value={labelLayout} onChange={(e) => setLabelLayout(e.target.value)} style={{ padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }}>
              <option value="FULL_LABEL">QR + Code128 + Name + Price</option>
              <option value="QR_ONLY">QR Code + Price Only</option>
              <option value="BARCODE_ONLY">Code 128 Barcode + Price</option>
            </select>
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button onClick={generateAndPreview} disabled={labelCart.length === 0} style={{ flex: 1, padding: 10, borderRadius: 8, border: 'none', background: theme.primary, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Generate Labels</button>
            {labelResult && <button onClick={openPrintDialog} style={{ flex: 1, padding: 10, borderRadius: 8, border: 'none', background: theme.success, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>🖨️ Print / Save PDF</button>}
          </div>

          <h4 style={{ margin: '16px 0 6px' }}>Recent Print History</h4>
          {printJobs.slice(0, 6).map((j) => (
            <div key={j.id} style={{ fontSize: 12, color: theme.muted, padding: '4px 0', borderBottom: `1px solid ${theme.border}` }}>
              {j.totalLabels} labels ({j.format}) • {new Date(j.createdAt).toLocaleString()}
            </div>
          ))}
        </div>

        <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 16, overflowY: 'auto', maxHeight: '78vh' }}>
          <h3 style={{ marginTop: 0 }}>Printable Sticker Preview</h3>
          {!labelResult ? <p style={{ color: theme.muted }}>Queue items and click Generate Labels to preview exact stickers.</p> : (
            <div style={{ background: '#fff', padding: 12, borderRadius: 8 }} dangerouslySetInnerHTML={{ __html: labelResult.printableHtml }} />
          )}
        </div>
      </div>
    );
  }

  // Inventory & Bulk CSV Import View
  const filtered = products.filter((p) => `${p.name} ${p.brand || ''} ${p.variants?.[0]?.skuBarcode || ''}`.toLowerCase().includes(filterText.toLowerCase()));
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 16 }}>
      <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>Shop Inventory ({filtered.length})</h2>
          <input placeholder="Filter inventory..." value={filterText} onChange={(e) => setFilterText(e.target.value)} style={{ padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
        </div>
        <div style={{ overflowX: 'auto', maxHeight: '70vh' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: `2px solid ${theme.border}` }}>
                <th style={{ padding: 8 }}>Product</th><th style={{ padding: 8 }}>SKU / QR</th><th style={{ padding: 8 }}>Price</th><th style={{ padding: 8 }}>Stock</th><th style={{ padding: 8 }}>Quick Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => {
                const v = p.variants?.[0] || {};
                return (
                  <tr key={p.id} style={{ borderBottom: `1px solid ${theme.border}` }}>
                    <td style={{ padding: 8 }}><strong>{p.name}</strong><div style={{ fontSize: 11, color: theme.muted }}>{p.brand || ''} {v.name !== 'Standard' ? v.name : ''}</div></td>
                    <td style={{ padding: 8, fontFamily: 'monospace', fontSize: 11 }}>{v.skuBarcode || '—'}</td>
                    <td style={{ padding: 8, fontWeight: 700 }}>{v.price || 0}</td>
                    <td style={{ padding: 8 }}>{v.quantity || 0} {v.unit}</td>
                    <td style={{ padding: 8, display: 'flex', gap: 6 }}>
                      <button
                        onClick={async () => {
                          await apiFetch('/api/products/restock', { method: 'POST', body: { variantId: v.id, addQuantity: 10 } });
                          notify(`Restocked +10 ${p.name} (QR preserved)`, 'success');
                          onReloadAll();
                        }}
                        style={{ padding: '4px 8px', borderRadius: 6, border: 'none', background: theme.success, color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                      >+10 Stock</button>
                      <button
                        onClick={async () => {
                          const np = window.prompt(`New price for ${p.name} (QR remains permanent; sticker reprint recommended after change):`, String(v.price || 0));
                          if (np !== null && !isNaN(Number(np))) {
                            await apiFetch(`/api/products/${p.id}`, { method: 'PATCH', body: { variantId: v.id, price: Number(np) } });
                            notify(`Updated price to ${np}. QR kept permanent — reprint price sticker if needed.`, 'success');
                            onReloadAll();
                          }
                        }}
                        style={{ padding: '4px 8px', borderRadius: 6, border: `1px solid ${theme.border}`, background: theme.surfaceAlt, color: theme.text, fontSize: 11, cursor: 'pointer' }}
                      >Edit Price</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 16 }}>
        <h3 style={{ marginTop: 0 }}>Bulk CSV / Excel Import</h3>
        <textarea rows={9} value={csvText} onChange={(e) => setCsvText(e.target.value)} style={{ width: '100%', padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, fontFamily: 'monospace', fontSize: 12, boxSizing: 'border-box' }} />
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button
            onClick={async () => {
              const r = await apiFetch('/api/products/bulk-import', { method: 'POST', body: { csvText, dryRun: true } });
              setBulkPreview(r);
            }}
            style={{ flex: 1, padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.surfaceAlt, color: theme.text, fontWeight: 700, cursor: 'pointer' }}
          >Validate Preview</button>
          <button
            onClick={async () => {
              const r = await apiFetch('/api/products/bulk-import', { method: 'POST', body: { csvText, dryRun: false } });
              notify(`Imported: ${r.createdCount} created, ${r.restockedCount} restocked`, 'success');
              setBulkPreview(r);
              onReloadAll();
            }}
            style={{ flex: 1, padding: 9, borderRadius: 8, border: 'none', background: theme.primary, color: '#fff', fontWeight: 700, cursor: 'pointer' }}
          >Import All</button>
        </div>
        {bulkPreview && (
          <pre style={{ marginTop: 10, fontSize: 11, background: theme.bg, padding: 8, borderRadius: 8, overflowX: 'auto' }}>{JSON.stringify(bulkPreview, null, 2)}</pre>
        )}
      </div>
    </div>
  );
}

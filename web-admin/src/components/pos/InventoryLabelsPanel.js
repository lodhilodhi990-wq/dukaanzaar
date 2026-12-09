import { useState, useEffect } from 'react';
import Link from 'next/link';
import { getBusinessTypeById } from '../../data/businessTaxonomy';
import { searchSmartAutocomplete } from '../../lib/catalogueEngine';
import { offlineSearchAutocomplete } from '../../lib/offline/posIndexedDb';
import ProductThumbnail, { uploadOrCompressProductImage } from './ProductThumbnail';

const FAMILY_VARIANT_CHIPS = {
  DATA_CABLE: ['1m Standard PVC', '1.2m Braided Nylon Fast Data', '2m Extended Length Fast Charge'],
  CHARGER: ['20W PD USB-C', '33W Fast Dual Port', '45W Super Fast PPS', '65W GaN Multi-Port'],
  HANDSFREE: ['3.5mm Aux Plug + Inline Mic', 'Type-C Digital DAC + Mic', 'Lightning Connector + Mic'],
  EARBUDS_NECKBAND: ['Bluetooth 5.3 • 28h Playtime', 'ANC Wireless • 36h Playtime'],
  TEMPERED_GLASS: ['Full Coverage Black Border (0.33mm)', 'Matte Gaming Anti-Fingerprint', '28-Degree Privacy Anti-Spy'],
  MEDICINE_SOLID: ['10 Tablets Strip', '14 Capsules Pack', '20 Tablets Box'],
  MEDICINE_LIQUID: ['60ml Bottle', '120ml Bottle'],
  CLOTHING: ['Small (S)', 'Medium (M)', 'Large (L)', 'XL', 'Unstitched 4m'],
  GROCERY_STAPLE: ['250g Pack', '500g Pack', '1kg Pack', '5kg Bag']
};

export default function InventoryLabelsPanel({
  activeTab, // 'inventory' | 'add_product' | 'labels'
  theme,
  shop,
  overview,
  products,
  apiFetch,
  onReloadAll,
  isOnline,
  notify
}) {
  const [acQuery, setAcQuery] = useState('');
  const [acHits, setAcHits] = useState([]);
  const [acLoading, setAcLoading] = useState(false);
  const [acOpen, setAcOpen] = useState(false);
  const [acHighlight, setAcHighlight] = useState(0);
  const [selectedFamily, setSelectedFamily] = useState('');
  const [selectedTemplateSource, setSelectedTemplateSource] = useState(null);

  const [form, setForm] = useState({
    name: '', brand: '', model: '', variantName: '', category: '',
    price: '', cost: '', quantity: '', unit: 'pcs', skuBarcode: '',
    supplierId: '', warrantyMonths: '', batchNumber: '', expiryDate: '', imagePath: ''
  });
  const [duplicateAlert, setDuplicateAlert] = useState(null);
  const [createdQrPreview, setCreatedQrPreview] = useState(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Inventory & Bulk CSV Import state
  const [filterText, setFilterText] = useState('');
  const [csvText, setCsvText] = useState('name,brand,variant,price,cost,qty,unit\nTapal Danedar Tea,Tapal,190g Soft Pack,420,350,24,pack');
  const [bulkPreview, setBulkPreview] = useState(null);
  const [editItem, setEditItem] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Label Studio state
  const [labelCart, setLabelCart] = useState([]);
  const [labelFormat, setLabelFormat] = useState('THERMAL_50x30');
  const [labelLayout, setLabelLayout] = useState('FULL_LABEL');
  const [labelResult, setLabelResult] = useState(null);
  const [printJobs, setPrintJobs] = useState([]);

  const activeBt = getBusinessTypeById(shop?.businessTypeId);
  const activeModules = shop?.enabledModules || activeBt?.enabledModules || [];
  const suppliers = overview?.suppliers || [];

  useEffect(() => {
    if (activeTab === 'labels' && isOnline) {
      apiFetch('/api/labels/generate').then((r) => setPrintJobs(r.jobs || [])).catch(() => {});
    }
  }, [activeTab, isOnline, apiFetch]);

  useEffect(() => {
    const q = acQuery.trim();
    if (q.length < 2) {
      setAcHits([]);
      setAcOpen(false);
      setAcLoading(false);
      return;
    }
    let cancelled = false;
    setAcOpen(true);

    // Instant (<5ms) in-browser search over shop inventory + validated 2,375-item universal catalogue
    const localRes = searchSmartAutocomplete({
      query: q,
      tenantProducts: products || [],
      businessTypeId: shop?.businessTypeId,
      additionalBusinessTypeIds: Array.isArray(shop?.additionalBusinessTypeIds) ? shop.additionalBusinessTypeIds : [],
      enabledModules: activeModules,
      limit: 12
    });
    const localSuggestions = localRes?.suggestions || [];
    if (localSuggestions.length > 0 || !isOnline) {
      setAcHits(localSuggestions);
      setAcHighlight(0);
      setAcLoading(false);
      return () => {
        cancelled = true;
      };
    }

    // Fallback to server only when no local template matched (e.g., newly admin-verified custom DB items)
    setAcHits([]);
    setAcLoading(true);
    const timer = setTimeout(async () => {
      try {
        const r = await apiFetch(`/api/catalogue/search?q=${encodeURIComponent(q)}&limit=12`);
        if (!cancelled) {
          setAcHits(r.suggestions || []);
          setAcHighlight(0);
        }
      } catch {
        const idbFallback = await offlineSearchAutocomplete(q, shop?.businessTypeId, activeModules, 12);
        if (!cancelled) {
          setAcHits(idbFallback);
          setAcHighlight(0);
        }
      } finally {
        if (!cancelled) setAcLoading(false);
      }
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [acQuery, isOnline, shop?.businessTypeId, products, apiFetch]);

  const applySuggestion = (s) => {
    const isMerchant = s.source === 'MERCHANT';
    setSelectedFamily(s.productFamily || '');
    setSelectedTemplateSource(s.source);
    setForm((f) => ({
      ...f,
      name: s.name || f.name,
      brand: s.brand || '',
      model: s.model || '',
      variantName: s.variantName || '',
      category: s.subcategoryName || s.categoryName || s.categoryCode || f.category,
      // Section 7 Strict Pricing Rule:
      // Real existing shop item -> populate actual saved selling/purchase price;
      // Global template -> keep price/cost/qty BLANK so merchant enters real prices!
      price: isMerchant && s.suggestedPrice > 0 ? String(s.suggestedPrice) : '',
      cost: isMerchant && s.suggestedCost > 0 ? String(s.suggestedCost) : '',
      unit: s.defaultUnit || 'pcs',
      skuBarcode: s.sku || '',
      imagePath: isMerchant && s.imagePath ? s.imagePath : ''
    }));
    setAcOpen(false);
    setAcHits([]);
    setAcQuery('');
  };

  const handleAutocompleteKeyDown = (e) => {
    if (!acOpen || acHits.length === 0) {
      if (e.key === 'Escape') setAcOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setAcHighlight((i) => Math.min(acHits.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setAcHighlight((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && acHits[acHighlight]) {
      e.preventDefault();
      applySuggestion(acHits[acHighlight]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setAcOpen(false);
    }
  };

  const submitNewProduct = async (actionOnDuplicate = null, withQrPreview = true) => {
    if (!form.name.trim()) {
      notify('Product name is required', 'danger');
      return;
    }
    if (form.price === '' || Number(form.price) < 0) {
      notify('Enter a valid selling price (PKR)', 'danger');
      return;
    }
    setSavingProduct(true);
    try {
      const resp = await apiFetch('/api/products', {
        method: 'POST',
        body: {
          ...form,
          quantity: form.quantity === '' ? 0 : Number(form.quantity),
          cost: form.cost === '' ? 0 : Number(form.cost),
          price: Number(form.price),
          businessTypeId: shop?.businessTypeId,
          actionOnDuplicate
        }
      });
      setDuplicateAlert(null);
      notify(resp.restocked ? 'Existing product restocked (permanent QR preserved)!' : 'Product saved with unique SKU & permanent QR!', 'success');
      if (withQrPreview) {
        const vId = resp.product?.variants?.[0]?.id || resp.variant?.id;
        if (vId) {
          const gen = await apiFetch('/api/identifiers/generate', { method: 'POST', body: { variantId: vId } });
          setCreatedQrPreview(gen);
        }
      }
      await onReloadAll();
    } catch (err) {
      if (err.payload?.duplicateDetected) {
        setDuplicateAlert(err.payload);
      } else {
        notify(err.message || 'Save failed', 'danger');
      }
    } finally {
      setSavingProduct(false);
    }
  };

  if (activeTab === 'add_product') {
    const familyChips = FAMILY_VARIANT_CHIPS[selectedFamily] || (activeModules.includes('PHARMACY')
      ? FAMILY_VARIANT_CHIPS.MEDICINE_SOLID
      : activeModules.includes('TECHNOLOGY')
        ? FAMILY_VARIANT_CHIPS.DATA_CABLE
        : ['Standard', 'Pack', '1kg']);

    return (
      <div className="dz-two-col-form">
        <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 16, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>Smart Product Entry & 2-Char Autocomplete</h2>
            <span style={{ fontSize: 12, padding: '4px 10px', borderRadius: 99, background: theme.surfaceAlt, fontWeight: 700 }}>
              {activeBt ? `${activeBt.name}` : 'Setup Business Type First'}
            </span>
          </div>

          {!shop?.businessTypeId && (
            <div style={{ padding: 10, borderRadius: 8, background: '#FEF3C7', border: '1px solid #F59E0B', color: '#92400E', fontSize: 12, marginBottom: 12 }}>
              Business type not configured for this view. <Link href="/pos/settings" style={{ fontWeight: 700, color: '#92400E' }}>Select Business Type & Modules →</Link>
            </div>
          )}

          {/* Autocomplete Dropdown (ArrowUp/ArrowDown/Enter/Escape/Mouse, No-Results Fallback, Non-Obscuring Popover) */}
          <div style={{ position: 'relative', marginBottom: 12 }}>
            <input
              data-testid="product-autocomplete-input"
              value={acQuery}
              onChange={(e) => setAcQuery(e.target.value)}
              onKeyDown={handleAutocompleteKeyDown}
              onFocus={() => { if (acQuery.trim().length >= 2) setAcOpen(true); }}
              placeholder="Type 2+ chars (e.g. 'da', 'data cable fast', 'charger 65w', 'handsfree')..."
              style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: `2px solid ${theme.action}`, background: theme.bg, color: theme.text, fontSize: 14 }}
            />
            {acOpen && (
              <div data-testid="autocomplete-dropdown" style={{ position: 'absolute', left: 0, right: 0, top: '104%', zIndex: 45, background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 10, maxHeight: 260, overflowY: 'auto', boxShadow: '0 14px 30px rgba(0,0,0,0.22)' }}>
                {acLoading && <div style={{ padding: 10, fontSize: 12, color: theme.muted }}>Searching validated catalogue...</div>}
                {!acLoading && acHits.length === 0 && (
                  <div style={{ padding: 12, fontSize: 13 }}>
                    <div style={{ color: theme.muted, marginBottom: 6 }}>No exact match for &ldquo;{acQuery}&rdquo; in {activeBt?.name || 'selected business'}.</div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => { setForm((f) => ({ ...f, name: acQuery.trim() })); setAcOpen(false); }}
                        style={{ padding: '6px 10px', borderRadius: 6, border: 'none', background: theme.primary, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                      >
                        + Add &ldquo;{acQuery.trim()}&rdquo; Manually
                      </button>
                      <Link href="/pos/ai" style={{ padding: '6px 10px', borderRadius: 6, border: `1px solid ${theme.border}`, textDecoration: 'none', color: theme.text, fontSize: 12, fontWeight: 700 }}>
                        🤖 Ask AI Assistant
                      </Link>
                    </div>
                  </div>
                )}
                {acHits.map((s, i) => (
                  <button
                    key={`${s.globalSku || s.variantId}-${i}`}
                    type="button"
                    data-testid="autocomplete-option"
                    onClick={() => applySuggestion(s)}
                    style={{
                      width: '100%', padding: '9px 12px', border: 'none', borderBottom: `1px solid ${theme.border}`,
                      background: i === acHighlight ? theme.surfaceAlt : 'transparent',
                      color: theme.text, textAlign: 'left', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{s.name} {s.variantName ? `• ${s.variantName}` : ''}</div>
                      <div style={{ fontSize: 11, color: theme.muted }}>
                        {s.source === 'MERCHANT' ? `In Shop (Stock: ${s.currentQty})` : `${s.subcategoryName || s.categoryName || 'Template'} • Brand: ${s.brand || 'Universal'}`}
                      </div>
                    </div>
                    <strong style={{ fontSize: 12, color: s.source === 'MERCHANT' ? theme.success : theme.muted, flexShrink: 0 }}>
                      {s.source === 'MERCHANT' ? `${shop?.currency || 'PKR'} ${s.suggestedPrice}` : 'Enter Price'}
                    </strong>
                  </button>
                ))}
              </div>
            )}
          </div>

          {selectedTemplateSource === 'GLOBAL_CATALOGUE' && (
            <div style={{ padding: 8, borderRadius: 8, background: theme.surfaceAlt, fontSize: 12, marginBottom: 10 }}>
              Template selected{selectedFamily ? ` (${selectedFamily})` : ''}. Enter your actual <strong>Purchase Cost</strong>, <strong>Selling Price</strong>, and <strong>Stock Quantity</strong> below.
            </div>
          )}

          {duplicateAlert && (
            <div style={{ padding: 12, borderRadius: 10, background: '#FEF2F2', border: '1px solid #DC2626', color: '#991B1B', marginBottom: 12 }}>
              <strong>Duplicate Detected:</strong> {duplicateAlert.candidates?.[0]?.name} (Stock: {duplicateAlert.candidates?.[0]?.qty}, Price: PKR {duplicateAlert.candidates?.[0]?.price})
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                <button type="button" onClick={() => submitNewProduct('RESTOCK', true)} style={{ padding: '7px 12px', borderRadius: 6, border: 'none', background: '#16A34A', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Restock Existing (Keep QR)</button>
                <button type="button" onClick={() => submitNewProduct('ADD_VARIANT', true)} style={{ padding: '7px 12px', borderRadius: 6, border: 'none', background: '#2563EB', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Add as New Variant</button>
                <button type="button" onClick={() => submitNewProduct('FORCE_CREATE', true)} style={{ padding: '7px 12px', borderRadius: 6, border: '1px solid #991B1B', background: '#fff', color: '#991B1B', fontWeight: 700, cursor: 'pointer' }}>Create Distinct</button>
              </div>
            </div>
          )}

          {/* Product-Family Relevant Variant Quick Chips */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10, alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: theme.muted, fontWeight: 700 }}>Variant Chips:</span>
            {familyChips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setForm((f) => ({ ...f, variantName: chip }))}
                style={{
                  padding: '4px 9px', borderRadius: 99, border: `1px solid ${form.variantName === chip ? theme.primary : theme.border}`,
                  background: form.variantName === chip ? theme.primary : theme.bg,
                  color: form.variantName === chip ? '#fff' : theme.text, fontSize: 11, fontWeight: 600, cursor: 'pointer'
                }}
              >
                {chip}
              </button>
            ))}
          </div>

          <div className="dz-form-fields-grid">
            <input placeholder="Product Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, width: '100%' }} />
            <input placeholder="Category (e.g. Data Cables)" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, width: '100%' }} />
            <input placeholder="Brand (e.g. Anker, GSK)" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, width: '100%' }} />
            <input placeholder="Model / Spec" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, width: '100%' }} />
            <input placeholder="Variant (Selected or Custom)" value={form.variantName} onChange={(e) => setForm({ ...form, variantName: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, width: '100%' }} />
            <input placeholder="Barcode / Blank for Auto SKU" value={form.skuBarcode} onChange={(e) => setForm({ ...form, skuBarcode: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, width: '100%' }} />
            <input type="number" min="0" placeholder="Purchase Cost (PKR)" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, width: '100%' }} />
            <input type="number" min="0" placeholder="Selling Price (PKR) *" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, width: '100%' }} />
            <input type="number" min="0" placeholder="Stock Quantity *" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, width: '100%' }} />
            <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, width: '100%' }}>
              {['pcs', 'pack', 'kg', 'g', 'ltr', 'strip', 'box', 'carton', 'pair', 'suit', 'ft', 'mtr', 'service'].map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
            <select value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, width: '100%' }}>
              <option value="">-- Supplier (Optional) --</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg }}>
              <ProductThumbnail imagePath={form.imagePath} name={form.name || 'Item'} apiFetch={apiFetch} theme={theme} size={46} />
              <label style={{ padding: '7px 12px', borderRadius: 8, background: theme.primary, color: '#fff', fontSize: 12, fontWeight: 700, cursor: uploadingPhoto ? 'wait' : 'pointer', whiteSpace: 'nowrap' }}>
                {uploadingPhoto ? 'Uploading...' : '📷 Upload Photo'}
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingPhoto}
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setUploadingPhoto(true);
                    try {
                      const res = await uploadOrCompressProductImage(file, apiFetch);
                      setForm((prev) => ({ ...prev, imagePath: res.imagePath }));
                      notify('Photo attached! Save product to apply.', 'success');
                    } catch (err) {
                      notify(err.message || 'Could not process image', 'danger');
                    } finally {
                      setUploadingPhoto(false);
                    }
                  }}
                />
              </label>
              <input
                placeholder="Or paste Image URL / Path (Optional)"
                value={form.imagePath}
                onChange={(e) => setForm({ ...form, imagePath: e.target.value })}
                style={{ flex: 1, minWidth: 180, padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.surface, color: theme.text }}
              />
              {form.imagePath && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, imagePath: '' })}
                  style={{ padding: '7px 10px', borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.surfaceAlt, color: theme.text, fontSize: 12, cursor: 'pointer' }}
                >
                  ✕ Clear
                </button>
              )}
            </div>
            {activeModules.includes('PHARMACY') && (
              <>
                <input placeholder="Batch Number" value={form.batchNumber} onChange={(e) => setForm({ ...form, batchNumber: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, width: '100%' }} />
                <input type="date" placeholder="Expiry Date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, width: '100%' }} />
              </>
            )}
            {activeModules.includes('TECHNOLOGY') && (
              <input type="number" placeholder="Warranty (Months)" value={form.warrantyMonths} onChange={(e) => setForm({ ...form, warrantyMonths: e.target.value })} style={{ padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, width: '100%' }} />
            )}
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
            <button type="button" disabled={savingProduct} onClick={() => submitNewProduct(null, false)} style={{ flex: 1, minWidth: 160, padding: 11, borderRadius: 8, border: `1px solid ${theme.primary}`, background: theme.surfaceAlt, color: theme.primary, fontWeight: 800, cursor: 'pointer', fontSize: 14 }}>
              Save Product
            </button>
            <button type="button" disabled={savingProduct} onClick={() => submitNewProduct(null, true)} style={{ flex: 1.5, minWidth: 200, padding: 11, borderRadius: 8, border: 'none', background: theme.success, color: '#fff', fontWeight: 800, cursor: 'pointer', fontSize: 14 }}>
              {savingProduct ? 'Saving...' : 'Save & Generate Permanent QR'}
            </button>
          </div>
        </div>

        {/* QR & Code 128 Preview Card (moves smoothly below form on <= 1060px viewports) */}
        <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 16, minWidth: 0 }}>
          <h3 style={{ marginTop: 0, fontSize: 16 }}>Live QR & Code 128 Label Preview</h3>
          {!createdQrPreview ? (
            <div style={{ padding: 24, borderRadius: 10, border: `1px dashed ${theme.border}`, textAlign: 'center', color: theme.muted, fontSize: 13 }}>
              <div style={{ fontSize: 28, marginBottom: 6 }}>🏷️</div>
              Save a product to generate its permanent scannable ISO-18004 QR code &amp; Code 128 barcode sticker.
            </div>
          ) : (
            <div style={{ textAlign: 'center', background: '#fff', color: '#000', padding: 14, borderRadius: 10, border: '1px solid #cbd5e1' }}>
              <div style={{ fontWeight: 800 }}>{createdQrPreview.productName}</div>
              <div style={{ fontSize: 16, fontWeight: 900, margin: '4px 0' }}>{shop?.currency || 'PKR'} {createdQrPreview.price}</div>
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
      <div className="dz-two-col-form">
        <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 16 }}>
          <h2 style={{ marginTop: 0 }}>QR &amp; Barcode Sticker Queue</h2>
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
                <button type="button" onClick={() => setLabelCart((prev) => prev.filter((_, i) => i !== idx))} style={{ background: theme.danger, color: '#fff', border: 'none', borderRadius: 6, padding: '5px 8px', cursor: 'pointer' }}>×</button>
              </div>
            </div>
          ))}

          <div className="dz-form-fields-grid" style={{ marginTop: 12 }}>
            <select value={labelFormat} onChange={(e) => setLabelFormat(e.target.value)} style={{ padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }}>
              <option value="THERMAL_50x30">Thermal 50x30mm Sticker</option>
              <option value="THERMAL_40x25">Thermal 40x25mm Mini</option>
              <option value="A4_30_UP">A4 Sheet (30 Stickers)</option>
              <option value="A4_21_UP">A4 Sheet (21 Stickers)</option>
            </select>
            <select value={labelLayout} onChange={(e) => setLabelLayout(e.target.value)} style={{ padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }}>
              <option value="FULL_LABEL">QR + Code128 + Name + Price</option>
              <option value="QR_ONLY">QR Code + Price Only</option>
              <option value="BARCODE_ONLY">Code 128 + Price</option>
            </select>
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button type="button" onClick={generateAndPreview} disabled={labelCart.length === 0} style={{ flex: 1, padding: 10, borderRadius: 8, border: 'none', background: theme.primary, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Generate Labels</button>
            {labelResult && <button type="button" onClick={openPrintDialog} style={{ flex: 1, padding: 10, borderRadius: 8, border: 'none', background: theme.success, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>🖨️ Print / Save PDF</button>}
          </div>

          <h4 style={{ margin: '16px 0 6px' }}>Recent Print History</h4>
          {printJobs.slice(0, 6).map((j) => (
            <div key={j.id} style={{ fontSize: 12, color: theme.muted, padding: '4px 0', borderBottom: `1px solid ${theme.border}` }}>
              {j.totalLabels} labels ({j.format}) • {new Date(j.createdAt).toLocaleString()}
            </div>
          ))}
        </div>

        <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 16, overflowY: 'auto', maxHeight: '75vh' }}>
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

  const openEditModal = (p) => {
    const v = p.variants?.[0] || {};
    setEditItem({
      id: p.id,
      variantId: v.id,
      name: p.name || '',
      brand: p.brand || '',
      category: p.category || '',
      variantName: v.name || 'Standard',
      price: String(v.price ?? 0),
      cost: String(v.cost ?? 0),
      quantity: String(v.quantity ?? 0),
      unit: v.unit || 'pcs',
      imagePath: p.imagePath || ''
    });
  };

  const saveEditModal = async () => {
    if (!editItem) return;
    if (!editItem.name.trim()) {
      notify('Product name is required', 'danger');
      return;
    }
    setSavingEdit(true);
    try {
      await apiFetch(`/api/products/${editItem.id}`, {
        method: 'PATCH',
        body: {
          name: editItem.name.trim(),
          brand: editItem.brand.trim() || null,
          category: editItem.category.trim() || null,
          variantId: editItem.variantId,
          variantName: editItem.variantName.trim() || 'Standard',
          price: Math.max(0, Number(editItem.price || 0)),
          cost: Math.max(0, Number(editItem.cost || 0)),
          quantity: Math.max(0, Math.round(Number(editItem.quantity || 0))),
          unit: editItem.unit || 'pcs',
          imagePath: editItem.imagePath || null,
          note: 'Edited from Maal / Stock'
        }
      });
      notify(`Updated "${editItem.name.trim()}" (QR preserved)`, 'success');
      setEditItem(null);
      await onReloadAll();
    } catch (err) {
      notify(err.message || 'Update failed', 'danger');
    } finally {
      setSavingEdit(false);
    }
  };

  const deleteProduct = async (p) => {
    if (!window.confirm(`Delete "${p.name}" from active stock?`)) return;
    try {
      await apiFetch(`/api/products/${p.id}`, { method: 'DELETE' });
      notify(`Deleted "${p.name}"`, 'success');
      await onReloadAll();
    } catch (err) {
      notify(err.message || 'Delete failed', 'danger');
    }
  };

  return (
    <div className="dz-two-col-form">
      <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 16, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>Shop Inventory ({filtered.length})</h2>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <input placeholder="Filter inventory..." value={filterText} onChange={(e) => setFilterText(e.target.value)} style={{ padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
            <Link
              href="/pos/products/new"
              style={{ padding: '8px 12px', borderRadius: 8, background: theme.primary, color: '#fff', fontSize: 12, fontWeight: 700, textDecoration: 'none', whiteSpace: 'nowrap' }}
            >
              ➕ Add Item
            </Link>
          </div>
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
                    <td style={{ padding: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <ProductThumbnail product={p} apiFetch={apiFetch} theme={theme} size={36} />
                        <div>
                          <strong>{p.name}</strong>
                          <div style={{ fontSize: 11, color: theme.muted }}>{p.brand || ''} {v.name !== 'Standard' ? v.name : ''}</div>
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: 8, fontFamily: 'monospace', fontSize: 11 }}>{v.skuBarcode || '—'}</td>
                    <td style={{ padding: 8, fontWeight: 700 }}>{v.price || 0}</td>
                    <td style={{ padding: 8 }}>{v.quantity || 0} {v.unit}</td>
                    <td style={{ padding: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <label
                        style={{ padding: '4px 8px', borderRadius: 6, border: `1px solid ${theme.border}`, background: theme.surfaceAlt, color: theme.text, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                      >
                        📷 Photo
                        <input
                          type="file"
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            try {
                              const res = await uploadOrCompressProductImage(file, apiFetch);
                              await apiFetch(`/api/products/${p.id}`, { method: 'PATCH', body: { imagePath: res.imagePath } });
                              notify(`Updated photo for ${p.name}`, 'success');
                              onReloadAll();
                            } catch (err) {
                              notify(err.message || 'Photo update failed', 'danger');
                            }
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch('/api/products/restock', { method: 'POST', body: { variantId: v.id, addQuantity: 10 } });
                          notify(`Restocked +10 ${p.name} (QR preserved)`, 'success');
                          onReloadAll();
                        }}
                        style={{ padding: '4px 8px', borderRadius: 6, border: 'none', background: theme.success, color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                      >+10 Stock</button>
                      <button
                        type="button"
                        onClick={() => openEditModal(p)}
                        style={{ padding: '4px 8px', borderRadius: 6, border: `1px solid ${theme.border}`, background: theme.surfaceAlt, color: theme.text, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                      >✏️ Edit</button>
                      <button
                        type="button"
                        onClick={() => deleteProduct(p)}
                        style={{ padding: '4px 8px', borderRadius: 6, border: 'none', background: '#EF4444', color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                      >🗑️ Delete</button>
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
        <textarea rows={9} value={csvText} onChange={(e) => setCsvText(e.target.value)} style={{ width: '100%', padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, fontFamily: 'monospace', fontSize: 12 }} />
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button type="button" onClick={async () => setBulkPreview(await apiFetch('/api/products/bulk-import', { method: 'POST', body: { csvText, dryRun: true } }))} style={{ flex: 1, padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.surfaceAlt, color: theme.text, fontWeight: 700, cursor: 'pointer' }}>Validate Preview</button>
          <button
            type="button"
            onClick={async () => {
              const r = await apiFetch('/api/products/bulk-import', { method: 'POST', body: { csvText, dryRun: false } });
              notify(`Imported: ${r.createdCount} created, ${r.restockedCount} restocked`, 'success');
              setBulkPreview(r);
              onReloadAll();
            }}
            style={{ flex: 1, padding: 9, borderRadius: 8, border: 'none', background: theme.primary, color: '#fff', fontWeight: 700, cursor: 'pointer' }}
          >Import All</button>
        </div>
        {bulkPreview && <pre style={{ marginTop: 10, fontSize: 11, background: theme.bg, padding: 8, borderRadius: 8, overflowX: 'auto' }}>{JSON.stringify(bulkPreview, null, 2)}</pre>}
      </div>

      {editItem && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(15, 23, 42, 0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
          onClick={() => !savingEdit && setEditItem(null)}
        >
          <div
            style={{ width: '100%', maxWidth: 480, background: theme.surface, color: theme.text, borderRadius: 14, border: `1px solid ${theme.border}`, padding: 18, boxShadow: '0 20px 50px rgba(0,0,0,0.3)', maxHeight: '90vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 17 }}>✏️ Edit Product &amp; Stock</h3>
              <button type="button" onClick={() => setEditItem(null)} style={{ border: 'none', background: 'transparent', color: theme.muted, fontSize: 18, cursor: 'pointer' }}>✕</button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg }}>
              <ProductThumbnail imagePath={editItem.imagePath} name={editItem.name || 'Item'} apiFetch={apiFetch} theme={theme} size={46} />
              <label style={{ padding: '6px 10px', borderRadius: 6, background: theme.primary, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                📷 Change Photo
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    try {
                      const res = await uploadOrCompressProductImage(file, apiFetch);
                      setEditItem((prev) => prev ? { ...prev, imagePath: res.imagePath } : prev);
                    } catch (err) {
                      notify(err.message || 'Image failed', 'danger');
                    }
                  }}
                />
              </label>
              {editItem.imagePath && (
                <button type="button" onClick={() => setEditItem((prev) => ({ ...prev, imagePath: '' }))} style={{ padding: '6px 10px', borderRadius: 6, border: `1px solid ${theme.border}`, background: theme.surfaceAlt, color: theme.text, fontSize: 12, cursor: 'pointer' }}>
                  Remove
                </button>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={{ gridColumn: '1 / -1', fontSize: 12, fontWeight: 700 }}>
                Item Name *
                <input value={editItem.name} onChange={(e) => setEditItem({ ...editItem, name: e.target.value })} style={{ width: '100%', marginTop: 4, padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Brand
                <input value={editItem.brand} onChange={(e) => setEditItem({ ...editItem, brand: e.target.value })} style={{ width: '100%', marginTop: 4, padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Variant
                <input value={editItem.variantName} onChange={(e) => setEditItem({ ...editItem, variantName: e.target.value })} style={{ width: '100%', marginTop: 4, padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Selling Price (PKR)
                <input type="number" min="0" value={editItem.price} onChange={(e) => setEditItem({ ...editItem, price: e.target.value })} style={{ width: '100%', marginTop: 4, padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Purchase Cost (PKR)
                <input type="number" min="0" value={editItem.cost} onChange={(e) => setEditItem({ ...editItem, cost: e.target.value })} style={{ width: '100%', marginTop: 4, padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Stock Quantity
                <input type="number" min="0" value={editItem.quantity} onChange={(e) => setEditItem({ ...editItem, quantity: e.target.value })} style={{ width: '100%', marginTop: 4, padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Unit
                <select value={editItem.unit} onChange={(e) => setEditItem({ ...editItem, unit: e.target.value })} style={{ width: '100%', marginTop: 4, padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }}>
                  {['pcs', 'pack', 'kg', 'g', 'ltr', 'strip', 'box', 'carton', 'pair', 'suit', 'ft', 'mtr', 'service'].map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              </label>
              <label style={{ gridColumn: '1 / -1', fontSize: 12, fontWeight: 700 }}>
                Category
                <input value={editItem.category} onChange={(e) => setEditItem({ ...editItem, category: e.target.value })} style={{ width: '100%', marginTop: 4, padding: 8, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text }} />
              </label>
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
              <button type="button" disabled={savingEdit} onClick={() => setEditItem(null)} style={{ padding: '8px 14px', borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.surfaceAlt, color: theme.text, fontWeight: 700, cursor: 'pointer' }}>
                Cancel
              </button>
              <button type="button" disabled={savingEdit} onClick={saveEditModal} style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: theme.primary, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

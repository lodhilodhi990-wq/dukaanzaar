import { useState, useMemo } from 'react';
import {
  BUSINESS_CATEGORIES,
  BUSINESS_TYPES,
  SPECIALIZED_MODULES,
  resolveMultiBusinessConfig,
  searchRegistryCategoriesAndTypes
} from '../lib/businessRegistry';

const STEPS = [
  { id: 1, title: 'Shop Info' },
  { id: 2, title: 'Business & Types' },
  { id: 3, title: 'POS Modules' },
  { id: 4, title: 'Subscription' },
  { id: 5, title: 'Account Policy' },
  { id: 6, title: 'Review & Activate' }
];

export default function ShopOnboardingWizard({
  categories = [],
  businessTypes = [],
  modules = [],
  plans = [],
  onSubmitShop,
  onReloadRegistry
}) {
  const allCats = categories.length > 0 ? categories : BUSINESS_CATEGORIES;
  const allTypes = businessTypes.length > 0 ? businessTypes : BUSINESS_TYPES;
  const allMods = modules.length > 0 ? modules : SPECIALIZED_MODULES;

  const [step, setStep] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `ONB-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
  );

  const [form, setForm] = useState({
    name: '',
    ownerName: '',
    ownerEmail: '',
    whatsapp: '+92',
    city: 'Karachi',
    address: '',
    branchName: 'Main Branch',
    primaryCategoryId: 'CAT-02',
    primaryBusinessTypeId: 'BT_CAT02_MOBILE_ACCESSORIES_SHOP',
    additionalCategoryIds: [],
    additionalBusinessTypeIds: [],
    commerceType: 'RETAIL',
    branchMode: 'SINGLE',
    businessDescription: '',
    explicitModules: null, // null -> auto-recommended
    plan: 'MONTHLY_RENT',
    pricePkr: 2500,
    discountPkr: 0,
    trialDays: 14,
    dueDate: '2026-12-28',
    maxBranches: 2,
    maxStaff: 5,
    maxDevices: 4,
    cashierEnabled: true,
    deviceAuthPolicy: 'ADMIN_APPROVED',
    ownerPassword: '',
    confirmPassword: ''
  });

  const resolvedConfig = useMemo(
    () =>
      resolveMultiBusinessConfig({
        primaryCategoryId: form.primaryCategoryId,
        primaryBusinessTypeId: form.primaryBusinessTypeId,
        additionalCategoryIds: form.additionalCategoryIds,
        additionalBusinessTypeIds: form.additionalBusinessTypeIds,
        explicitModules: form.explicitModules
      }),
    [
      form.primaryCategoryId,
      form.primaryBusinessTypeId,
      form.additionalCategoryIds,
      form.additionalBusinessTypeIds,
      form.explicitModules
    ]
  );

  const { categories: filteredCats, types: filteredTypes } = useMemo(
    () => searchRegistryCategoriesAndTypes(searchTerm, allCats, allTypes),
    [searchTerm, allCats, allTypes]
  );

  const primaryCatTypes = useMemo(
    () =>
      filteredTypes.filter((t) => t.categoryId === form.primaryCategoryId).length > 0
        ? filteredTypes.filter((t) => t.categoryId === form.primaryCategoryId)
        : allTypes.filter((t) => t.categoryId === form.primaryCategoryId),
    [filteredTypes, allTypes, form.primaryCategoryId]
  );

  const selectPrimaryCategory = (catId) => {
    const firstType = allTypes.find((t) => t.categoryId === catId);
    setForm((prev) => ({
      ...prev,
      primaryCategoryId: catId,
      primaryBusinessTypeId: firstType?.id || '',
      explicitModules: null
    }));
  };

  const toggleAdditionalCategory = (catId) => {
    if (catId === form.primaryCategoryId) return;
    setForm((prev) => {
      const exists = prev.additionalCategoryIds.includes(catId);
      const nextCats = exists
        ? prev.additionalCategoryIds.filter((c) => c !== catId)
        : [...prev.additionalCategoryIds, catId];
      const nextTypes = exists
        ? prev.additionalBusinessTypeIds.filter((tid) => {
            const bt = allTypes.find((t) => t.id === tid);
            return bt?.categoryId !== catId;
          })
        : prev.additionalBusinessTypeIds;
      return {
        ...prev,
        additionalCategoryIds: nextCats,
        additionalBusinessTypeIds: nextTypes,
        explicitModules: null
      };
    });
  };

  const toggleAdditionalType = (typeId) => {
    if (typeId === form.primaryBusinessTypeId) return;
    setForm((prev) => {
      const exists = prev.additionalBusinessTypeIds.includes(typeId);
      const next = exists
        ? prev.additionalBusinessTypeIds.filter((id) => id !== typeId)
        : [...prev.additionalBusinessTypeIds, typeId];
      return { ...prev, additionalBusinessTypeIds: next, explicitModules: null };
    });
  };

  const toggleModule = (modCode) => {
    const current = resolvedConfig.enabledModules;
    const exists = current.includes(modCode);
    const next = exists ? current.filter((m) => m !== modCode) : [...current, modCode];
    setForm((prev) => ({ ...prev, explicitModules: next }));
  };

  const validateStep = (targetStep) => {
    setLocalError('');
    if (targetStep > 1 && (!form.name.trim() || !form.ownerEmail.trim())) {
      setLocalError('Shop Name and Owner Login Email (Gmail) are required in Step 1.');
      return false;
    }
    if (targetStep > 2 && (!form.primaryCategoryId || !form.primaryBusinessTypeId)) {
      setLocalError('Select a Primary Business Category and Business Type in Step 2.');
      return false;
    }
    if (targetStep > 5 && form.ownerPassword) {
      if (form.ownerPassword.length < 6) {
        setLocalError('Initial Login Password must be at least 6 characters (or leave blank for Google Sign-In only).');
        return false;
      }
      if (form.ownerPassword !== form.confirmPassword) {
        setLocalError('Password and Confirm Password do not match.');
        return false;
      }
    }
    return true;
  };

  const handleActivate = async () => {
    if (!validateStep(6)) return;
    setSubmitting(true);
    setLocalError('');
    try {
      await onSubmitShop({
        idempotencyKey,
        name: form.name.trim(),
        ownerName: form.ownerName.trim(),
        ownerEmail: form.ownerEmail.trim().toLowerCase(),
        whatsapp: form.whatsapp.trim(),
        city: form.city.trim(),
        address: form.address.trim(),
        branchName: form.branchName.trim() || 'Main Branch',
        mode: resolvedConfig.legacyMode,
        businessCategoryId: resolvedConfig.primaryCategoryId,
        businessTypeId: resolvedConfig.primaryBusinessTypeId,
        additionalCategoryIds: resolvedConfig.additionalCategoryIds,
        additionalBusinessTypeIds: resolvedConfig.additionalBusinessTypeIds,
        enabledModules: resolvedConfig.enabledModules,
        commerceType: form.commerceType,
        businessDescription: form.businessDescription,
        cashierEnabled: form.cashierEnabled,
        deviceAuthPolicy: form.deviceAuthPolicy,
        ...(form.ownerPassword.length >= 6 ? { ownerPassword: form.ownerPassword } : {}),
        plan: form.plan,
        pricePkr: Math.max(0, Number(form.pricePkr || 0) - Number(form.discountPkr || 0)),
        discountPkr: Number(form.discountPkr || 0),
        trialDays: Number(form.trialDays || 14),
        dueDate: form.dueDate,
        maxBranches: Number(form.maxBranches || 2),
        maxStaff: Number(form.maxStaff || 5),
        maxDevices: Number(form.maxDevices || 4)
      });
      setIdempotencyKey(`ONB-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`);
      setStep(1);
      setForm((prev) => ({ ...prev, name: '', ownerName: '', ownerEmail: '', address: '', businessDescription: '', ownerPassword: '', confirmPassword: '' }));
    } catch (err) {
      setLocalError(err.message || 'Onboarding failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputStyle = { padding: '9px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', width: '100%', boxSizing: 'border-box' };
  const btnPrimary = { background: '#0644ce', color: '#fff', border: 'none', padding: '9px 16px', borderRadius: '8px', cursor: 'pointer', fontWeight: 700, fontSize: '13px' };
  const btnSecondary = { background: '#f1f5f9', color: '#0f172a', border: '1px solid #cbd5e1', padding: '9px 16px', borderRadius: '8px', cursor: 'pointer', fontWeight: 700, fontSize: '13px' };

  const primaryCatObj = allCats.find((c) => c.id === form.primaryCategoryId || c.code === form.primaryCategoryId);
  const primaryTypeObj = allTypes.find((t) => t.id === form.primaryBusinessTypeId);

  return (
    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '18px' }}>New Shop Onboarding Wizard ({allCats.length} Categories × {allTypes.length} Business Types)</h3>
          <div style={{ fontSize: '12px', color: '#64748b' }}>Strict Gmail-provisioned access • Multi-business support • Idempotent activation</div>
        </div>
        {onReloadRegistry && (
          <button type="button" onClick={onReloadRegistry} style={{ ...btnSecondary, padding: '6px 10px', fontSize: '12px' }}>↻ Sync Registry</button>
        )}
      </div>

      {/* Stepper */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '6px', marginBottom: '18px' }}>
        {STEPS.map((s) => {
          const active = s.id === step;
          const done = s.id < step;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => { if (validateStep(s.id)) setStep(s.id); }}
              style={{
                padding: '8px 10px',
                borderRadius: '8px',
                border: active ? '2px solid #0644ce' : '1px solid #e2e8f0',
                background: active ? '#eff6ff' : done ? '#ecfdf5' : '#f8fafc',
                color: active ? '#0644ce' : done ? '#047857' : '#475569',
                fontWeight: 700,
                fontSize: '12px',
                cursor: 'pointer',
                textAlign: 'left'
              }}
            >
              {done ? '✓ ' : `${s.id}. `}{s.title}
            </button>
          );
        })}
      </div>

      {localError && (
        <div style={{ padding: '10px 12px', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '8px', marginBottom: '14px', fontSize: '13px' }}>
          {localError}
        </div>
      )}

      {step === 1 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Shop Name *</label>
            <input placeholder="e.g. Al-Madina Mobile & Repair" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={inputStyle} />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Owner Full Name</label>
            <input placeholder="e.g. Muhammad Ali" value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} style={inputStyle} />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Owner Login Email (Gmail) *</label>
            <input type="email" placeholder="owner@gmail.com" value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} style={inputStyle} />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>WhatsApp / Mobile (+92)</label>
            <input placeholder="+923001234567" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} style={inputStyle} />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>City</label>
            <input placeholder="Karachi / Lahore / Islamabad" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} style={inputStyle} />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Initial Branch Name</label>
            <input placeholder="Main Branch" value={form.branchName} onChange={(e) => setForm({ ...form, branchName: e.target.value })} style={inputStyle} />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Shop Address</label>
            <input placeholder="Shop #, Plaza / Market, Road" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} style={inputStyle} />
          </div>
        </div>
      )}

      {step === 2 && (
        <div style={{ display: 'grid', gap: '14px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              data-testid="wizard-category-search"
              placeholder="Search 25 categories, 175 business types, or Urdu/Roman Urdu..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ ...inputStyle, flex: 1, minWidth: '240px' }}
            />
            {searchTerm && (
              <button type="button" onClick={() => setSearchTerm('')} style={btnSecondary}>Clear</button>
            )}
          </div>

          <div>
            <div style={{ fontSize: '12px', fontWeight: 800, marginBottom: '6px', color: '#0f172a' }}>
              1. Primary Business Category ({filteredCats.length} shown of {allCats.length})
            </div>
            {filteredCats.length === 0 ? (
              <div style={{ padding: '14px', border: '1px dashed #cbd5e1', borderRadius: '8px', fontSize: '13px', color: '#64748b' }}>
                No matching categories or business types for &ldquo;{searchTerm}&rdquo;.
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: '8px', maxHeight: '230px', overflowY: 'auto', padding: '2px' }}>
                {filteredCats.map((cat) => {
                  const selected = cat.id === form.primaryCategoryId || cat.code === form.primaryCategoryId;
                  const typeCount = allTypes.filter((t) => t.categoryId === cat.id).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      data-testid={`cat-card-${cat.id}`}
                      onClick={() => selectPrimaryCategory(cat.id)}
                      style={{
                        padding: '9px 10px',
                        borderRadius: '8px',
                        border: selected ? '2px solid #0644ce' : '1px solid #e2e8f0',
                        background: selected ? '#eff6ff' : '#fff',
                        textAlign: 'left',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '12px', color: selected ? '#0644ce' : '#0f172a' }}>
                        {cat.icon} {cat.name}
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                        {cat.urduName || cat.code} • {typeCount} types
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '6px' }}>
              <div style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a' }}>
                2. Select Business Type(s) in {primaryCatObj?.name || form.primaryCategoryId} ({primaryCatTypes.length}) — Click multiple to combine in one shop
              </div>
              <button
                type="button"
                onClick={() => {
                  const catTypeIds = primaryCatTypes.map((t) => t.id);
                  if (catTypeIds.length === 0) return;
                  const allSelected = catTypeIds.every(
                    (id) => id === form.primaryBusinessTypeId || form.additionalBusinessTypeIds.includes(id)
                  );
                  if (allSelected) {
                    setForm((p) => ({
                      ...p,
                      additionalBusinessTypeIds: p.additionalBusinessTypeIds.filter((id) => !catTypeIds.includes(id) || id === p.primaryBusinessTypeId),
                      explicitModules: null
                    }));
                  } else {
                    const primary = catTypeIds.includes(form.primaryBusinessTypeId) ? form.primaryBusinessTypeId : catTypeIds[0];
                    const merged = Array.from(new Set([...form.additionalBusinessTypeIds, ...catTypeIds])).filter((id) => id !== primary);
                    setForm((p) => ({
                      ...p,
                      primaryBusinessTypeId: primary,
                      additionalBusinessTypeIds: merged,
                      explicitModules: null
                    }));
                  }
                }}
                style={{ ...btnSecondary, padding: '4px 10px', fontSize: '11px' }}
              >
                {primaryCatTypes.length > 0 && primaryCatTypes.every((t) => t.id === form.primaryBusinessTypeId || form.additionalBusinessTypeIds.includes(t.id))
                  ? 'Clear Category Multi-Select'
                  : `✓ Select All ${primaryCatTypes.length} in Category`}
              </button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {primaryCatTypes.map((bt) => {
                const isPrimary = bt.id === form.primaryBusinessTypeId;
                const isSecondary = form.additionalBusinessTypeIds.includes(bt.id);
                const selected = isPrimary || isSecondary;
                return (
                  <button
                    key={bt.id}
                    type="button"
                    data-testid={`bt-chip-${bt.id}`}
                    onClick={() => {
                      if (isPrimary) {
                        // Promote first secondary if available, else keep primary
                        const sameCatSec = form.additionalBusinessTypeIds.find((id) => allTypes.find((t) => t.id === id)?.categoryId === form.primaryCategoryId);
                        if (sameCatSec) {
                          setForm((p) => ({
                            ...p,
                            primaryBusinessTypeId: sameCatSec,
                            additionalBusinessTypeIds: p.additionalBusinessTypeIds.filter((id) => id !== sameCatSec),
                            explicitModules: null
                          }));
                        }
                      } else if (isSecondary) {
                        setForm((p) => ({
                          ...p,
                          additionalBusinessTypeIds: p.additionalBusinessTypeIds.filter((id) => id !== bt.id),
                          explicitModules: null
                        }));
                      } else if (!form.primaryBusinessTypeId) {
                        setForm((p) => ({ ...p, primaryBusinessTypeId: bt.id, explicitModules: null }));
                      } else {
                        setForm((p) => ({
                          ...p,
                          additionalBusinessTypeIds: [...p.additionalBusinessTypeIds, bt.id],
                          explicitModules: null
                        }));
                      }
                    }}
                    style={{
                      padding: '7px 12px',
                      borderRadius: '99px',
                      border: selected ? '2px solid #0644ce' : '1px solid #cbd5e1',
                      background: isPrimary ? '#0644ce' : isSecondary ? '#2563eb' : '#f8fafc',
                      color: selected ? '#fff' : '#0f172a',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {isPrimary ? '★ ' : isSecondary ? '✓ ' : ''}{bt.name}
                  </button>
                );
              })}
            </div>
            <div style={{ marginTop: '8px', fontSize: '11px', color: '#047857', fontWeight: 700 }}>
              Active in this shop ({1 + form.additionalBusinessTypeIds.length}):{' '}
              {[form.primaryBusinessTypeId, ...form.additionalBusinessTypeIds]
                .filter(Boolean)
                .map((id) => allTypes.find((t) => t.id === id)?.name || id)
                .join(' + ')}
            </div>
          </div>

          <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '12px', fontWeight: 800, marginBottom: '6px' }}>
              3. Multi-Business Support — Additional Categories & Secondary Types (Optional)
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
              {allCats.filter((c) => c.id !== form.primaryCategoryId).map((cat) => {
                const active = form.additionalCategoryIds.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleAdditionalCategory(cat.id)}
                    style={{
                      padding: '4px 9px',
                      borderRadius: '6px',
                      border: active ? '1px solid #059669' : '1px solid #cbd5e1',
                      background: active ? '#d1fae5' : '#fff',
                      color: active ? '#065f46' : '#475569',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    {active ? '✓ ' : '+ '}{cat.icon} {cat.name}
                  </button>
                );
              })}
            </div>
            {allTypes.filter((t) => t.id !== form.primaryBusinessTypeId && (t.categoryId === form.primaryCategoryId || form.additionalCategoryIds.includes(t.categoryId))).length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {allTypes
                  .filter((t) => t.id !== form.primaryBusinessTypeId && (t.categoryId === form.primaryCategoryId || form.additionalCategoryIds.includes(t.categoryId)))
                  .map((bt) => {
                    const checked = form.additionalBusinessTypeIds.includes(bt.id);
                    return (
                      <button
                        key={bt.id}
                        type="button"
                        onClick={() => toggleAdditionalType(bt.id)}
                        style={{
                          padding: '4px 9px',
                          borderRadius: '99px',
                          border: checked ? '1px solid #2563eb' : '1px solid #cbd5e1',
                          background: checked ? '#dbeafe' : '#fff',
                          color: checked ? '#1e40af' : '#334155',
                          fontSize: '11px',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        {checked ? '✓ ' : '+ '}{bt.name}
                      </button>
                    );
                  })}
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 700 }}>Commerce Type</label>
              <select value={form.commerceType} onChange={(e) => setForm({ ...form, commerceType: e.target.value })} style={inputStyle}>
                <option value="RETAIL">Retail Only</option>
                <option value="WHOLESALE">Wholesale Only</option>
                <option value="BOTH">Retail + Wholesale</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 700 }}>Branch Setup</label>
              <select value={form.branchMode} onChange={(e) => setForm({ ...form, branchMode: e.target.value })} style={inputStyle}>
                <option value="SINGLE">Single Branch</option>
                <option value="MULTI">Multiple Branches</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 700 }}>Business Description</label>
              <input placeholder="Optional notes about shop products/services" value={form.businessDescription} onChange={(e) => setForm({ ...form, businessDescription: e.target.value })} style={inputStyle} />
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div style={{ display: 'grid', gap: '10px' }}>
          <div style={{ fontSize: '13px', color: '#475569' }}>
            Recommended modules are auto-selected for <strong>{primaryTypeObj?.name}</strong>
            {resolvedConfig.additionalBusinessTypeIds.length > 0 ? ` + ${resolvedConfig.additionalBusinessTypeIds.length} secondary type(s)` : ''}. Toggle compatible modules below:
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '8px' }}>
            {allMods.map((mod) => {
              const enabled = resolvedConfig.enabledModules.includes(mod.code);
              const recommended = resolvedConfig.recommendedModules.includes(mod.code);
              return (
                <button
                  key={mod.code}
                  type="button"
                  onClick={() => toggleModule(mod.code)}
                  style={{
                    padding: '10px',
                    borderRadius: '8px',
                    border: enabled ? '2px solid #0644ce' : '1px solid #e2e8f0',
                    background: enabled ? '#eff6ff' : '#fff',
                    textAlign: 'left',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '12px', color: enabled ? '#0644ce' : '#0f172a' }}>{mod.icon} {mod.name}</strong>
                    {recommended && <span style={{ fontSize: '10px', background: '#dcfce7', color: '#166534', padding: '2px 6px', borderRadius: '99px', fontWeight: 700 }}>Recommended</span>}
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>{mod.description}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {step === 4 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Subscription Plan</label>
            <select
              value={form.plan}
              onChange={(e) => {
                const code = e.target.value;
                const matched = plans.find((p) => p.code === code);
                setForm({
                  ...form,
                  plan: code,
                  pricePkr: matched ? matched.pricePkr : code === 'TRIAL' ? 0 : form.pricePkr,
                  maxBranches: matched ? matched.maxBranches : form.maxBranches,
                  maxDevices: matched ? matched.maxDevices : form.maxDevices
                });
              }}
              style={inputStyle}
            >
              <option value="TRIAL">Free Trial</option>
              <option value="MONTHLY_RENT">Monthly Rent</option>
              <option value="YEARLY">Annual Subscription</option>
              <option value="LIFETIME">One-Time Purchase</option>
              <option value="CUSTOM">Custom Plan</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Subscription Amount (PKR)</label>
            <input type="number" value={form.pricePkr} onChange={(e) => setForm({ ...form, pricePkr: Number(e.target.value) })} style={inputStyle} />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Discount (PKR)</label>
            <input type="number" value={form.discountPkr} onChange={(e) => setForm({ ...form, discountPkr: Number(e.target.value) })} style={inputStyle} />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Trial Duration (Days)</label>
            <input type="number" value={form.trialDays} onChange={(e) => setForm({ ...form, trialDays: Number(e.target.value) })} style={inputStyle} />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Due / Renewal Date</label>
            <input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} style={inputStyle} />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Branch Limit</label>
            <input type="number" value={form.maxBranches} onChange={(e) => setForm({ ...form, maxBranches: Number(e.target.value) })} style={inputStyle} />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Staff Limit</label>
            <input type="number" value={form.maxStaff} onChange={(e) => setForm({ ...form, maxStaff: Number(e.target.value) })} style={inputStyle} />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Device Limit</label>
            <input type="number" value={form.maxDevices} onChange={(e) => setForm({ ...form, maxDevices: Number(e.target.value) })} style={inputStyle} />
          </div>
        </div>
      )}

      {step === 5 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '12px', fontWeight: 700 }}>Owner Login Gmail (Provisioned)</div>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#0644ce', marginTop: '4px' }}>{form.ownerEmail || 'Not set'}</div>
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>Only this verified Gmail can sign in via Firebase Auth on Web & Android. No plaintext passwords stored.</div>
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Cashier Role Availability</label>
            <select value={form.cashierEnabled ? 'YES' : 'NO'} onChange={(e) => setForm({ ...form, cashierEnabled: e.target.value === 'YES' })} style={inputStyle}>
              <option value="YES">Enabled (Owner can add Cashiers)</option>
              <option value="NO">Owner Only</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Device Authorization Policy</label>
            <select value={form.deviceAuthPolicy} onChange={(e) => setForm({ ...form, deviceAuthPolicy: e.target.value })} style={inputStyle}>
              <option value="ADMIN_APPROVED">Admin / Owner Approved Devices</option>
              <option value="AUTO_UP_TO_LIMIT">Auto-Authorize Up to Device Limit</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Initial Login Password (for Email+Password / Android)</label>
            <input type="password" placeholder="Min 6 chars (creates Firebase Auth login)" value={form.ownerPassword} onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })} style={inputStyle} />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 700 }}>Confirm Login Password</label>
            <input type="password" placeholder="Re-enter password" value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} style={inputStyle} />
          </div>
        </div>
      )}

      {step === 6 && (
        <div style={{ padding: '14px', background: '#f8fafc', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', display: 'grid', gap: '6px' }}>
          <div><strong>Shop:</strong> {form.name} ({form.city}) — Branch: {form.branchName}</div>
          <div><strong>Owner Provisioned Gmail:</strong> {form.ownerEmail} ({form.ownerName || 'Owner'})</div>
          <div><strong>Primary Category & Type:</strong> {primaryCatObj?.name} → {primaryTypeObj?.name}</div>
          <div><strong>Additional Types:</strong> {resolvedConfig.additionalBusinessTypeIds.length > 0 ? resolvedConfig.additionalBusinessTypeIds.join(', ') : 'None'}</div>
          <div><strong>Enabled POS Modules:</strong> {resolvedConfig.enabledModules.join(', ')}</div>
          <div><strong>Supported Units:</strong> {resolvedConfig.supportedUnits.join(', ')}</div>
          <div><strong>Subscription:</strong> {form.plan} • Net Rs. {Math.max(0, Number(form.pricePkr || 0) - Number(form.discountPkr || 0)).toLocaleString()} • Limits: {form.maxBranches} Branches / {form.maxStaff} Staff / {form.maxDevices} Devices</div>
          <div><strong>Catalogue Scoping:</strong> Scoped to Universal Catalogue v2.0.0 suggestions (templates remain read-only until merchant adds items).</div>
          <div style={{ fontSize: '11px', color: '#64748b' }}>Idempotency Key: {idempotencyKey}</div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '18px' }}>
        <button
          type="button"
          disabled={step === 1}
          onClick={() => setStep((s) => Math.max(1, s - 1))}
          style={{ ...btnSecondary, opacity: step === 1 ? 0.5 : 1 }}
        >
          ← Back
        </button>
        {step < 6 ? (
          <button
            type="button"
            onClick={() => { if (validateStep(step + 1)) setStep((s) => Math.min(6, s + 1)); }}
            style={btnPrimary}
          >
            Next Step →
          </button>
        ) : (
          <button
            type="button"
            disabled={submitting}
            onClick={handleActivate}
            style={{ ...btnPrimary, background: '#10b981' }}
          >
            {submitting ? 'Activating Shop...' : '✓ Confirm & Activate Shop'}
          </button>
        )}
      </div>
    </div>
  );
}

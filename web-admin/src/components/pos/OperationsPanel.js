import { useState, useEffect, useCallback } from 'react';

export default function OperationsPanel({ theme, shop, apiFetch, notify }) {
  const mods = Array.isArray(shop?.enabledModules) ? shop.enabledModules : [];
  const defaultMode = mods.includes('RESTAURANT') && !mods.includes('REPAIR_SHOP') ? 'RESTAURANT_KOT' : 'REPAIR_JOB';
  const [opType, setOpType] = useState(defaultMode);
  const [ops, setOps] = useState([]);
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    title: '',
    customerName: '',
    customerPhone: '',
    amountPkr: '',
    advancePkr: '',
    imeiOrSerial: '',
    faultNotes: '',
    orderType: 'DINE_IN',
    itemsText: ''
  });

  const loadOps = useCallback(async () => {
    setLoading(true);
    try {
      const r = await apiFetch(`/api/merchant/operations?type=${opType}`);
      setOps(r.operations || []);
    } catch {
      setOps([]);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, opType]);

  useEffect(() => {
    loadOps();
  }, [loadOps]);

  const createOp = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/merchant/operations', {
        method: 'POST',
        body: {
          type: opType,
          title: form.title,
          customerName: form.customerName,
          customerPhone: form.customerPhone,
          amountPkr: Number(form.amountPkr || 0),
          advancePkr: Number(form.advancePkr || 0),
          detailsJson:
            opType === 'REPAIR_JOB'
              ? { imeiOrSerial: form.imeiOrSerial, faultNotes: form.faultNotes }
              : { orderType: form.orderType, itemsText: form.itemsText }
        }
      });
      notify(opType === 'REPAIR_JOB' ? 'Repair Job Card created!' : 'Kitchen Order Ticket (KOT) created!', 'success');
      setForm({
        title: '', customerName: '', customerPhone: '', amountPkr: '', advancePkr: '',
        imeiOrSerial: '', faultNotes: '', orderType: 'DINE_IN', itemsText: ''
      });
      await loadOps();
    } catch (err) {
      notify(err.message || 'Failed to save', 'danger');
    }
  };

  const updateStatus = async (id, status) => {
    try {
      await apiFetch('/api/merchant/operations', { method: 'PATCH', body: { id, status } });
      await loadOps();
    } catch (err) {
      notify(err.message || 'Status update failed', 'danger');
    }
  };

  const inputStyle = { padding: 9, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg, color: theme.text, width: '100%', boxSizing: 'border-box' };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => setOpType('REPAIR_JOB')}
          style={{
            padding: '9px 14px', borderRadius: 8, border: `1px solid ${theme.border}`,
            background: opType === 'REPAIR_JOB' ? theme.primary : theme.surface,
            color: opType === 'REPAIR_JOB' ? '#fff' : theme.text, fontWeight: 700, cursor: 'pointer'
          }}
        >
          🛠️ Repair Job Cards
        </button>
        <button
          type="button"
          onClick={() => setOpType('RESTAURANT_KOT')}
          style={{
            padding: '9px 14px', borderRadius: 8, border: `1px solid ${theme.border}`,
            background: opType === 'RESTAURANT_KOT' ? theme.primary : theme.surface,
            color: opType === 'RESTAURANT_KOT' ? '#fff' : theme.text, fontWeight: 700, cursor: 'pointer'
          }}
        >
          🍽️ Restaurant KOT &amp; Tables
        </button>
      </div>

      <div className="dz-two-col-form">
        <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 16 }}>
          <h3 style={{ marginTop: 0 }}>
            {opType === 'REPAIR_JOB' ? 'New Repair Job Card' : 'New Kitchen Order Ticket (KOT)'}
          </h3>
          <form onSubmit={createOp} style={{ display: 'grid', gap: 10 }}>
            <input
              placeholder={opType === 'REPAIR_JOB' ? 'Device Model * (e.g. iPhone 13 Pro)' : 'Table # / Order Ref * (e.g. Table 4 / Takeaway #12)'}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
              style={inputStyle}
            />
            <div className="dz-form-fields-grid">
              <input placeholder="Customer Name" value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} style={inputStyle} />
              <input placeholder="Phone (+92...)" value={form.customerPhone} onChange={(e) => setForm({ ...form, customerPhone: e.target.value })} style={inputStyle} />
              <input type="number" placeholder={opType === 'REPAIR_JOB' ? 'Estimated Charges (PKR)' : 'Order Total (PKR)'} value={form.amountPkr} onChange={(e) => setForm({ ...form, amountPkr: e.target.value })} style={inputStyle} />
              <input type="number" placeholder="Advance Paid (PKR)" value={form.advancePkr} onChange={(e) => setForm({ ...form, advancePkr: e.target.value })} style={inputStyle} />
            </div>

            {opType === 'REPAIR_JOB' ? (
              <>
                <input placeholder="IMEI / Serial Number" value={form.imeiOrSerial} onChange={(e) => setForm({ ...form, imeiOrSerial: e.target.value })} style={inputStyle} />
                <textarea rows={2} placeholder="Fault Notes & Accessories Received..." value={form.faultNotes} onChange={(e) => setForm({ ...form, faultNotes: e.target.value })} style={inputStyle} />
              </>
            ) : (
              <>
                <select value={form.orderType} onChange={(e) => setForm({ ...form, orderType: e.target.value })} style={inputStyle}>
                  <option value="DINE_IN">Dine-In (Table)</option>
                  <option value="TAKEAWAY">Takeaway</option>
                  <option value="DELIVERY">Home Delivery</option>
                </select>
                <textarea rows={2} placeholder="Menu Items & Kitchen Notes (e.g. 2x Zinger Burger, No Mayo)..." value={form.itemsText} onChange={(e) => setForm({ ...form, itemsText: e.target.value })} style={inputStyle} />
              </>
            )}

            <button type="submit" style={{ padding: 11, borderRadius: 8, border: 'none', background: theme.primary, color: '#fff', fontWeight: 800, cursor: 'pointer' }}>
              {opType === 'REPAIR_JOB' ? '+ Create Repair Job Card' : '+ Send KOT to Kitchen'}
            </button>
          </form>
        </div>

        <div style={{ background: theme.surface, border: `1px solid ${theme.border}`, borderRadius: 12, padding: 16 }}>
          <h3 style={{ marginTop: 0 }}>
            {opType === 'REPAIR_JOB' ? `Active Repair Jobs (${ops.length})` : `Active Kitchen KOTs (${ops.length})`}
          </h3>
          {loading ? (
            <p style={{ fontSize: 13, color: theme.muted }}>Loading...</p>
          ) : ops.length === 0 ? (
            <p style={{ fontSize: 13, color: theme.muted }}>No records yet. Create one on the left.</p>
          ) : (
            <div style={{ display: 'grid', gap: 8, maxHeight: 420, overflowY: 'auto' }}>
              {ops.map((op) => {
                const bal = Math.max(0, Number(op.amountPkr || 0) - Number(op.advancePkr || 0));
                return (
                  <div key={op.id} style={{ padding: 10, borderRadius: 8, border: `1px solid ${theme.border}`, background: theme.bg }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong>{op.title}</strong>
                      <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 99, background: theme.surfaceAlt }}>{op.status}</span>
                    </div>
                    <div style={{ fontSize: 12, color: theme.muted, marginTop: 3 }}>
                      {op.customerName || 'Walk-in'} {op.customerPhone ? `(${op.customerPhone})` : ''} • Total: PKR {op.amountPkr} • Balance: PKR {bal}
                    </div>
                    {(op.detailsJson?.faultNotes || op.detailsJson?.itemsText) && (
                      <div style={{ fontSize: 12, marginTop: 4 }}>{op.detailsJson.faultNotes || op.detailsJson.itemsText}</div>
                    )}
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                      {op.status === 'PENDING' && (
                        <button type="button" onClick={() => updateStatus(op.id, 'IN_PROGRESS')} style={{ padding: '4px 9px', borderRadius: 6, border: 'none', background: '#2563EB', color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                          {opType === 'REPAIR_JOB' ? 'Start Repair' : 'Start Cooking'}
                        </button>
                      )}
                      {['PENDING', 'IN_PROGRESS'].includes(op.status) && (
                        <button type="button" onClick={() => updateStatus(op.id, 'READY')} style={{ padding: '4px 9px', borderRadius: 6, border: 'none', background: '#F59E0B', color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                          Mark Ready
                        </button>
                      )}
                      {op.status !== 'COMPLETED' && (
                        <button type="button" onClick={() => updateStatus(op.id, 'COMPLETED')} style={{ padding: '4px 9px', borderRadius: 6, border: 'none', background: '#10B981', color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                          {opType === 'REPAIR_JOB' ? 'Deliver & Complete' : 'Served / Done'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

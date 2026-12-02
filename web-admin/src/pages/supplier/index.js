import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import AuthGate from '../../components/AuthGate';
import { apiFetch } from '../../lib/apiClient';

const fmtRs = (paisa) => `Rs. ${(Number(paisa || 0) / 100).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function SupplierPortal() {
  return (
    <AuthGate requiredRole="supplier" title="DukaanZaar Supplier & Distributor Portal">
      {({ user, signOutUser }) => <SupplierPortalContent user={user} signOutUser={signOutUser} />}
    </AuthGate>
  );
}

function SupplierPortalContent({ user, signOutUser }) {
  const [selectedShop, setSelectedShop] = useState('ALL');
  const [data, setData] = useState(null);
  const [needsReg, setNeedsReg] = useState(false);
  const [regForm, setRegForm] = useState({ name: '', phone: '' });
  const [trackingNotes, setTrackingNotes] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadPortal = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/api/supplier/portal');
      setData(res);
      setNeedsReg(false);
    } catch (err) {
      if (err.data?.needsRegistration) {
        setNeedsReg(true);
      } else {
        setError(err.message || 'Failed to load supplier portal.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const registerSupplier = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/supplier/portal', {
        method: 'POST',
        body: JSON.stringify({ action: 'REGISTER_SUPPLIER', name: regForm.name, phone: regForm.phone })
      });
      setNotice('Supplier profile registered! Linked merchants can now send you Purchase Orders.');
      await loadPortal();
    } catch (err) {
      setError(err.message);
    }
  };

  const runSupplierAction = async (action, payload, msg) => {
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/supplier/portal', {
        method: 'PATCH',
        body: JSON.stringify({ action, data: payload })
      });
      if (msg) setNotice(msg);
      await loadPortal();
    } catch (err) {
      setError(err.message);
    }
  };

  const cardStyle = { background: '#ffffff', padding: '20px', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.06)', marginBottom: '20px' };
  const btnStyle = { backgroundColor: '#0644ce', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontWeight: 700, fontSize: '12px' };

  const filteredPOs = (data?.purchaseOrders || []).filter((po) => selectedShop === 'ALL' || po.tenantId === selectedShop);
  const filteredInvoices = (data?.invoices || []).filter((inv) => selectedShop === 'ALL' || inv.tenantId === selectedShop);
  const filteredPayments = (data?.payments || []).filter((p) => selectedShop === 'ALL' || p.tenantId === selectedShop);

  const exportSupplierCsv = () => {
    const rows = [
      'PO Number,Shop,Total Cost (PKR),Status,Created',
      ...filteredPOs.map((po) => [po.poNumber, po.tenant?.name || po.tenantId, (po.totalCost / 100).toFixed(2), po.status, po.createdAt].join(','))
    ].join('\n');
    const blob = new Blob([rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DukaanZaar_Supplier_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ fontFamily: 'system-ui, -apple-system, sans-serif', backgroundColor: '#f8fafc', minHeight: '100vh', color: '#0f172a' }}>
      {/* Top Bar */}
      <div style={{ backgroundColor: '#0b192c', color: '#fff', padding: '16px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#38bdf8' }}>
            🚚 {data?.supplier?.name || 'DukaanZaar Supplier & Distributor Portal'}
          </h2>
          <p style={{ margin: 0, fontSize: '12px', color: '#94a3b8' }}>
            {user?.email} • Strictly Scoped to Linked Merchant Shops
          </p>
        </div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <Link href="/merchant" style={{ color: '#93c5fd', textDecoration: 'none', fontSize: '13px', fontWeight: 600 }}>🏪 Merchant Panel</Link>
          <button onClick={exportSupplierCsv} style={{ ...btnStyle, backgroundColor: '#10b981' }}>⬇ Export CSV</button>
          <button onClick={() => window.print()} style={{ ...btnStyle, backgroundColor: '#475569' }}>🖨 Export PDF</button>
          <button onClick={loadPortal} style={btnStyle}>Refresh</button>
          <button onClick={signOutUser} style={{ ...btnStyle, backgroundColor: '#ef4444' }}>Sign Out</button>
        </div>
      </div>

      <div style={{ padding: '24px', maxWidth: '1150px', margin: '0 auto' }}>
        {error && <div style={{ padding: '12px', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '8px', marginBottom: '16px' }}>{error}</div>}
        {notice && <div style={{ padding: '12px', background: '#dcfce7', border: '1px solid #86efac', color: '#15803d', borderRadius: '8px', marginBottom: '16px' }}>{notice}</div>}

        {needsReg ? (
          <div style={cardStyle}>
            <h3 style={{ marginTop: 0 }}>Complete Supplier Profile Registration</h3>
            <p style={{ color: '#475569', fontSize: '14px' }}>Register your company profile under <strong>{user?.email}</strong> so merchants can assign Purchase Orders to you.</p>
            <form onSubmit={registerSupplier} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <input placeholder="Supplier / Company Name*" value={regForm.name} onChange={(e) => setRegForm({ ...regForm, name: e.target.value })} required style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1' }} />
              <input placeholder="WhatsApp / Contact Phone" value={regForm.phone} onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })} style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1' }} />
              <button type="submit" style={btnStyle}>Activate Supplier Profile</button>
            </form>
          </div>
        ) : loading && !data ? (
          <div style={cardStyle}>Loading supplier workspace...</div>
        ) : !data ? null : (
          <>
            {/* Shop Filter */}
            <div style={{ ...cardStyle, display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
              <label style={{ fontWeight: 700, fontSize: '14px' }}>
                Linked Shop Filter:{' '}
                <select value={selectedShop} onChange={(e) => setSelectedShop(e.target.value)} style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                  <option value="ALL">All Linked Shops ({data.shops.length})</option>
                  {data.shops.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.city || 'PK'})</option>
                  ))}
                </select>
              </label>
            </div>

            {/* KPIs */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '20px' }}>
              <div style={{ ...cardStyle, borderLeft: '5px solid #0644ce', marginBottom: 0 }}>
                <div style={{ fontSize: '12px', color: '#64748b' }}>Total Goods Delivered</div>
                <div style={{ fontSize: '24px', fontWeight: 800, color: '#0644ce' }}>{fmtRs(data.kpis?.totalSupplied)}</div>
              </div>
              <div style={{ ...cardStyle, borderLeft: '5px solid #ef4444', marginBottom: 0 }}>
                <div style={{ fontSize: '12px', color: '#64748b' }}>Outstanding Receivables</div>
                <div style={{ fontSize: '24px', fontWeight: 800, color: '#dc2626' }}>{fmtRs(data.kpis?.outstandingReceivables)}</div>
              </div>
              <div style={{ ...cardStyle, borderLeft: '5px solid #f59e0b', marginBottom: 0 }}>
                <div style={{ fontSize: '12px', color: '#64748b' }}>Pending Purchase Orders</div>
                <div style={{ fontSize: '24px', fontWeight: 800, color: '#d97706' }}>{data.kpis?.pendingOrders || 0}</div>
              </div>
              <div style={{ ...cardStyle, borderLeft: '5px solid #10b981', marginBottom: 0 }}>
                <div style={{ fontSize: '12px', color: '#64748b' }}>Linked Merchant Shops</div>
                <div style={{ fontSize: '24px', fontWeight: 800, color: '#059669' }}>{data.kpis?.linkedShops || 0}</div>
              </div>
            </div>

            {/* Purchase Orders & Delivery Tracking */}
            <div style={cardStyle}>
              <h3 style={{ marginTop: 0 }}>📦 Purchase Orders & Delivery Tracking</h3>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: '#f1f5f9', textAlign: 'left' }}>
                    <th style={{ padding: '10px' }}>PO #</th>
                    <th>Merchant Shop</th>
                    <th>Items</th>
                    <th>Total Cost</th>
                    <th>Status & Tracking</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPOs.map((po) => (
                    <tr key={po.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ padding: '10px', fontWeight: 700 }}>{po.poNumber}</td>
                      <td>{po.tenant?.name || po.tenantId}</td>
                      <td>{(po.items || []).map((i) => `${i.itemName} x ${i.quantity}`).join(', ')}</td>
                      <td style={{ fontWeight: 700 }}>{fmtRs(po.totalCost)}</td>
                      <td>
                        <strong>{po.status}</strong>
                        {po.trackingNote && <div style={{ fontSize: '11px', color: '#475569' }}>{po.trackingNote}</div>}
                      </td>
                      <td style={{ padding: '8px 0' }}>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                          {(po.status === 'PENDING' || po.status === 'SUBMITTED') && (
                            <>
                              <button onClick={() => runSupplierAction('UPDATE_PO_STATUS', { purchaseOrderId: po.id, status: 'ACCEPTED' }, `Accepted ${po.poNumber}`)} style={{ ...btnStyle, backgroundColor: '#10b981' }}>Accept</button>
                              <button onClick={() => runSupplierAction('UPDATE_PO_STATUS', { purchaseOrderId: po.id, status: 'REJECTED' }, `Rejected ${po.poNumber}`)} style={{ ...btnStyle, backgroundColor: '#ef4444' }}>Reject</button>
                            </>
                          )}
                          {['ACCEPTED', 'PROCESSING', 'DISPATCHED', 'IN_TRANSIT'].includes(po.status) && (
                            <input
                              placeholder="Courier / Vehicle note"
                              value={trackingNotes[po.id] || ''}
                              onChange={(e) => setTrackingNotes({ ...trackingNotes, [po.id]: e.target.value })}
                              style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                            />
                          )}
                          {po.status === 'ACCEPTED' && (
                            <button onClick={() => runSupplierAction('UPDATE_PO_STATUS', { purchaseOrderId: po.id, status: 'PROCESSING', trackingNote: trackingNotes[po.id] || 'Preparing order' }, `Preparing ${po.poNumber}`)} style={{ ...btnStyle, backgroundColor: '#f59e0b' }}>Prepare</button>
                          )}
                          {(po.status === 'ACCEPTED' || po.status === 'PROCESSING') && (
                            <button onClick={() => runSupplierAction('UPDATE_PO_STATUS', { purchaseOrderId: po.id, status: 'DISPATCHED', trackingNote: trackingNotes[po.id] || 'Dispatched' }, `Dispatched ${po.poNumber}`)} style={{ ...btnStyle, backgroundColor: '#0284c7' }}>Dispatch</button>
                          )}
                          {(po.status === 'DISPATCHED' || po.status === 'IN_TRANSIT' || po.status === 'PARTIALLY_DELIVERED') && (
                            <button onClick={() => runSupplierAction('UPDATE_PO_STATUS', { purchaseOrderId: po.id, status: 'DELIVERED', trackingNote: trackingNotes[po.id] || 'Delivered to shop' }, `Marked ${po.poNumber} delivered & invoiced`)} style={{ ...btnStyle, backgroundColor: '#059669' }}>Mark Delivered</button>
                          )}
                          {po.status === 'DELIVERED' && (
                            <button onClick={() => runSupplierAction('UPDATE_PO_STATUS', { purchaseOrderId: po.id, status: 'COMPLETED' }, `Completed ${po.poNumber}`)} style={{ ...btnStyle, backgroundColor: '#334155' }}>Complete</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredPOs.length === 0 && <tr><td colSpan={6} style={{ padding: '12px', color: '#64748b' }}>No purchase orders assigned yet.</td></tr>}
                </tbody>
              </table>
            </div>

            {/* Invoices */}
            <div style={cardStyle}>
              <h3 style={{ marginTop: 0 }}>🧾 Supplier Invoices</h3>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead><tr style={{ background: '#f1f5f9', textAlign: 'left' }}><th style={{ padding: '10px' }}>Invoice #</th><th>Shop</th><th>Total</th><th>Paid</th><th>Status</th></tr></thead>
                <tbody>
                  {filteredInvoices.map((inv) => (
                    <tr key={inv.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ padding: '10px', fontWeight: 700 }}>{inv.invoiceNo}</td>
                      <td>{inv.tenant?.name}</td>
                      <td>{fmtRs(inv.totalAmount)}</td>
                      <td>{fmtRs(inv.paidAmount)}</td>
                      <td style={{ fontWeight: 700 }}>{inv.status}</td>
                    </tr>
                  ))}
                  {filteredInvoices.length === 0 && <tr><td colSpan={5} style={{ padding: '12px', color: '#64748b' }}>No invoices yet.</td></tr>}
                </tbody>
              </table>
            </div>

            {/* Payments Reconciliation */}
            <div style={cardStyle}>
              <h3 style={{ marginTop: 0 }}>💳 Payment Reconciliation</h3>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead><tr style={{ background: '#f1f5f9', textAlign: 'left' }}><th style={{ padding: '10px' }}>Shop</th><th>Method</th><th>Reference</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {filteredPayments.map((p) => (
                    <tr key={p.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ padding: '10px' }}>{p.tenant?.name}</td>
                      <td>{p.method}</td>
                      <td>{p.reference || '—'}</td>
                      <td style={{ fontWeight: 700 }}>{fmtRs(p.amount)}</td>
                      <td style={{ color: p.reconciled ? '#059669' : '#d97706', fontWeight: 700 }}>{p.reconciled ? 'RECONCILED' : 'UNRECONCILED'}</td>
                      <td>
                        {!p.reconciled && (
                          <button onClick={() => runSupplierAction('RECONCILE_PAYMENT', { paymentId: p.id }, 'Payment marked reconciled.')} style={btnStyle}>Reconcile</button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredPayments.length === 0 && <tr><td colSpan={6} style={{ padding: '12px', color: '#64748b' }}>No payments recorded yet.</td></tr>}
                </tbody>
              </table>
            </div>

            {/* Notifications */}
            <div style={cardStyle}>
              <h3 style={{ marginTop: 0 }}>🔔 Notifications ({data.notifications.filter((n) => !n.read).length} Unread)</h3>
              {data.notifications.map((n) => (
                <div key={n.id} style={{ padding: '10px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: n.read ? '#fff' : '#eff6ff' }}>
                  <div>
                    <strong>{n.title}</strong>
                    <div style={{ fontSize: '12px', color: '#475569' }}>{n.message}</div>
                  </div>
                  {!n.read && (
                    <button onClick={() => runSupplierAction('MARK_NOTIFICATION_READ', { notificationId: n.id })} style={{ ...btnStyle, padding: '4px 10px', fontSize: '11px' }}>Mark Read</button>
                  )}
                </div>
              ))}
              {data.notifications.length === 0 && <div style={{ color: '#64748b', fontSize: '13px' }}>No notifications.</div>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import AuthGate from '../../components/AuthGate';
import { apiFetch } from '../../lib/apiClient';

const fmtRs = (paisa) => `Rs. ${(Number(paisa || 0) / 100).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function MerchantDashboard() {
  return (
    <AuthGate requiredRole="merchant" title="DukaanZaar Merchant Panel">
      {({ user, signOutUser }) => <MerchantDashboardContent user={user} signOutUser={signOutUser} />}
    </AuthGate>
  );
}

function MerchantDashboardContent({ user, signOutUser }) {
  const [tab, setTab] = useState('overview');
  const [branchId, setBranchId] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [pageNum, setPageNum] = useState(1);
  const pageSize = 20;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Form states
  const [newBranch, setNewBranch] = useState({ name: '', address: '', phone: '' });
  const [newProduct, setNewProduct] = useState({ name: '', category: '', variantName: '', skuBarcode: '', price: '', cost: '', quantity: '', basis: '1' });
  const [newExpense, setNewExpense] = useState({ category: 'Rent / Utilities', amount: '', reference: '' });
  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '', creditLimit: '', balance: '', dueDate: '' });
  const [newSupplier, setNewSupplier] = useState({ name: '', email: '', phone: '' });
  const [newPo, setNewPo] = useState({ supplierId: '', itemName: '', quantity: '10', unitCost: '' });
  const [newStaff, setNewStaff] = useState({ name: '', email: '', phone: '', role: 'CASHIER', pin: '' });
  const [newReturn, setNewReturn] = useState({ saleId: '', totalRefund: '', reason: '' });

  // WhatsApp QR Code state
  const [waQrDataUrl, setWaQrDataUrl] = useState(null);
  const [waStatus, setWaStatus] = useState('DISCONNECTED');
  const [waPhone, setWaPhone] = useState(null);
  const [waLoading, setWaLoading] = useState(false);

  const loadWhatsAppQr = async () => {
    if (!data?.tenant?.id) return;
    setWaLoading(true);
    try {
      const res = await apiFetch(`/api/whatsapp/qr?tenantId=${data.tenant.id}`, { method: 'POST' });
      setWaStatus(res.status || 'DISCONNECTED');
      setWaQrDataUrl(res.qrDataUrl || null);
      setWaPhone(res.connectedPhone || null);
    } catch (err) {
      setWaStatus('DISCONNECTED');
    } finally {
      setWaLoading(false);
    }
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (branchId && branchId !== 'ALL') qs.set('branchId', branchId);
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      const res = await apiFetch(`/api/merchant/overview?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load merchant data.');
    } finally {
      setLoading(false);
    }
  }, [branchId, fromDate, toDate]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const runAction = async (action, payload, successMsg) => {
    setNotice('');
    setError('');
    try {
      await apiFetch('/api/merchant/actions', {
        method: 'POST',
        body: JSON.stringify({ action, data: payload })
      });
      if (successMsg) setNotice(successMsg);
      await loadOverview();
    } catch (err) {
      setError(err.message || 'Operation failed');
    }
  };

  const triggerUdhaarReminder = async (cust) => {
    setNotice('');
    setError('');
    try {
      const resp = await apiFetch('/api/whatsapp/scheduler', {
        method: 'POST',
        body: JSON.stringify({
          jobType: 'CUSTOMER_UDHAAR_REMINDER',
          tenantId: data.tenant.id,
          recipient: cust.phone,
          customerName: cust.name,
          amountDue: cust.balance,
          dueDate: cust.dueDate || 'current',
          optInStatus: cust.optInWhatsapp,
          shopName: data.tenant.name
        })
      });
      if (resp.waUrl) {
        window.open(resp.waUrl, '_blank');
        setNotice(`Direct WhatsApp link opened for ${cust.name}.`);
      } else {
        setNotice(`WhatsApp (${resp.provider || resp.status}): ${resp.status} -> ${cust.name}`);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const exportCsv = () => {
    if (!data?.sales) return;
    const rows = [
      'Sale ID,Local Receipt #,Total (PKR),Cost (PKR),Branch,Status,Created',
      ...data.sales.map((s) =>
        [s.id, s.localSaleId || '', (s.total / 100).toFixed(2), (s.cost / 100).toFixed(2), s.branch?.name || 'Main', s.status, s.createdAt].join(',')
      )
    ].join('\n');
    const blob = new Blob([rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DukaanZaar_Merchant_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => {
    window.print();
  };

  const cardStyle = { background: '#fff', padding: '16px', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.04)' };
  const inputStyle = { padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' };
  const btnPrimary = { backgroundColor: '#0644ce', color: '#fff', border: 'none', padding: '8px 14px', borderRadius: '6px', cursor: 'pointer', fontWeight: 700, fontSize: '13px' };

  return (
    <div style={{ fontFamily: 'system-ui, -apple-system, sans-serif', background: '#f8fafc', minHeight: '100vh', color: '#0f172a' }}>
      {/* Top Bar */}
      <div style={{ background: '#0b192c', color: '#fff', padding: '14px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: '18px', color: '#38bdf8' }}>
            {data?.tenant?.name || 'DukaanZaar Merchant Portal'}
          </div>
          <div style={{ fontSize: '12px', color: '#94a3b8' }}>
            {user?.email} • Role: {data?.userRole || 'MERCHANT'} • Plan: {data?.tenant?.plan || '—'} ({data?.tenant?.status || '—'})
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <Link href="/supplier" style={{ color: '#93c5fd', textDecoration: 'none', fontSize: '13px', fontWeight: 600 }}>🚚 Supplier Portal</Link>
          <button onClick={exportCsv} style={{ ...btnPrimary, backgroundColor: '#10b981' }}>⬇ Export CSV</button>
          <button onClick={exportPdf} style={{ ...btnPrimary, backgroundColor: '#475569' }}>🖨 Export PDF</button>
          <button onClick={signOutUser} style={{ ...btnPrimary, backgroundColor: '#ef4444' }}>Sign Out</button>
        </div>
      </div>

      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '20px' }}>
        {/* Filter Bar */}
        <div style={{ ...cardStyle, display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '16px' }}>
          <label style={{ fontSize: '13px', fontWeight: 700 }}>
            Branch:{' '}
            <select value={branchId} onChange={(e) => setBranchId(e.target.value)} style={inputStyle}>
              <option value="ALL">All Branches</option>
              {(data?.branches || []).map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </label>
          <label style={{ fontSize: '13px', fontWeight: 700 }}>
            From: <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} style={inputStyle} />
          </label>
          <label style={{ fontSize: '13px', fontWeight: 700 }}>
            To: <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} style={inputStyle} />
          </label>
          <input
            type="text"
            placeholder="Search sales / products / customers..."
            value={searchTerm}
            onChange={(e) => { setSearchTerm(e.target.value); setPageNum(1); }}
            style={{ ...inputStyle, minWidth: '210px' }}
          />
          <button onClick={loadOverview} style={btnPrimary}>Refresh Live Data</button>
        </div>

        {/* Navigation Tabs */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '18px' }}>
          {[
            ['overview', '📊 Overview & Profit'],
            ['sales', '🧾 Sales, Returns & Payments'],
            ['inventory', '📦 Inventory & Branches'],
            ['expenses', '💸 Expenses'],
            ['udhaar', '📒 Customer Udhaar'],
            ['suppliers', '🚚 Suppliers & POs'],
            ['staff', '👥 Staff & Subscription']
          ].map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '13px',
                background: tab === id ? '#0644ce' : '#fff',
                color: tab === id ? '#fff' : '#334155'
              }}
            >
              {label}
            </button>
          ))}
          <Link
            href="/pos"
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              background: '#16a34a',
              color: '#fff',
              textDecoration: 'none',
              fontWeight: 800,
              fontSize: '13px',
              display: 'inline-flex',
              alignItems: 'center'
            }}
          >
            🖥️ Open Desktop Web POS ↗
          </Link>
        </div>

        {error && <div style={{ padding: '12px', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '8px', marginBottom: '14px' }}>{error}</div>}
        {notice && <div style={{ padding: '12px', background: '#dcfce7', border: '1px solid #86efac', color: '#15803d', borderRadius: '8px', marginBottom: '14px' }}>{notice}</div>}

        {loading && !data ? (
          <div style={cardStyle}>Loading real-time tenant data from database...</div>
        ) : !data ? null : (
          <>
            {tab === 'overview' && (
              <div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px', marginBottom: '20px' }}>
                  <div style={{ ...cardStyle, borderLeft: '4px solid #0644ce' }}><div style={{ fontSize: '12px', color: '#64748b' }}>Net Sales</div><div style={{ fontSize: '22px', fontWeight: 800 }}>{fmtRs(data.kpis.netSales)}</div></div>
                  <div style={{ ...cardStyle, borderLeft: '4px solid #10b981' }}><div style={{ fontSize: '12px', color: '#64748b' }}>Gross Profit</div><div style={{ fontSize: '22px', fontWeight: 800, color: '#059669' }}>{fmtRs(data.kpis.grossProfit)}</div></div>
                  <div style={{ ...cardStyle, borderLeft: '4px solid #f59e0b' }}><div style={{ fontSize: '12px', color: '#64748b' }}>Total Expenses</div><div style={{ fontSize: '22px', fontWeight: 800, color: '#d97706' }}>{fmtRs(data.kpis.expensesTotal)}</div></div>
                  <div style={{ ...cardStyle, borderLeft: '4px solid #6366f1' }}><div style={{ fontSize: '12px', color: '#64748b' }}>Net Profit</div><div style={{ fontSize: '22px', fontWeight: 800, color: '#4f46e5' }}>{fmtRs(data.kpis.netProfit)}</div></div>
                  <div style={{ ...cardStyle, borderLeft: '4px solid #ef4444' }}><div style={{ fontSize: '12px', color: '#64748b' }}>Customer Udhaar Due</div><div style={{ fontSize: '22px', fontWeight: 800, color: '#dc2626' }}>{fmtRs(data.kpis.totalUdhaarOutstanding)}</div></div>
                  <div style={{ ...cardStyle, borderLeft: '4px solid #0ea5e9' }}><div style={{ fontSize: '12px', color: '#64748b' }}>Supplier Payables</div><div style={{ fontSize: '22px', fontWeight: 800, color: '#0284c7' }}>{fmtRs((data.invoices || []).reduce((s, inv) => s + Math.max(0, inv.totalAmount - inv.paidAmount), 0))}</div></div>
                </div>

                <div style={{ ...cardStyle, marginBottom: '16px' }}>
                  <h3 style={{ marginTop: 0 }}>Payment Method Breakdown (Cash / EasyPaisa / JazzCash / Udhaar)</h3>
                  <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
                    {Object.entries(data.kpis.tenderBreakdown).map(([method, amt]) => (
                      <div key={method} style={{ padding: '10px 16px', background: '#f1f5f9', borderRadius: '8px' }}>
                        <strong>{method}:</strong> {fmtRs(amt)}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'sales' && (
              <div style={{ display: 'grid', gap: '18px' }}>
                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Sales Ledger ({data.sales.length})</h3>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                    <thead><tr style={{ background: '#f1f5f9', textAlign: 'left' }}><th style={{ padding: '8px' }}>Sale ID</th><th>Branch</th><th>Total</th><th>Cost</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                      {data.sales
                        .filter((s) => !searchTerm || String(s.localSaleId || s.id).toLowerCase().includes(searchTerm.toLowerCase()) || (s.branch?.name || '').toLowerCase().includes(searchTerm.toLowerCase()))
                        .slice((pageNum - 1) * pageSize, pageNum * pageSize)
                        .map((s) => (
                        <tr key={s.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                          <td style={{ padding: '8px' }}>{s.localSaleId ? `#${s.localSaleId}` : s.id.slice(0, 8)}</td>
                          <td>{s.branch?.name || 'Main'}</td>
                          <td>{fmtRs(s.total)}</td>
                          <td>{fmtRs(s.cost)}</td>
                          <td>{s.revoked ? 'REVOKED' : s.status}</td>
                          <td>
                            {!s.revoked && (
                              <button onClick={() => runAction('REVOKE_RECEIPT', { saleId: s.id }, 'Receipt revoked.')} style={{ ...btnPrimary, backgroundColor: '#ef4444', padding: '4px 10px', fontSize: '11px' }}>Revoke Link</button>
                            )}
                          </td>
                        </tr>
                      ))}
                      {data.sales.length === 0 && <tr><td colSpan={6} style={{ padding: '12px', color: '#64748b' }}>No sales synced for the selected period.</td></tr>}
                    </tbody>
                  </table>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px', fontSize: '12px' }}>
                    <span>Page {pageNum}</span>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button disabled={pageNum <= 1} onClick={() => setPageNum((p) => Math.max(1, p - 1))} style={btnPrimary}>Prev</button>
                      <button disabled={pageNum * pageSize >= data.sales.length} onClick={() => setPageNum((p) => p + 1)} style={btnPrimary}>Next</button>
                    </div>
                  </div>
                </div>

                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>EasyPaisa / JazzCash / Cash Payment Reconciliation</h3>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                    <thead><tr style={{ background: '#f1f5f9', textAlign: 'left' }}><th style={{ padding: '8px' }}>Method</th><th>Reference</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                      {data.tenders.map((t) => (
                        <tr key={t.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                          <td style={{ padding: '8px', fontWeight: 700 }}>{t.method}</td>
                          <td>{t.reference || '—'}</td>
                          <td>{fmtRs(t.amount)}</td>
                          <td style={{ color: t.reconciled ? '#059669' : '#d97706', fontWeight: 700 }}>{t.reconciled ? 'RECONCILED' : 'PENDING'}</td>
                          <td>
                            {!t.reconciled && (
                              <button onClick={() => runAction('RECONCILE_TENDER', { tenderId: t.id }, 'Payment reconciled.')} style={{ ...btnPrimary, padding: '4px 10px', fontSize: '11px' }}>Mark Reconciled</button>
                            )}
                          </td>
                        </tr>
                      ))}
                      {data.tenders.length === 0 && <tr><td colSpan={5} style={{ padding: '12px', color: '#64748b' }}>No payment transactions recorded.</td></tr>}
                    </tbody>
                  </table>
                </div>

                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Record Return / Refund</h3>
                  <form onSubmit={(e) => { e.preventDefault(); runAction('RECORD_RETURN', { saleId: newReturn.saleId, totalRefund: Math.round(Number(newReturn.totalRefund) * 100), reason: newReturn.reason }, 'Return recorded.'); setNewReturn({ saleId: '', totalRefund: '', reason: '' }); }} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <select value={newReturn.saleId} onChange={(e) => setNewReturn({ ...newReturn, saleId: e.target.value })} required style={inputStyle}>
                      <option value="">Select Sale</option>
                      {data.sales.map((s) => <option key={s.id} value={s.id}>{s.localSaleId ? `#${s.localSaleId}` : s.id.slice(0, 8)} ({fmtRs(s.total)})</option>)}
                    </select>
                    <input type="number" step="0.01" placeholder="Refund (PKR)" value={newReturn.totalRefund} onChange={(e) => setNewReturn({ ...newReturn, totalRefund: e.target.value })} required style={inputStyle} />
                    <input type="text" placeholder="Return Reason" value={newReturn.reason} onChange={(e) => setNewReturn({ ...newReturn, reason: e.target.value })} required style={inputStyle} />
                    <button type="submit" style={btnPrimary}>Record Refund</button>
                  </form>
                </div>
              </div>
            )}

            {tab === 'inventory' && (
              <div style={{ display: 'grid', gap: '18px' }}>
                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Add Product to Catalog</h3>
                  <form onSubmit={(e) => { e.preventDefault(); runAction('UPSERT_PRODUCT', { ...newProduct, price: Math.round(Number(newProduct.price) * 100), cost: Math.round(Number(newProduct.cost) * 100), quantity: Number(newProduct.quantity), basis: Number(newProduct.basis) }, 'Product saved.'); setNewProduct({ name: '', category: '', variantName: '', skuBarcode: '', price: '', cost: '', quantity: '', basis: '1' }); }} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <input placeholder="Product Name*" value={newProduct.name} onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })} required style={inputStyle} />
                    <input placeholder="Category" value={newProduct.category} onChange={(e) => setNewProduct({ ...newProduct, category: e.target.value })} style={inputStyle} />
                    <input placeholder="Variant (e.g. 1m)" value={newProduct.variantName} onChange={(e) => setNewProduct({ ...newProduct, variantName: e.target.value })} style={inputStyle} />
                    <input placeholder="SKU / Barcode" value={newProduct.skuBarcode} onChange={(e) => setNewProduct({ ...newProduct, skuBarcode: e.target.value })} style={inputStyle} />
                    <input type="number" step="0.01" placeholder="Price (PKR)*" value={newProduct.price} onChange={(e) => setNewProduct({ ...newProduct, price: e.target.value })} required style={inputStyle} />
                    <input type="number" step="0.01" placeholder="Cost (PKR)*" value={newProduct.cost} onChange={(e) => setNewProduct({ ...newProduct, cost: e.target.value })} required style={inputStyle} />
                    <input type="number" placeholder="Qty*" value={newProduct.quantity} onChange={(e) => setNewProduct({ ...newProduct, quantity: e.target.value })} required style={inputStyle} />
                    <select value={newProduct.basis} onChange={(e) => setNewProduct({ ...newProduct, basis: e.target.value })} style={inputStyle}>
                      <option value="1">Pieces</option>
                      <option value="1000">Grams / Kg</option>
                    </select>
                    <button type="submit" style={btnPrimary}>Save Product</button>
                  </form>
                </div>

                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Inventory ({data.products.length}) • Low Stock Alerts: {data.kpis.lowStockCount}</h3>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                    <thead><tr style={{ background: '#f1f5f9', textAlign: 'left' }}><th style={{ padding: '8px' }}>Product</th><th>Category</th><th>SKU</th><th>Price</th><th>Cost</th><th>Stock</th></tr></thead>
                    <tbody>
                      {data.products.flatMap((p) =>
                        p.variants.map((v) => (
                          <tr key={v.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                            <td style={{ padding: '8px', fontWeight: 700 }}>{p.name} {v.name ? `(${v.name})` : ''}</td>
                            <td>{p.category || '—'}</td>
                            <td>{v.skuBarcode || '—'}</td>
                            <td>{fmtRs(v.price)}</td>
                            <td>{fmtRs(v.cost)}</td>
                            <td style={{ color: v.quantity <= 5 ? '#dc2626' : '#0f172a', fontWeight: 700 }}>{v.quantity} {v.basis === 1000 ? 'g' : 'pcs'}</td>
                          </tr>
                        ))
                      )}
                      {data.products.length === 0 && <tr><td colSpan={6} style={{ padding: '12px', color: '#64748b' }}>No products yet.</td></tr>}
                    </tbody>
                  </table>
                </div>

                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Branches ({data.branches.length} / Max {data.tenant?.maxBranches})</h3>
                  <form onSubmit={(e) => { e.preventDefault(); runAction('ADD_BRANCH', newBranch, 'Branch created.'); setNewBranch({ name: '', address: '', phone: '' }); }} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                    <input placeholder="Branch Name*" value={newBranch.name} onChange={(e) => setNewBranch({ ...newBranch, name: e.target.value })} required style={inputStyle} />
                    <input placeholder="Address" value={newBranch.address} onChange={(e) => setNewBranch({ ...newBranch, address: e.target.value })} style={inputStyle} />
                    <input placeholder="Phone" value={newBranch.phone} onChange={(e) => setNewBranch({ ...newBranch, phone: e.target.value })} style={inputStyle} />
                    <button type="submit" style={btnPrimary}>Add Branch</button>
                  </form>
                  {data.branches.map((b) => <div key={b.id} style={{ padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}><strong>{b.name}</strong> — {b.address || 'No address'}</div>)}
                </div>
              </div>
            )}

            {tab === 'expenses' && (
              <div style={cardStyle}>
                <h3 style={{ marginTop: 0 }}>Expenses</h3>
                <form onSubmit={(e) => { e.preventDefault(); runAction('ADD_EXPENSE', { ...newExpense, amount: Math.round(Number(newExpense.amount) * 100), branchId: branchId !== 'ALL' ? branchId : null }, 'Expense recorded.'); setNewExpense({ category: 'Rent / Utilities', amount: '', reference: '' }); }} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
                  <input placeholder="Category" value={newExpense.category} onChange={(e) => setNewExpense({ ...newExpense, category: e.target.value })} required style={inputStyle} />
                  <input type="number" step="0.01" placeholder="Amount (PKR)" value={newExpense.amount} onChange={(e) => setNewExpense({ ...newExpense, amount: e.target.value })} required style={inputStyle} />
                  <input placeholder="Reference / Note" value={newExpense.reference} onChange={(e) => setNewExpense({ ...newExpense, reference: e.target.value })} style={inputStyle} />
                  <button type="submit" style={btnPrimary}>Add Expense</button>
                </form>
                {data.expenses.map((ex) => (
                  <div key={ex.id} style={{ padding: '8px 0', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between' }}>
                    <span><strong>{ex.category}</strong> — {ex.reference || '—'}</span>
                    <span style={{ fontWeight: 700, color: '#dc2626' }}>{fmtRs(ex.amount)}</span>
                  </div>
                ))}
              </div>
            )}

            {tab === 'udhaar' && (
              <div style={{ display: 'grid', gap: '18px' }}>
                <div style={{ ...cardStyle, background: '#f8fafc', border: '1px solid #cbd5e1' }}>
                  <h3 style={{ marginTop: 0, color: '#0f172a' }}>📱 Connect Shop WhatsApp via QR Code (No Meta Account Required)</h3>
                  <p style={{ fontSize: '13px', color: '#475569', marginBottom: '12px' }}>
                    Meta Developer Account ki zaroorat nahi hai. Niche button dabayein, QR code scan karein aur apni dukaan ka WhatsApp AI Agent connect karein.
                  </p>
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <button onClick={loadWhatsAppQr} disabled={waLoading} style={{ ...btnPrimary, backgroundColor: '#25D366' }}>
                      {waLoading ? 'Generating QR Code...' : '⚡ Generate / Refresh WhatsApp QR Code'}
                    </button>
                    {waStatus === 'CONNECTED' && (
                      <span style={{ color: '#059669', fontWeight: 700, fontSize: '13px' }}>
                        ✅ Connected: +{waPhone || 'Shop WhatsApp'}
                      </span>
                    )}
                  </div>
                  {waQrDataUrl && (
                    <div style={{ marginTop: '14px', padding: '12px', background: '#ffffff', borderRadius: '8px', display: 'inline-block', border: '1px solid #cbd5e1' }}>
                      <img src={waQrDataUrl} alt="WhatsApp QR Code" style={{ width: '220px', height: '220px', display: 'block' }} />
                      <p style={{ margin: '8px 0 0 0', fontSize: '12px', color: '#334155', textAlign: 'center', fontWeight: 600 }}>
                        Open WhatsApp -&gt; Linked Devices -&gt; Scan QR
                      </p>
                    </div>
                  )}
                </div>

                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Customer Udhaar & WhatsApp Reminders</h3>
                <form onSubmit={(e) => { e.preventDefault(); runAction('ADD_CUSTOMER', { ...newCustomer, creditLimit: Math.round(Number(newCustomer.creditLimit || 0) * 100), balance: Math.round(Number(newCustomer.balance || 0) * 100) }, 'Customer added.'); setNewCustomer({ name: '', phone: '', creditLimit: '', balance: '', dueDate: '' }); }} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }}>
                  <input placeholder="Customer Name*" value={newCustomer.name} onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })} required style={inputStyle} />
                  <input placeholder="WhatsApp Phone" value={newCustomer.phone} onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })} style={inputStyle} />
                  <input type="number" step="0.01" placeholder="Opening Balance (PKR)" value={newCustomer.balance} onChange={(e) => setNewCustomer({ ...newCustomer, balance: e.target.value })} style={inputStyle} />
                  <input type="date" value={newCustomer.dueDate} onChange={(e) => setNewCustomer({ ...newCustomer, dueDate: e.target.value })} style={inputStyle} />
                  <button type="submit" style={btnPrimary}>Add Customer</button>
                </form>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <thead><tr style={{ background: '#f1f5f9', textAlign: 'left' }}><th style={{ padding: '8px' }}>Customer</th><th>Phone</th><th>Balance</th><th>Due Date</th><th>Actions</th></tr></thead>
                  <tbody>
                    {data.customers.map((c) => (
                      <tr key={c.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={{ padding: '8px', fontWeight: 700 }}>{c.name}</td>
                        <td>{c.phone || '—'}</td>
                        <td style={{ color: c.balance > 0 ? '#dc2626' : '#059669', fontWeight: 700 }}>{fmtRs(c.balance)}</td>
                        <td>{c.dueDate || '—'}</td>
                        <td style={{ display: 'flex', gap: '6px', padding: '6px 0' }}>
                          {c.balance > 0 && <button onClick={() => runAction('COLLECT_UDHAAR', { customerId: c.id, amount: c.balance }, `Collected full Udhaar from ${c.name}.`)} style={{ ...btnPrimary, padding: '4px 10px', fontSize: '11px' }}>Mark Settled</button>}
                          {c.balance > 0 && c.phone && <button onClick={() => triggerUdhaarReminder(c)} style={{ ...btnPrimary, backgroundColor: '#25D366', padding: '4px 10px', fontSize: '11px' }}>WhatsApp Reminder</button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </div>
            )}

            {tab === 'suppliers' && (
              <div style={{ display: 'grid', gap: '18px' }}>
                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Link / Create Shop Supplier</h3>
                  <form onSubmit={(e) => { e.preventDefault(); runAction('CREATE_SUPPLIER', newSupplier, 'Supplier linked.'); setNewSupplier({ name: '', email: '', phone: '' }); }} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <input placeholder="Supplier Name*" value={newSupplier.name} onChange={(e) => setNewSupplier({ ...newSupplier, name: e.target.value })} required style={inputStyle} />
                    <input type="email" placeholder="Supplier Login Email*" value={newSupplier.email} onChange={(e) => setNewSupplier({ ...newSupplier, email: e.target.value })} required style={inputStyle} />
                    <input placeholder="Phone" value={newSupplier.phone} onChange={(e) => setNewSupplier({ ...newSupplier, phone: e.target.value })} style={inputStyle} />
                    <button type="submit" style={btnPrimary}>Link Supplier</button>
                  </form>
                </div>

                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Create Purchase Order</h3>
                  <form onSubmit={(e) => { e.preventDefault(); runAction('CREATE_PO', { supplierId: newPo.supplierId, items: [{ itemName: newPo.itemName, quantity: Number(newPo.quantity), unitCost: Math.round(Number(newPo.unitCost) * 100) }] }, 'Purchase order sent to supplier.'); setNewPo({ supplierId: '', itemName: '', quantity: '10', unitCost: '' }); }} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <select value={newPo.supplierId} onChange={(e) => setNewPo({ ...newPo, supplierId: e.target.value })} required style={inputStyle}>
                      <option value="">Select Supplier</option>
                      {data.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.email})</option>)}
                    </select>
                    <input placeholder="Item Name*" value={newPo.itemName} onChange={(e) => setNewPo({ ...newPo, itemName: e.target.value })} required style={inputStyle} />
                    <input type="number" placeholder="Qty*" value={newPo.quantity} onChange={(e) => setNewPo({ ...newPo, quantity: e.target.value })} required style={inputStyle} />
                    <input type="number" step="0.01" placeholder="Unit Cost (PKR)*" value={newPo.unitCost} onChange={(e) => setNewPo({ ...newPo, unitCost: e.target.value })} required style={inputStyle} />
                    <button type="submit" style={btnPrimary}>Send PO</button>
                  </form>
                </div>

                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Purchase Orders ({data.purchaseOrders.length})</h3>
                  {data.purchaseOrders.map((po) => (
                    <div key={po.id} style={{ padding: '10px 0', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div><strong>{po.poNumber}</strong> — {po.supplier?.name} • {fmtRs(po.totalCost)} • <strong>{po.status}</strong></div>
                      {po.status !== 'DELIVERED' && po.status !== 'REJECTED' && (
                        <button onClick={() => runAction('RECEIVE_PO', { purchaseOrderId: po.id }, `PO ${po.poNumber} received & invoiced.`)} style={{ ...btnPrimary, backgroundColor: '#10b981', padding: '5px 12px', fontSize: '12px' }}>Mark Received</button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'staff' && (
              <div style={{ display: 'grid', gap: '18px' }}>
                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Subscription & Rent Status</h3>
                  <p><strong>Plan:</strong> {data.tenant?.plan} • <strong>Status:</strong> {data.tenant?.status} • <strong>Mode:</strong> {data.tenant?.mode}</p>
                  <p><strong>Limits:</strong> Max {data.tenant?.maxBranches} Branches • Max {data.tenant?.maxDevices} Devices/Staff • <strong>Due Date:</strong> {data.tenant?.dueDate || 'N/A'}</p>
                </div>

                <div style={cardStyle}>
                  <h3 style={{ marginTop: 0 }}>Staff & Cashiers ({data.staff.length} / Max {data.tenant?.maxDevices})</h3>
                  <form onSubmit={(e) => { e.preventDefault(); runAction('ADD_STAFF', newStaff, 'Staff member added.'); setNewStaff({ name: '', email: '', phone: '', role: 'CASHIER', pin: '' }); }} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                    <input placeholder="Name*" value={newStaff.name} onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })} required style={inputStyle} />
                    <input type="email" placeholder="Email*" value={newStaff.email} onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })} required style={inputStyle} />
                    <select value={newStaff.role} onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })} style={inputStyle}>
                      <option value="CASHIER">CASHIER</option>
                      <option value="MANAGER">MANAGER</option>
                      <option value="OWNER">OWNER</option>
                    </select>
                    <input type="password" placeholder="4-6 Digit PIN" value={newStaff.pin} onChange={(e) => setNewStaff({ ...newStaff, pin: e.target.value })} style={inputStyle} />
                    <button type="submit" style={btnPrimary}>Add Staff</button>
                  </form>
                  {data.staff.map((st) => (
                    <div key={st.id} style={{ padding: '8px 0', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between' }}>
                      <span><strong>{st.name || st.email}</strong> ({st.email}) — {st.role} • {st.active ? 'ACTIVE' : 'DISABLED'}</span>
                      <button onClick={() => runAction('TOGGLE_STAFF', { userId: st.id }, 'Staff status updated.')} style={{ ...btnPrimary, padding: '4px 10px', fontSize: '11px' }}>{st.active ? 'Disable' : 'Enable'}</button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

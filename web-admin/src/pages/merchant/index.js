import { useState, useEffect } from 'react';
import AuthGate from '../../components/AuthGate';

export default function MerchantDashboard() {
  return (
    <AuthGate requiredRole="merchant" title="Dukaanzaar Merchant Panel">
      <MerchantDashboardContent />
    </AuthGate>
  );
}

function MerchantDashboardContent() {
  const [selectedBranch, setSelectedBranch] = useState('All Branches');
  const [dateFilter, setDateFilter] = useState('Today');
  const [events, setEvents] = useState([
    { id: 'EV-1001', type: 'SALE', amount: 100000, date: 'Today', branch: 'Main Branch', status: 'SYNCED' },
    { id: 'EV-1002', type: 'SALE', amount: 60000, date: 'Today', branch: 'Downtown Branch', status: 'SYNCED' },
    { id: 'EV-1003', type: 'RETURN', amount: 25000, date: 'Yesterday', branch: 'Main Branch', status: 'SYNCED' }
  ]);

  const [orders, setOrders] = useState([
    { id: 'ORD-501', customer: 'Ahmed Ali', total: 150000, status: 'ACCEPTED', reservedStock: true },
    { id: 'ORD-502', customer: 'Fatima Khan', total: 80000, status: 'FULFILLED', reservedStock: false }
  ]);

  const [paymentReconciliation, setPaymentReconciliation] = useState([
    { txnId: 'TXN-EP-9912', provider: 'EasyPaisa', amount: 50000, status: 'RECONCILED' },
    { txnId: 'TXN-JC-4410', provider: 'JazzCash', amount: 30000, status: 'RECONCILED' }
  ]);

  const filteredEvents = events.filter(e => {
    if (selectedBranch !== 'All Branches' && e.branch !== selectedBranch) return false;
    if (dateFilter !== 'All Time' && e.date !== dateFilter) return false;
    return true;
  });

  const totalSales = filteredEvents.filter(e => e.type === 'SALE').reduce((acc, curr) => acc + curr.amount, 0);
  const totalReturns = filteredEvents.filter(e => e.type === 'RETURN').reduce((acc, curr) => acc + curr.amount, 0);

  const exportData = () => {
    const csvContent = "data:text/csv;charset=utf-8,"
      + "Event ID,Type,Amount (PKR),Branch,Date,Status\n"
      + filteredEvents.map(e => `${e.id},${e.type},${e.amount / 100},${e.branch},${e.date},${e.status}`).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Dukaanzaar_Report_${selectedBranch}_${dateFilter}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div style={{ padding: '30px', fontFamily: 'system-ui, sans-serif', maxWidth: '1000px', margin: '0 auto' }}>
      <h1>Dukaanzaar Merchant Panel & Owner Dashboard</h1>

      {/* Filters Bar */}
      <div style={{ display: 'flex', gap: '20px', marginBottom: '20px', background: '#f0f4f8', padding: '15px', borderRadius: '8px' }}>
        <div>
          <label style={{ fontWeight: 'bold', marginRight: '8px' }}>Branch:</label>
          <select value={selectedBranch} onChange={e => setSelectedBranch(e.target.value)}>
            <option>All Branches</option>
            <option>Main Branch</option>
            <option>Downtown Branch</option>
          </select>
        </div>
        <div>
          <label style={{ fontWeight: 'bold', marginRight: '8px' }}>Date Range:</label>
          <select value={dateFilter} onChange={e => setDateFilter(e.target.value)}>
            <option>Today</option>
            <option>Yesterday</option>
            <option>All Time</option>
          </select>
        </div>
        <button onClick={exportData} style={{ marginLeft: 'auto', padding: '8px 16px', backgroundColor: '#0644ce', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
          Export CSV Report
        </button>
      </div>

      {/* Overview Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '15px', marginBottom: '30px' }}>
        <div style={{ padding: '15px', border: '1px solid #ddd', borderRadius: '8px', background: '#eef6ff' }}>
          <h3 style={{ margin: 0, color: '#0644ce' }}>Gross Sales</h3>
          <p style={{ fontSize: '24px', fontWeight: 'bold', margin: '10px 0 0 0' }}>Rs. {(totalSales / 100).toFixed(2)}</p>
        </div>
        <div style={{ padding: '15px', border: '1px solid #ddd', borderRadius: '8px', background: '#fff0f0' }}>
          <h3 style={{ margin: 0, color: '#d9534f' }}>Returns</h3>
          <p style={{ fontSize: '24px', fontWeight: 'bold', margin: '10px 0 0 0' }}>Rs. {(totalReturns / 100).toFixed(2)}</p>
        </div>
        <div style={{ padding: '15px', border: '1px solid #ddd', borderRadius: '8px', background: '#eafaf1' }}>
          <h3 style={{ margin: 0, color: '#27ae60' }}>Net Merchandise Sales</h3>
          <p style={{ fontSize: '24px', fontWeight: 'bold', margin: '10px 0 0 0' }}>Rs. {((totalSales - totalReturns) / 100).toFixed(2)}</p>
        </div>
      </div>

      {/* Online Orders Section */}
      <h2>Online Orders & Stock Reservations</h2>
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '30px' }}>
        <thead>
          <tr style={{ background: '#f4f4f4', textAlign: 'left' }}>
            <th style={{ padding: '10px', borderBottom: '2px solid #ddd' }}>Order ID</th>
            <th style={{ padding: '10px', borderBottom: '2px solid #ddd' }}>Customer</th>
            <th style={{ padding: '10px', borderBottom: '2px solid #ddd' }}>Total</th>
            <th style={{ padding: '10px', borderBottom: '2px solid #ddd' }}>Status</th>
            <th style={{ padding: '10px', borderBottom: '2px solid #ddd' }}>Stock Reservation</th>
          </tr>
        </thead>
        <tbody>
          {orders.map(o => (
            <tr key={o.id}>
              <td style={{ padding: '10px', borderBottom: '1px solid #eee' }}>{o.id}</td>
              <td style={{ padding: '10px', borderBottom: '1px solid #eee' }}>{o.customer}</td>
              <td style={{ padding: '10px', borderBottom: '1px solid #eee' }}>Rs. {(o.total / 100).toFixed(2)}</td>
              <td style={{ padding: '10px', borderBottom: '1px solid #eee' }}><strong>{o.status}</strong></td>
              <td style={{ padding: '10px', borderBottom: '1px solid #eee' }}>{o.reservedStock ? 'Active Reservation' : 'Released / Consumed'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Sandbox Payment Reconciliation */}
      <h2>Sandbox Payment Reconciliation</h2>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ background: '#f4f4f4', textAlign: 'left' }}>
            <th style={{ padding: '10px', borderBottom: '2px solid #ddd' }}>Transaction ID</th>
            <th style={{ padding: '10px', borderBottom: '2px solid #ddd' }}>Provider</th>
            <th style={{ padding: '10px', borderBottom: '2px solid #ddd' }}>Amount</th>
            <th style={{ padding: '10px', borderBottom: '2px solid #ddd' }}>Reconciliation Status</th>
          </tr>
        </thead>
        <tbody>
          {paymentReconciliation.map(p => (
            <tr key={p.txnId}>
              <td style={{ padding: '10px', borderBottom: '1px solid #eee' }}>{p.txnId}</td>
              <td style={{ padding: '10px', borderBottom: '1px solid #eee' }}>{p.provider}</td>
              <td style={{ padding: '10px', borderBottom: '1px solid #eee' }}>Rs. {(p.amount / 100).toFixed(2)}</td>
              <td style={{ padding: '10px', borderBottom: '1px solid #eee', color: 'green', fontWeight: 'bold' }}>{p.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

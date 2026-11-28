import { useState } from 'react';
import Link from 'next/link';
import AuthGate from '../components/AuthGate';

export default function SuperAdminPanel() {
  return (
    <AuthGate requiredRole="superadmin" title="Dukaanzaar Super Admin">
      <SuperAdminPanelContent />
    </AuthGate>
  );
}

function SuperAdminPanelContent() {
  const [tenants, setTenants] = useState([
    { id: 'T-001', name: 'Shop Alpha', plan: 'PREMIUM', status: 'ACTIVE', maxBranches: 5, maxDevices: 10, syncFailures: 0 },
    { id: 'T-002', name: 'Beta Grocery', plan: 'TRIAL', status: 'GRACE', maxBranches: 2, maxDevices: 4, syncFailures: 1 }
  ]);

  const [auditLogs, setAuditLogs] = useState([
    { id: 'LOG-1', actor: 'superadmin@dukaanzaar.pk', action: 'PLAN_CHANGE', target: 'Shop Alpha', timestamp: '2026-11-28 08:30' },
    { id: 'LOG-2', actor: 'superadmin@dukaanzaar.pk', action: 'MANUAL_ACTIVATION', target: 'Beta Grocery', timestamp: '2026-11-28 09:15' }
  ]);

  const toggleTenantStatus = (id) => {
    setTenants(tenants.map(t => {
      if (t.id === id) {
        const nextStatus = t.status === 'ACTIVE' ? 'EXPIRED' : 'ACTIVE';
        setAuditLogs([...auditLogs, {
          id: `LOG-${auditLogs.length + 1}`,
          actor: 'superadmin@dukaanzaar.pk',
          action: `STATUS_CHANGE_${nextStatus}`,
          target: t.name,
          timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16)
        }]);
        return { ...t, status: nextStatus };
      }
      return t;
    }));
  };

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem', maxWidth: '1000px', margin: '0 auto', color: '#1a202c' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 style={{ color: '#0f172a', margin: 0 }}>Super Admin Platform Panel</h1>
        <Link href="/" style={{ color: '#0644ce', textDecoration: 'none', fontWeight: 600 }}>Home</Link>
      </div>

      <div style={{ margin: '2rem 0' }}>
        <h2>Tenant Management & Subscriptions</h2>
        <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '1rem' }}>
          <thead>
            <tr style={{ background: '#f1f5f9', textAlign: 'left' }}>
              <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>Tenant ID</th>
              <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>Name</th>
              <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>Plan</th>
              <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>Status</th>
              <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>Limits</th>
              <th style={{ padding: '10px', borderBottom: '2px solid #e2e8f0' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {tenants.map(t => (
              <tr key={t.id}>
                <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0' }}>{t.id}</td>
                <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0' }}><strong>{t.name}</strong></td>
                <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0' }}>{t.plan}</td>
                <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0', color: t.status === 'ACTIVE' ? 'green' : 'red', fontWeight: 'bold' }}>{t.status}</td>
                <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0' }}>{t.maxBranches} Branches / {t.maxDevices} Devices</td>
                <td style={{ padding: '10px', borderBottom: '1px solid #e2e8f0' }}>
                  <button onClick={() => toggleTenantStatus(t.id)} style={{ padding: '6px 12px', background: '#0f172a', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
                    {t.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ margin: '2rem 0' }}>
        <h2>Platform Audit Log</h2>
        <ul style={{ listStyle: 'none', paddingLeft: 0 }}>
          {auditLogs.map(log => (
            <li key={log.id} style={{ padding: '10px', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '6px', marginBottom: '8px', fontSize: '0.9rem' }}>
              <strong>[{log.timestamp}]</strong> {log.actor} performed <code>{log.action}</code> on <em>{log.target}</em>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

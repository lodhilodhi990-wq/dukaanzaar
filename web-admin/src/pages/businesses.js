import LandingLayout from '../components/LandingLayout';
import { BUSINESS_CATEGORIES, BUSINESS_TYPES, SPECIALIZED_MODULES } from '../lib/businessRegistry';

export default function BusinessesPage() {
  return (
    <LandingLayout
      title="25 Business Categories & 175 Shop Types — DukaanZaar POS"
      description="DukaanZaar Universal AI POS supports 25 main business categories, 175 selectable business types, and 15 modular workflows."
    >
      <div style={{ padding: '3rem 1.5rem', maxWidth: '1120px', margin: '0 auto', color: '#1a202c' }}>
        <h1 style={{ fontSize: '2.25rem', marginTop: 0, color: '#0f172a' }}>
          {BUSINESS_CATEGORIES.length} Business Categories &amp; {BUSINESS_TYPES.length} Shop Types
        </h1>
        <p style={{ fontSize: '1.05rem', color: '#4a5568', maxWidth: '760px' }}>
          One unified DukaanZaar POS platform powered by a centralized business registry. Combine primary and secondary business categories per shop with offline Android &amp; Desktop Web POS sync.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem', marginTop: '2rem' }}>
          {BUSINESS_CATEGORIES.map((cat) => {
            const types = BUSINESS_TYPES.filter((t) => t.categoryId === cat.id);
            const mods = (cat.modules || [])
              .map((code) => SPECIALIZED_MODULES.find((m) => m.code === code)?.name || code)
              .join(', ');
            return (
              <div key={cat.id} style={{ padding: '1.35rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ color: '#0644ce', margin: 0, fontSize: '1.05rem' }}>{cat.icon} {cat.name}</h3>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, background: '#eff6ff', color: '#1d4ed8', padding: '2px 8px', borderRadius: '99px' }}>
                    {types.length} types
                  </span>
                </div>
                {cat.urduName && <div style={{ fontSize: '0.85rem', color: '#64748b' }}>{cat.urduName}</div>}
                <p style={{ color: '#4a5568', margin: 0, fontSize: '0.9rem', lineHeight: '1.45' }}>{cat.description}</p>
                <div style={{ fontSize: '0.8rem', color: '#334155', marginTop: '0.25rem' }}>
                  <strong>Sample Types:</strong> {types.slice(0, 4).map((t) => t.name).join(' • ')}{types.length > 4 ? ` (+${types.length - 4} more)` : ''}
                </div>
                <div style={{ fontSize: '0.78rem', color: '#047857', fontWeight: 600 }}>
                  Modules: {mods}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </LandingLayout>
  );
}

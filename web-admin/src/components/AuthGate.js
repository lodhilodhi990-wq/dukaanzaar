import { useState, useEffect } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut
} from 'firebase/auth';
import { auth } from '../lib/firebase';

const SUPER_ADMIN_EMAILS = new Set([
  'superadmin@dukaanzaar.pk',
  'umarhayatlodhi25@gmail.com'
]);

/**
 * Protects Merchant and Super Admin SaaS panels behind Firebase Authentication.
 * Renders an enterprise login screen when unauthenticated and verifies role access.
 */
export default function AuthGate({ requiredRole = 'merchant', title = 'DukaanZaar SaaS Portal', children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleEmailSignIn = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setError(err.message || 'Sign-in failed. Check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setSubmitting(true);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err) {
      setError(err.message || 'Google sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ fontFamily: 'system-ui, -apple-system, sans-serif', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)', color: '#e2e8f0' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: '#0644ce', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '1.25rem', color: '#38bdf8', marginBottom: '1rem', border: '1px solid rgba(56,189,248,0.4)' }}>
            DZ
          </div>
          <div style={{ fontSize: '1.05rem', fontWeight: 600 }}>Verifying Firebase Session...</div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div style={{ fontFamily: 'system-ui, -apple-system, sans-serif', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, #0b1120 0%, #0f172a 50%, #0644ce 100%)', padding: '1.5rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', maxWidth: '920px', width: '100%', background: '#ffffff', borderRadius: '20px', overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)' }}>
          {/* Left Branding Panel */}
          <div style={{ background: 'linear-gradient(160deg, #0f172a 0%, #0644ce 100%)', color: '#ffffff', padding: '2.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.75rem', marginBottom: '2rem' }}>
                <div style={{ width: '44px', height: '44px', borderRadius: '10px', background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(56,189,248,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '1.2rem', color: '#38bdf8' }}>
                  DZ
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '1.2rem', letterSpacing: '-0.02em' }}>DukaanZaar POS</div>
                  <div style={{ fontSize: '0.75rem', color: '#93c5fd', textTransform: 'uppercase', letterSpacing: '0.08em' }}>SaaS Control Center</div>
                </div>
              </div>

              <h1 style={{ fontSize: '1.85rem', fontWeight: 800, lineHeight: 1.25, margin: '0 0 1rem 0' }}>
                Manage All Shops, Rent &amp; Licenses in One Place
              </h1>
              <p style={{ color: '#cbd5e1', fontSize: '0.95rem', lineHeight: 1.6, margin: 0 }}>
                Create shop profiles, assign Monthly Rent, Yearly, or Lifetime licenses, set custom PKR pricing, and send instant WhatsApp rent reminders.
              </p>
            </div>

            <div style={{ marginTop: '2.5rem', paddingTop: '1.5rem', borderTop: '1px solid rgba(255,255,255,0.15)', fontSize: '0.82rem', color: '#93c5fd', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <div>✓ Firebase Google &amp; Email Auth Protected</div>
              <div>✓ Multi-Tenant Shop &amp; Branch Quotas</div>
              <div>✓ Real-time Rent Renewal &amp; Audit Tracking</div>
            </div>
          </div>

          {/* Right Login Form */}
          <div style={{ padding: '2.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ display: 'inline-block', alignSelf: 'flex-start', background: '#eff6ff', color: '#0644ce', fontSize: '0.75rem', fontWeight: 700, padding: '4px 10px', borderRadius: '20px', marginBottom: '0.75rem' }}>
              SUPER ADMIN ACCESS
            </div>
            <h2 style={{ margin: '0 0 0.4rem 0', color: '#0f172a', fontSize: '1.5rem', fontWeight: 800 }}>{title}</h2>
            <p style={{ color: '#64748b', fontSize: '0.9rem', margin: '0 0 1.5rem 0' }}>
              Sign in with your authorized Firebase Gmail account to unlock the dashboard.
            </p>

            {error && (
              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '0.75rem 1rem', borderRadius: '8px', fontSize: '0.85rem', marginBottom: '1rem' }}>
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={submitting}
              style={{ width: '100%', padding: '0.85rem 1rem', backgroundColor: '#ffffff', color: '#0f172a', border: '1.5px solid #cbd5e1', borderRadius: '10px', fontWeight: 700, cursor: 'pointer', fontSize: '0.95rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.6rem', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}
            >
              <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
              {submitting ? 'Connecting...' : 'Sign in with Google (Gmail)'}
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', margin: '1.25rem 0', color: '#94a3b8', fontSize: '0.8rem' }}>
              <div style={{ flex: 1, height: '1px', background: '#e2e8f0' }} />
              <span>OR EMAIL &amp; PASSWORD</span>
              <div style={{ flex: 1, height: '1px', background: '#e2e8f0' }} />
            </div>

            <form onSubmit={handleEmailSignIn} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>Admin Email</label>
                <input
                  type="email"
                  placeholder="umarhayatlodhi25@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '0.95rem' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>Password</label>
                <input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '0.95rem' }}
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                style={{ width: '100%', padding: '0.85rem', backgroundColor: '#0644ce', color: '#fff', border: 'none', borderRadius: '10px', fontWeight: 700, cursor: 'pointer', fontSize: '0.95rem', marginTop: '0.25rem' }}
              >
                {submitting ? 'Signing in...' : 'Sign In to SaaS Panel'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const userEmail = (user.email || '').toLowerCase();
  if (requiredRole === 'superadmin' && !SUPER_ADMIN_EMAILS.has(userEmail)) {
    return (
      <div style={{ fontFamily: 'system-ui, sans-serif', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0f172a', padding: '1.5rem' }}>
        <div style={{ maxWidth: '460px', width: '100%', padding: '2rem', border: '1px solid #fecaca', borderRadius: '16px', background: '#fff', color: '#991b1b', textAlign: 'center', boxShadow: '0 20px 40px rgba(0,0,0,0.3)' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>🔒</div>
          <h2 style={{ marginTop: 0, color: '#991b1b' }}>403 — Access Denied</h2>
          <p style={{ fontSize: '0.95rem', color: '#475569' }}>
            Signed in as <strong>{user.email}</strong>. Only authorized Super Admin accounts can access the DukaanZaar SaaS Control Panel.
          </p>
          <button
            type="button"
            onClick={() => signOut(auth)}
            style={{ marginTop: '1rem', padding: '0.75rem 1.5rem', backgroundColor: '#0f172a', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 700, cursor: 'pointer' }}
          >
            Sign Out &amp; Switch Account
          </button>
        </div>
      </div>
    );
  }

  return typeof children === 'function' ? children({ user, signOutUser: () => signOut(auth) }) : children;
}

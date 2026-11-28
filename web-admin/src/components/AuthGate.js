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
 * Never renders protected dashboard content while unauthenticated or unauthorized.
 */
export default function AuthGate({ requiredRole = 'merchant', title = 'Dukaanzaar Portal', children }) {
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
      <div style={{ fontFamily: 'system-ui, sans-serif', padding: '4rem', textAlign: 'center', color: '#475569' }}>
        Verifying session...
      </div>
    );
  }

  if (!user) {
    return (
      <div style={{ fontFamily: 'system-ui, sans-serif', maxWidth: '420px', margin: '4rem auto', padding: '2rem', border: '1px solid #e2e8f0', borderRadius: '12px', background: '#fff', boxShadow: '0 8px 24px rgba(15, 23, 42, 0.06)' }}>
        <h2 style={{ marginTop: 0, color: '#0f172a' }}>{title} — Sign In Required</h2>
        <p style={{ color: '#475569', fontSize: '0.9rem' }}>
          This SaaS panel is protected. Sign in with your authorized Dukaanzaar account to continue.
        </p>

        {error && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '0.75rem', borderRadius: '6px', fontSize: '0.85rem', marginBottom: '1rem' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleEmailSignIn} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <input
            type="email"
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            style={{ padding: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.95rem' }}
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            style={{ padding: '0.75rem', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.95rem' }}
          />
          <button
            type="submit"
            disabled={submitting}
            style={{ padding: '0.75rem', backgroundColor: '#0644ce', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 600, cursor: 'pointer', fontSize: '1rem' }}
          >
            {submitting ? 'Signing in...' : 'Sign In with Email'}
          </button>
        </form>

        <div style={{ textAlign: 'center', margin: '1rem 0', color: '#94a3b8', fontSize: '0.85rem' }}>OR</div>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={submitting}
          style={{ width: '100%', padding: '0.75rem', backgroundColor: '#fff', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: '6px', fontWeight: 600, cursor: 'pointer', fontSize: '0.95rem' }}
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  const userEmail = (user.email || '').toLowerCase();
  if (requiredRole === 'superadmin' && !SUPER_ADMIN_EMAILS.has(userEmail)) {
    return (
      <div style={{ fontFamily: 'system-ui, sans-serif', maxWidth: '480px', margin: '4rem auto', padding: '2rem', border: '1px solid #fecaca', borderRadius: '12px', background: '#fef2f2', color: '#991b1b', textAlign: 'center' }}>
        <h2 style={{ marginTop: 0 }}>403 — Super Admin Access Denied</h2>
        <p style={{ fontSize: '0.95rem' }}>
          Signed in as <strong>{user.email}</strong>. This account does not have Super Admin platform permissions.
        </p>
        <button
          type="button"
          onClick={() => signOut(auth)}
          style={{ marginTop: '1rem', padding: '0.6rem 1.25rem', backgroundColor: '#0f172a', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 600, cursor: 'pointer' }}
        >
          Sign Out
        </button>
      </div>
    );
  }

  return (
    <div>
      <div style={{ background: '#0f172a', color: '#e2e8f0', padding: '0.6rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', fontFamily: 'system-ui, sans-serif' }}>
        <span>Signed in as <strong>{user.email}</strong> ({requiredRole})</span>
        <button
          type="button"
          onClick={() => signOut(auth)}
          style={{ padding: '4px 12px', background: '#334155', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem' }}
        >
          Sign Out
        </button>
      </div>
      {children}
    </div>
  );
}

const FIREBASE_WEB_API_KEY =
  process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyCMK1wyrwUmxj8NWseplfYqsGHUXruO2-g';

/**
 * Provisions an Email + Password login in Firebase Authentication for an
 * Admin-onboarded shop owner. Never persists plaintext passwords in PostgreSQL.
 */
export async function provisionFirebaseEmailUser(email, password) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPass = String(password || '');
  if (!cleanEmail || cleanPass.length < 6) {
    return { ok: false, skipped: true, reason: 'Password must be at least 6 characters.' };
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          password: cleanPass,
          returnSecureToken: false
        })
      }
    );
    const json = await resp.json().catch(() => ({}));
    if (resp.ok) {
      return { ok: true, created: true, message: 'Email + Password login created in Firebase Auth.' };
    }
    const errMsg = json?.error?.message || '';
    if (errMsg === 'EMAIL_EXISTS') {
      const resetRes = await sendFirebasePasswordReset(cleanEmail);
      return {
        ok: true,
        alreadyExists: true,
        resetEmailSent: resetRes.ok,
        message: resetRes.ok
          ? 'Email already existed in Firebase Auth; password setup/reset email sent.'
          : 'Email already exists in Firebase Auth.'
      };
    }
    return { ok: false, reason: errMsg || `Firebase Auth HTTP ${resp.status}` };
  } catch (err) {
    return { ok: false, reason: err.message || 'Firebase Auth request failed' };
  }
}

export async function sendFirebasePasswordReset(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return { ok: false, reason: 'Email is required.' };

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestType: 'PASSWORD_RESET',
          email: cleanEmail
        })
      }
    );
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return { ok: false, reason: json?.error?.message || `HTTP ${resp.status}` };
    }
    return { ok: true, email: cleanEmail };
  } catch (err) {
    return { ok: false, reason: err.message || 'Reset email failed' };
  }
}

import { auth } from './firebase';

/**
 * Performs an authenticated fetch to backend API routes using the current
 * Firebase user's fresh ID token (`Authorization: Bearer <token>`).
 * Automatically retries once with a forced token refresh on HTTP 401.
 */
export async function apiFetch(url, options = {}) {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required. Please sign in.');
  }

  const doFetch = async (forceRefresh = false) => {
    const token = await user.getIdToken(forceRefresh);
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`
    };
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 20000) : null;
    try {
      return await fetch(url, {
        ...options,
        headers,
        ...(controller ? { signal: controller.signal } : {})
      });
    } catch (err) {
      if (err?.name === 'AbortError') {
        throw new Error('Server request timed out (20s). Please click Refresh to try again.');
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  let res = await doFetch(false);
  if (res.status === 401) {
    res = await doFetch(true);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || data.message || `Request failed (HTTP ${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

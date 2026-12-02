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
    return fetch(url, { ...options, headers });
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

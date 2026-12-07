const ALLOWED_ORIGINS = new Set([
  'https://dukaanzaar.web.app',
  'https://dukaanzaar.firebaseapp.com',
  'https://dukaanzaarr.vercel.app',
  'https://dukaanzaar.vercel.app',
  ...(process.env.NEXT_PUBLIC_PORTAL_ORIGIN ? [process.env.NEXT_PUBLIC_PORTAL_ORIGIN.replace(/\/+$/, '')] : []),
  'http://localhost:3000'
]);

/**
 * Applies strict origin-allowlisted CORS headers for authenticated cross-origin
 * calls (e.g., Super Admin SaaS Panel on Firebase Hosting -> Vercel APIs).
 * Returns true if the request was an OPTIONS preflight that has been ended.
 */
export function applyAdminCors(req, res) {
  const origin = req?.headers?.origin;
  if (typeof res?.setHeader === 'function' && origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }
  if (req?.method === 'OPTIONS') {
    if (typeof res?.status === 'function') {
      res.status(204).end?.();
      if (!res.end) res.json({});
    }
    return true;
  }
  return false;
}

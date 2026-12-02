/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-XSS-Protection', value: '1; mode=block' }
        ]
      }
    ];
  },
  async redirects() {
    if (process.env.DISABLE_PORTALS_ON_VERCEL === 'true') {
      return [
        { source: '/merchant', destination: '/', permanent: false },
        { source: '/merchant/:path*', destination: '/', permanent: false },
        { source: '/supplier', destination: '/', permanent: false },
        { source: '/supplier/:path*', destination: '/', permanent: false },
        { source: '/admin', destination: '/', permanent: false },
        { source: '/saas', destination: '/', permanent: false }
      ];
    }
    return [];
  }
};

export default nextConfig;

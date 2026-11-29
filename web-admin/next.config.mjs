/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    if (process.env.VERCEL === '1') {
      return [
        { source: '/merchant', destination: '/', permanent: false },
        { source: '/merchant/:path*', destination: '/', permanent: false },
        { source: '/admin', destination: '/', permanent: false },
        { source: '/saas', destination: '/', permanent: false }
      ];
    }
    return [];
  }
};

export default nextConfig;

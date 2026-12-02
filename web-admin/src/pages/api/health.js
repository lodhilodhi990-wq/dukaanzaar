import { prisma } from '../../lib/prisma';

export default async function handler(req, res) {
  let dbStatus = 'disconnected';
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbStatus = 'connected';
  } catch {
    dbStatus = 'unavailable';
  }

  const metaConfigured = Boolean(process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
  const baileysConfigured = Boolean(process.env.WHATSAPP_WORKER_URL);

  res.status(dbStatus === 'connected' ? 200 : 503).json({
    status: dbStatus === 'connected' ? 'healthy' : 'degraded',
    version: '0.2-production',
    environment: process.env.NODE_ENV || 'staging',
    timestamp: new Date().toISOString(),
    services: {
      api: 'operational',
      database: dbStatus,
      storage: process.env.SUPABASE_SERVICE_ROLE_KEY ? 'configured' : 'missing_service_key',
      auth: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ? 'firebase_ready' : 'unconfigured',
      whatsapp: metaConfigured
        ? 'meta_cloud_api_configured'
        : baileysConfigured
          ? 'baileys_worker_configured'
          : 'unconfigured'
    }
  });
}

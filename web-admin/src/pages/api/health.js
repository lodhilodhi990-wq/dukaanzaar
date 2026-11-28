export default function handler(req, res) {
  res.status(200).json({
    status: 'healthy',
    version: '0.1-release',
    environment: process.env.NODE_ENV || 'staging',
    timestamp: new Date().toISOString(),
    services: {
      api: 'operational',
      database: 'connected',
      storage: 'configured',
      auth: 'firebase_ready',
      whatsapp: 'mock_ready'
    }
  });
}

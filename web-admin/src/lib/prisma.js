import prismaPkg from '@prisma/client';
const { PrismaClient } = prismaPkg;

const globalForPrisma = globalThis;

function buildDatasourceUrl() {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    if (u.hostname.includes('pooler.supabase.com')) {
      if (u.port === '5432' || !u.port) {
        u.port = '6543';
      }
      if (!u.searchParams.has('connection_limit')) u.searchParams.set('connection_limit', '1');
      if (!u.searchParams.has('pool_timeout')) u.searchParams.set('pool_timeout', '20');
      if (u.port === '6543' && !u.searchParams.has('pgbouncer')) {
        u.searchParams.set('pgbouncer', 'true');
      }
    }
    return u.toString();
  } catch {
    return raw;
  }
}

const resolvedDbUrl = buildDatasourceUrl();

export const prisma =
  globalForPrisma.__dukaanzaarPrisma ||
  new PrismaClient({
    ...(resolvedDbUrl ? { datasources: { db: { url: resolvedDbUrl } } } : {}),
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error']
  });

globalForPrisma.__dukaanzaarPrisma = prisma;

/**
 * Executes a Prisma callback inside a transaction with PostgreSQL RLS session context
 * (`app.current_tenant_id`) set to the authenticated tenantId.
 */
export async function withTenantContext(tenantId, fn) {
  return prisma.$transaction(
    async (tx) => {
      if (tenantId) {
        await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${String(tenantId)}, true)`;
      }
      return fn(tx);
    },
    { maxWait: 10000, timeout: 15000 }
  );
}

export function handleApiError(res, err, fallbackMessage = 'Internal server error') {
  const code = err?.code || '';
  const msg = String(err?.message || '');
  if (err?.statusCode && err.statusCode >= 400 && err.statusCode < 600) {
    return res.status(err.statusCode).json({ error: msg || fallbackMessage });
  }
  if (
    code === 'P1001' ||
    code === 'P1002' ||
    code === 'P2021' ||
    msg.includes("Can't reach database server") ||
    msg.includes('does not exist in the current database')
  ) {
    return res.status(503).json({
      error: 'Database unavailable or schema migration pending. Run `npx prisma migrate deploy` with valid DATABASE_URL.',
      code: code || 'DB_UNAVAILABLE'
    });
  }
  console.error('[API Error]', err);
  return res.status(500).json({ error: fallbackMessage });
}

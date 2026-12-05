import { execSync } from 'child_process';

const dbUrl = process.env.DATABASE_URL || '';

if (
  !dbUrl ||
  (!dbUrl.startsWith('postgresql://') && !dbUrl.startsWith('postgres://')) ||
  dbUrl.includes('localhost') ||
  dbUrl.includes('127.0.0.1')
) {
  console.log('Skipping remote Prisma migration (non-postgres/masked/local DATABASE_URL).');
  process.exit(0);
}

console.log('Live DATABASE_URL detected. Running prisma migrate deploy and production plan init...');
execSync('npx prisma migrate deploy', { stdio: 'inherit' });
execSync('node prisma/init-prod.js', { stdio: 'inherit' });

import { execSync } from 'child_process';

const dbUrl = process.env.DATABASE_URL || '';

if (!dbUrl || dbUrl.includes('localhost') || dbUrl.includes('127.0.0.1')) {
  console.log('Skipping remote Prisma migration (live non-local DATABASE_URL is not configured yet).');
  process.exit(0);
}

console.log('Live DATABASE_URL detected. Running prisma migrate deploy and production plan init...');
execSync('npx prisma migrate deploy', { stdio: 'inherit' });
execSync('node prisma/init-prod.js', { stdio: 'inherit' });

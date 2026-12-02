/**
 * DukaanZaar PostgreSQL Backup & Restore Utility
 * Usage:
 *   node scripts/db-backup-restore.mjs backup [output-dir]
 *   node scripts/db-backup-restore.mjs restore <backup-file.sql> --confirm
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const cmd = process.argv[2];
const dbUrl = process.env.DATABASE_URL;

if (!dbUrl) {
  console.error('ERROR: DATABASE_URL environment variable is required.');
  process.exit(1);
}

if (cmd === 'backup') {
  const outDir = process.argv[3] || path.join(process.cwd(), 'backups');
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outFile = path.join(outDir, `dukaanzaar_pg_${stamp}.sql`);
  execFileSync('pg_dump', ['--no-owner', '--no-acl', '--format=plain', `--file=${outFile}`, dbUrl], {
    stdio: 'inherit'
  });
  console.log('Backup created:', outFile);
} else if (cmd === 'restore') {
  const inFile = process.argv[3];
  if (!inFile || !fs.existsSync(inFile)) {
    console.error('ERROR: Valid backup SQL file path is required.');
    process.exit(1);
  }
  if (!process.argv.includes('--confirm')) {
    console.error('SAFETY GUARD: Pass --confirm to execute database restore.');
    process.exit(1);
  }
  execFileSync('psql', [dbUrl, '-v', 'ON_ERROR_STOP=1', '-f', inFile], {
    stdio: 'inherit'
  });
  console.log('Restore completed from:', inFile);
} else {
  console.log('Usage: node scripts/db-backup-restore.mjs <backup|restore> ...');
  process.exit(1);
}

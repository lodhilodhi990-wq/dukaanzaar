# Backup & Recovery Guide — DukaanZaar POS & SaaS

## 1. Cloud PostgreSQL (Supabase) Backup & Restore
Use [web-admin/scripts/db-backup-restore.mjs](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/scripts/db-backup-restore.mjs) with `DATABASE_URL` set:

- **Create Backup:**
  ```powershell
  cd web-admin
  node scripts/db-backup-restore.mjs backup ./backups
  ```
- **Restore Backup (Requires `--confirm` Safety Flag):**
  ```powershell
  node scripts/db-backup-restore.mjs restore ./backups/dukaanzaar_pg_<timestamp>.sql --confirm
  ```
- **Pre-Migration Rule:** Always run a backup before executing `npx prisma migrate deploy` on production.

## 2. Android Local SQLite Backup (`dukaanzaar.db`)
- **ADB Backup (Debug/Authorized Device):**
  `adb exec-out run-as pk.dukaanzaar.pos cat databases/dukaanzaar.db > dukaanzaar_backup.db`
- **Upgrade Preservation:** `Store.onUpgrade()` migrates schemas `v1` through `v8` non-destructively inside SQLite transactions.

## 3. WhatsApp Worker Session Backup
- Session auth state is stored per tenant in `whatsapp-worker/wa_auth_sessions/<sessionId>/`. Back up this directory on persistent disk if migrating VPS hosts, and never commit it to git.

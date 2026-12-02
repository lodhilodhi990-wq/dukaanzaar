# Environment Setup Guide — DukaanZaar POS & SaaS

## 1. Prerequisites
- **Android Build:** JDK 17 (`E:\Eclipse Adoptium\jdk-17.0.21.9-hotspot`), Android SDK 35 (`E:\Andriod`), Gradle wrapper (`.\gradlew.bat`).
- **Web Admin & Worker:** Node.js v20+ / v24 (`E:\Andriod\nodejs`).
- **Database:** Supabase PostgreSQL (or local Docker Postgres via `web-admin/docker-compose.yml`).

## 2. Web Admin (`web-admin/.env`)
Copy `web-admin/.env.example` to `web-admin/.env` and set:
- `DATABASE_URL` — Supabase PostgreSQL connection string (with SSL & pooling as needed).
- `NEXT_PUBLIC_FIREBASE_*` — Firebase web app credentials.
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server-only).
- `RECEIPT_TOKEN_SECRET`, `SYNC_API_SECRET` — Strong 256-bit random secrets.
- `PUBLIC_ORIGIN` — Live HTTPS origin (e.g. `https://dukaanzaar.vercel.app`).
- **WhatsApp (Choose One):**
  - Official Meta API: `WHATSAPP_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`.
  - Unofficial Baileys Worker: `WHATSAPP_WORKER_URL`, `WHATSAPP_WORKER_SECRET`.

## 3. Commands
```powershell
# Web Admin setup & prod init
cd web-admin
npm install
npx prisma generate
npx prisma migrate deploy
npm run db:init
npm test
npm run build

# WhatsApp Worker (Persistent Node.js Host)
cd whatsapp-worker
npm install
$env:NODE_ENV="production"; $env:WHATSAPP_WORKER_SECRET="<secret>"; npm start
```

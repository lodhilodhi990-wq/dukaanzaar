# Remaining Blockers — External Credentials, Hardware & Authorizations

These items cannot be executed from the local build workstation without owner credentials, external cloud authorization, or physical hardware:

| # | Blocker | Impacted Phase(s) | Required Owner Action |
|---|---|---|---|
| 1 | **Remote Supabase PostgreSQL Password & `DATABASE_URL`** | Phases 2, 3, 4, 5, 8 | Set live Supabase PostgreSQL connection string (`hvunwxasinqntbmxlbmy`) in `web-admin/.env` & Vercel env vars, then run `npx prisma migrate deploy` and `npm run db:init`. |
| 2 | **Supabase Private Storage Bucket (`tenant-media`) Live Verification** | Phase 2 | Verify `tenant-media` bucket creation and `SUPABASE_SERVICE_ROLE_KEY` in production env after running migration `20261202000001_rls_and_private_storage`. |
| 3 | **Live WhatsApp Credentials (Meta Cloud API or Hosted Baileys VPS)** | Phase 6, 10 | Provide Meta `WHATSAPP_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN` OR deploy `whatsapp-worker` to a persistent Node.js VPS with `WHATSAPP_WORKER_SECRET` and set `WHATSAPP_WORKER_URL`. |
| 4 | **Firebase Console Release Fingerprints & Live Deploy Auth** | Phase 7, 10 | Register release SHA-1 (`98:26:EA:9B:0A:31:EE:76:00:24:EA:C2:42:42:73:F8:53:32:75:52`) and SHA-256 (`73:49:24:C1:D3:7D:81:65:49:F7:93:69:68:96:80:DB:66:C3:FA:1B:D9:86:17:A6:08:B5:E6:16:D0:C1:BC:C2`) under `pk.dukaanzaar.pos`, and run `firebase deploy --only hosting,firestore:rules`. |
| 5 | **GitHub Push Authorization & Vercel Deployment** | Phase 10, 12 | Run `git push -u origin main` (with GitHub credentials) and configure Vercel environment variables for `web-admin`. |
| 6 | **Physical Android Phone & Bluetooth Thermal Printer Hardware** | Phase Q | Sideload `app-release.apk` (`v2.7.0`, `versionCode=3`) on a physical Android phone and verify Google Sign-In, camera QR/barcode scan, live sync, and 58mm/80mm Bluetooth ESC/POS printing. |

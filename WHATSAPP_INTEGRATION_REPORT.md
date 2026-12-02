# WhatsApp Integration Report — DukaanZaar POS & SaaS

**Modified Files:** [whatsapp-worker/index.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/whatsapp-worker/index.js), [scheduler.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/pages/api/whatsapp/scheduler.js), [webhook.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/pages/api/whatsapp/webhook.js), [health.js](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/web-admin/src/pages/api/health.js)

## 1. Architecture & Provider Separation

- **Official Meta WhatsApp Cloud API (`META_CLOUD_API`):** Used automatically when `WHATSAPP_API_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` are set, with `X-Hub-Signature-256` webhook verification (`WHATSAPP_APP_SECRET`).
- **Unofficial Multi-Session Baileys Worker (`BAILEYS_WORKER`):** Persistent Express server (`whatsapp-worker/index.js`, default port `3005`), clearly labeled as unofficial. Supports `saas_master` + isolated per-shop sessions (`wa_auth_sessions/<sessionId>`), QR generation, reconnect backoff, logout cleanup, `WHATSAPP_WORKER_SECRET` auth, and per-session rate limiting (`20/min`).
- **No Fake Success:** When neither provider is configured, `/api/whatsapp/scheduler` returns `503 UNCONFIGURED` (`status: 'NOT_SENT'`) and `/api/health` reports `whatsapp: 'unconfigured'`.

## 2. Safeguards & Verification

- Enforces opt-out consent (`SKIPPED_OPT_OUT`), settled-account skip (`SKIPPED_PAID`), DB-backed deduplication (`WhatsAppMessageLog.dedupeKey`), and per-tenant hourly rate limit (`429`).
- Verified in `api-and-isolation.test.mjs` and `worker-logic.test.mjs`. Live message delivery remains `BLOCKED_EXTERNAL_DEPENDENCY` pending Meta API credentials or persistent VPS deployment.

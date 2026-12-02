# Offline & Online Sync Test Report — DukaanZaar POS

## 1. Fixes & Enhancements Implemented

- **Endpoint Fix:** Fixed the `/api/sync/push/push` bug via `SyncWorker.normalizeBaseSyncUrl()` in [SyncWorker.java](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/app/src/main/java/pk/dukaanzaar/pos/SyncWorker.java), defaulting to `http://10.0.2.2:3000/api/sync` and stripping trailing `/`, `/push`, or `/pull` suffixes.
- **Configurable Production URL & Scope:** Added editable `backend_url`, `tenant_id`, and `branch_id` fields in `MainActivity.showSyncDialog()` ([MainActivity.java](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/app/src/main/java/pk/dukaanzaar/pos/MainActivity.java)).
- **Atomic Remote Pull & Persistent Cursor:** Implemented `Store.applyRemoteSyncBatch()` in [Store.java](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/app/src/main/java/pk/dukaanzaar/pos/Store.java) inside a single SQLite transaction (`applied_remote_events` deduplication, local outbox/checkout echo skip, `UPSERT_PRODUCT`, `STOCK_ADJUSTMENT`, `SALE`, `SETTING_UPDATE`, and atomic `sync_cursor` persistence).
- **Retry, Exponential Backoff & Conflict Resolution:** Added `retry_count`, `next_retry_at`, and `last_error` to `outbox` (schema v8), `WorkManager` `BackoffPolicy.EXPONENTIAL`, and `sync_conflicts` quarantine on HTTP `409 Conflict` so a single conflict does not stall subsequent queued events.
- **Logout Safety Guard:** `MainActivity.signOut()` blocks sign-out whenever `getPendingSyncCount() > 0` (`PENDING` or `ERROR` outbox rows).

## 2. Executed Robolectric Unit Test Results

Executed via `.\gradlew.bat testDebugUnitTest --no-daemon`:
- **`pk.dukaanzaar.pos.StoreTest`: `23/23` passed (`0` failed, `0` skipped)** — covers v1→v6 & v1→v8 migrations, process-death checkout recovery, inventory rollback on failure, returns/refunds pro-rata math & idempotency, batch expiry, recipes, KOT, transfers, and Udhaar.
- **`pk.dukaanzaar.pos.SyncWorkerTest`: `5/5` passed (`0` failed, `0` skipped)** — covers:
  1. `testEndpointNormalizationFixesPushPushBug` (`PASS`)
  2. `testOfflineSaleAutoSyncsAndPreventsLogoutWhenPending` (`PASS`)
  3. `testRemotePullAtomicApplyIdempotencyAndEchoSkip` (`PASS`)
  4. `testRetryBackoffAnd409ConflictDoesNotStallOutbox` (`PASS`)
  5. `testBadRemoteJsonDoesNotAdvanceSyncCursor` (`PASS`)
- **Backend Sync Push Deduplication & Conflict (`api-and-isolation.test.mjs`):** Verified `200 Already processed` on lost-ACK replay and `409 Conflict` on mutated payload (`PASS`).

## 3. Manual / Live Host Pending Items

- End-to-end live phone sync over cellular/Wi-Fi against the deployed Vercel/Supabase endpoint remains pending external deployment and physical phone verification (see [HARDWARE_ACCEPTANCE_REPORT.md](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/HARDWARE_ACCEPTANCE_REPORT.md)).

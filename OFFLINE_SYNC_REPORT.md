# Offline & Online Sync Report — DukaanZaar POS

See also: [OFFLINE_SYNC_TEST_REPORT.md](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/OFFLINE_SYNC_TEST_REPORT.md).

## Summary of Sync Architecture

- **Push (`/api/sync/push`):** Authenticates Bearer token or `X-Sync-Secret`, enforces tenant match & non-suspended status, stores `OutboxEvent` idempotently, materializes `Sale` / `SaleItem` / `Tender` / `SaleReturn`, and returns signed `public_bill_url`. Rejects mutated replay with `409 Conflict`.
- **Pull (`/api/sync/pull`):** Paginates `OutboxEvent` using `cursor` scoped to authenticated `tenantId`.
- **Android Worker ([SyncWorker.java](file:///e:/Dukaanzaar_Android_Source/Dukaanzaar/app/src/main/java/pk/dukaanzaar/pos/SyncWorker.java)):**
  - Normalizes URL (`normalizeBaseSyncUrl`, eliminating `/push/push`).
  - Checks network via `ConnectivityManager` (`isNetworkAvailable`).
  - Enforces HTTPS for non-local / `PRODUCTION` URLs (`isTransportSecure`).
  - Applies remote batches atomically in `Store.applyRemoteSyncBatch()` (`PRODUCT_UPSERT`, `STOCK_ADJUSTMENT`, `SALE`, `RETURN`, `CUSTOMER_UPSERT`, `SETTING_UPDATE`) with local-echo skip and transactional `sync_cursor` update.
  - Blocks unsafe logout in `MainActivity.signOut()` when unsynchronized transactions exist.

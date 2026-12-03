package pk.dukaanzaar.pos;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

public class SyncWorker extends Worker {

    static final String DEFAULT_SYNC_BASE_URL = "http://10.0.2.2:3000/api/sync";
    static final String DEFAULT_PROD_SYNC_BASE_URL = "https://dukaanzaar.netlify.app/api/sync";
    private static final long BASE_BACKOFF_MS = 30_000L;
    private static final long MAX_BACKOFF_MS = 3_600_000L;
    private static final int MAX_PULL_PAGES = 20;

    interface HttpTransport {
        HttpResponse execute(String method, String url, String body, String opId, String eventType,
                             String tenantId, String branchId, String authToken);
    }

    static final class HttpResponse {
        final int statusCode;
        final String body;
        final String error;

        HttpResponse(int statusCode, String body, String error) {
            this.statusCode = statusCode;
            this.body = body;
            this.error = error;
        }
    }

    private final HttpTransport transport;

    public SyncWorker(@NonNull Context context, @NonNull WorkerParameters workerParams) {
        this(context, workerParams, new UrlConnectionTransport());
    }

    SyncWorker(@NonNull Context context, @NonNull WorkerParameters workerParams, HttpTransport transport) {
        super(context, workerParams);
        this.transport = transport;
    }

    static String normalizeBaseSyncUrl(String rawUrl) {
        String url = (rawUrl == null || rawUrl.trim().isEmpty()) ? DEFAULT_SYNC_BASE_URL : rawUrl.trim();
        while (url.endsWith("/")) {
            url = url.substring(0, url.length() - 1);
        }
        if (url.endsWith("/push")) {
            url = url.substring(0, url.length() - "/push".length());
        } else if (url.endsWith("/pull")) {
            url = url.substring(0, url.length() - "/pull".length());
        }
        while (url.endsWith("/")) {
            url = url.substring(0, url.length() - 1);
        }
        return url.isEmpty() ? DEFAULT_SYNC_BASE_URL : url;
    }

    static boolean isLocalDevUrl(String url) {
        if (url == null) return false;
        String lower = url.toLowerCase();
        return lower.startsWith("http://10.0.2.2")
                || lower.startsWith("http://localhost")
                || lower.startsWith("http://127.0.0.1");
    }

    static boolean isTransportSecure(String baseUrl, String envMode) {
        if (baseUrl == null || baseUrl.trim().isEmpty()) return false;
        if (baseUrl.toLowerCase().startsWith("https://")) return true;
        if ("PRODUCTION".equalsIgnoreCase(envMode)) return false;
        return isLocalDevUrl(baseUrl);
    }

    static long computeBackoffMs(int retryCount) {
        int exp = Math.max(0, Math.min(retryCount, 10));
        long delay = BASE_BACKOFF_MS * (1L << exp);
        return Math.min(delay, MAX_BACKOFF_MS);
    }

    static boolean isNetworkAvailable(Context context) {
        try {
            ConnectivityManager cm = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return true;
            Network active = cm.getActiveNetwork();
            if (active == null) return false;
            NetworkCapabilities caps = cm.getNetworkCapabilities(active);
            return caps != null && (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                    || caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
                    || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET));
        } catch (Exception e) {
            return true;
        }
    }

    @NonNull
    @Override
    public Result doWork() {
        if (!isNetworkAvailable(getApplicationContext())) {
            return Result.retry();
        }
        Store store = new Store(getApplicationContext());
        try {
            boolean ok = runSync(store, transport);
            return ok ? Result.success() : Result.retry();
        } finally {
            store.close();
        }
    }

    static boolean runSync(Store store, HttpTransport transport) {
        SQLiteDatabase db = store.getWritableDatabase();
        String envMode = store.getSetting("sync_env_mode", "DEV");
        String defaultUrl = "PRODUCTION".equalsIgnoreCase(envMode) ? DEFAULT_PROD_SYNC_BASE_URL : DEFAULT_SYNC_BASE_URL;
        String baseUrl = normalizeBaseSyncUrl(store.getSetting("backend_url", defaultUrl));

        if (!isTransportSecure(baseUrl, envMode)) {
            store.setSetting("last_sync_error", "HTTPS is required for non-local production sync URLs.");
            return false;
        }

        String tenantId = store.getSetting("tenant_id", "T-001");
        String branchId = store.getSetting("branch_id", "");
        String authToken = store.getSetting("sync_auth_token", "");

        String pushUrl = baseUrl + "/push";
        String pullUrl = baseUrl + "/pull";

        boolean hasRetryableErrors = false;
        String lastError = "";
        long now = System.currentTimeMillis();

        // 1. Push eligible local outbox events (PENDING, or ERROR past next_retry_at)
        try (Cursor c = db.rawQuery(
                "SELECT id, operation_id, event_type, payload, retry_count FROM outbox " +
                "WHERE status='PENDING' OR (status='ERROR' AND next_retry_at <= ?) " +
                "ORDER BY created ASC",
                new String[]{String.valueOf(now)})) {
            while (c.moveToNext()) {
                long outboxId = c.getLong(0);
                String opId = c.getString(1);
                String eventType = c.getString(2);
                String payload = c.getString(3);
                int retryCount = c.getInt(4);

                HttpResponse resp = transport.execute("POST", pushUrl, payload, opId, eventType, tenantId, branchId, authToken);

                if (resp.statusCode >= 200 && resp.statusCode < 300) {
                    ContentValues cv = new ContentValues();
                    cv.put("status", "SYNCED");
                    cv.put("last_error", "");
                    db.update("outbox", cv, "id=?", new String[]{String.valueOf(outboxId)});
                    handlePushSuccessMetadata(store, eventType, payload, resp.body);
                } else if (resp.statusCode == 409) {
                    String errMsg = resp.body != null && !resp.body.isEmpty() ? resp.body : "409 Conflict";
                    store.recordOutboxConflict(outboxId, opId, eventType, payload, errMsg);
                } else {
                    int nextRetryCount = retryCount + 1;
                    long nextRetryAt = System.currentTimeMillis() + computeBackoffMs(nextRetryCount);
                    String errMsg = resp.error != null ? resp.error : ("HTTP " + resp.statusCode);
                    lastError = errMsg;
                    ContentValues cv = new ContentValues();
                    cv.put("status", "ERROR");
                    cv.put("retry_count", nextRetryCount);
                    cv.put("next_retry_at", nextRetryAt);
                    cv.put("last_error", errMsg);
                    db.update("outbox", cv, "id=?", new String[]{String.valueOf(outboxId)});
                    hasRetryableErrors = true;
                }
            }
        }

        // 2. Pull remote events with pagination & atomic cursor persistence
        boolean pullSuccess = pullEvents(pullUrl, store, transport, tenantId, branchId, authToken);
        if (!pullSuccess) {
            hasRetryableErrors = true;
            if (lastError.isEmpty()) lastError = "Remote pull failed or returned non-200 status";
        }

        store.setSetting("last_sync_error", lastError);
        return !hasRetryableErrors;
    }

    private static void handlePushSuccessMetadata(Store store, String eventType, String payload, String respBody) {
        if (!"SALE".equalsIgnoreCase(eventType) || respBody == null || respBody.trim().isEmpty()) return;
        try {
            JSONObject respJson = new JSONObject(respBody);
            String publicBillUrl = respJson.optString("public_bill_url", "");
            if (!publicBillUrl.isEmpty() && !"null".equalsIgnoreCase(publicBillUrl)) {
                JSONObject reqJson = new JSONObject(payload);
                long saleId = reqJson.optLong("sale_id", 0);
                if (saleId > 0) {
                    store.saveSyncedBillUrl(saleId, publicBillUrl);
                }
            }
        } catch (Exception ignored) {
        }
    }

    private static boolean pullEvents(String pullUrl, Store store, HttpTransport transport,
                                      String tenantId, String branchId, String authToken) {
        String cursor = store.getSetting("sync_cursor", "");
        for (int page = 0; page < MAX_PULL_PAGES; page++) {
            try {
                String targetUrl = pullUrl;
                if (cursor != null && !cursor.isEmpty()) {
                    targetUrl = pullUrl + "?cursor=" + URLEncoder.encode(cursor, "UTF-8");
                }
                HttpResponse resp = transport.execute("GET", targetUrl, null, null, null, tenantId, branchId, authToken);
                if (resp.statusCode != 200 || resp.body == null) {
                    return false;
                }
                String nextCursor = store.applyRemoteSyncBatch(resp.body);
                if (nextCursor == null || nextCursor.equals(cursor)) {
                    return true;
                }
                cursor = nextCursor;
            } catch (Exception e) {
                return false;
            }
        }
        return true;
    }

    private static final class UrlConnectionTransport implements HttpTransport {
        @Override
        public HttpResponse execute(String method, String targetUrl, String body, String opId, String eventType,
                                    String tenantId, String branchId, String authToken) {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(targetUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod(method);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(20000);
                conn.setRequestProperty("Content-Type", "application/json");
                if (tenantId != null && !tenantId.isEmpty()) {
                    conn.setRequestProperty("X-Tenant-ID", tenantId);
                }
                if (branchId != null && !branchId.isEmpty()) {
                    conn.setRequestProperty("X-Branch-ID", branchId);
                }
                if (authToken != null && !authToken.isEmpty()) {
                    conn.setRequestProperty("Authorization", "Bearer " + authToken);
                }
                if (opId != null && !opId.isEmpty()) {
                    conn.setRequestProperty("X-Operation-ID", opId);
                }
                if (eventType != null && !eventType.isEmpty()) {
                    conn.setRequestProperty("X-Event-Type", eventType);
                }

                if ("POST".equalsIgnoreCase(method) && body != null) {
                    conn.setDoOutput(true);
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(body.getBytes(StandardCharsets.UTF_8));
                    }
                }

                int code = conn.getResponseCode();
                InputStream is = (code >= 200 && code < 400) ? conn.getInputStream() : conn.getErrorStream();
                String respBody = readAll(is);
                return new HttpResponse(code, respBody, null);
            } catch (Exception e) {
                return new HttpResponse(0, "", e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName());
            } finally {
                if (conn != null) conn.disconnect();
            }
        }

        private String readAll(InputStream is) {
            if (is == null) return "";
            try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = br.readLine()) != null) {
                    sb.append(line);
                }
                return sb.toString();
            } catch (Exception e) {
                return "";
            }
        }
    }
}

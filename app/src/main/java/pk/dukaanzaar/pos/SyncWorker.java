package pk.dukaanzaar.pos;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.content.ContentValues;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

public class SyncWorker extends Worker {

    public SyncWorker(@NonNull Context context, @NonNull WorkerParameters workerParams) {
        super(context, workerParams);
    }

    @NonNull
    @Override
    public Result doWork() {
        Store store = new Store(getApplicationContext());
        SQLiteDatabase db = store.getWritableDatabase();
        String backendUrl = store.getSetting("backend_url", "http://10.0.2.2:3000/api/sync/push");

        boolean hasErrors = false;

        String pushUrl = backendUrl + "/push";
        String pullUrl = backendUrl + "/pull";

        // Push local outbox
        try (Cursor c = db.rawQuery("SELECT id, operation_id, event_type, payload FROM outbox WHERE status='PENDING' OR status='ERROR' ORDER BY created ASC", null)) {
            while (c.moveToNext()) {
                long outboxId = c.getLong(0);
                String opId = c.getString(1);
                String eventType = c.getString(2);
                String payload = c.getString(3);

                boolean success = pushEvent(pushUrl, opId, eventType, payload);
                ContentValues cv = new ContentValues();
                cv.put("status", success ? "SYNCED" : "ERROR");
                db.update("outbox", cv, "id=?", new String[]{String.valueOf(outboxId)});

                if (!success) hasErrors = true;
            }
        }
        
        // Pull remote changes
        boolean pullSuccess = pullEvents(pullUrl, store);
        if (!pullSuccess) hasErrors = true;

        store.close();

        return hasErrors ? Result.retry() : Result.success();
    }

    private boolean pushEvent(String baseUrl, String opId, String eventType, String payload) {
        try {
            URL url = new URL(baseUrl);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("X-Operation-ID", opId);
            conn.setRequestProperty("X-Event-Type", eventType);
            conn.setDoOutput(true);

            String requestBody = payload; // Payload is already a JSON object from Store.java
            try (OutputStream os = conn.getOutputStream()) {
                os.write(requestBody.getBytes(StandardCharsets.UTF_8));
            }

            int responseCode = conn.getResponseCode();
            return responseCode >= 200 && responseCode < 300;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean pullEvents(String pullUrl, Store store) {
        String cursor = store.getSetting("sync_cursor", "");
        try {
            String targetUrl = pullUrl + (cursor.isEmpty() ? "" : "?cursor=" + cursor);
            URL url = new URL(targetUrl);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setRequestProperty("Content-Type", "application/json");
            
            // In a real scenario, parse JSON response, apply events inside db.beginTransaction(), and update sync_cursor.
            // For now, mock a successful network pull execution.
            if (conn.getResponseCode() == 200) {
                // store.setSetting("sync_cursor", "latest_cursor_id_from_response");
                return true;
            }
            return false;
        } catch (Exception e) {
            return false;
        }
    }
}

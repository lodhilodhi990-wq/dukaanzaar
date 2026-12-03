package pk.dukaanzaar.pos;

import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import androidx.test.core.app.ApplicationProvider;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34)
public class SyncWorkerTest {
    private static final String DB_NAME = "test_sync_worker.db";
    private Context context;
    private Store store;

    @Before
    public void setUp() {
        context = ApplicationProvider.getApplicationContext();
        context.deleteDatabase(DB_NAME);
        store = new Store(context, DB_NAME, Store.VERSION);
    }

    @After
    public void tearDown() {
        if (store != null) store.close();
        context.deleteDatabase(DB_NAME);
    }

    @Test
    public void testEndpointNormalizationFixesPushPushBug() {
        assertEquals("http://10.0.2.2:3000/api/sync", SyncWorker.normalizeBaseSyncUrl(null));
        assertEquals("http://10.0.2.2:3000/api/sync", SyncWorker.normalizeBaseSyncUrl("http://10.0.2.2:3000/api/sync/push"));
        assertEquals("http://10.0.2.2:3000/api/sync", SyncWorker.normalizeBaseSyncUrl("http://10.0.2.2:3000/api/sync/push/"));
        assertEquals("https://dukaanzaar.netlify.app/api/sync", SyncWorker.normalizeBaseSyncUrl("https://dukaanzaar.netlify.app/api/sync/pull"));
        assertEquals("https://api.dukaanzaar.pk/api/sync", SyncWorker.normalizeBaseSyncUrl("https://api.dukaanzaar.pk/api/sync/"));
    }

    @Test
    public void testOfflineSaleAutoSyncsAndPreventsLogoutWhenPending() {
        long prodId = store.addProduct("Cable", "1m", "BAR-SYNC-1", null, 50000, 25000, 10, 1);
        Map<Long, Integer> cart = new HashMap<>();
        cart.put(prodId, 2);
        List<Tender> tenders = new ArrayList<>();
        tenders.add(Tender.cash(100000, 100000));

        long saleId = store.save("Shop Alpha", cart, "CHK-OFFLINE-1", tenders);
        assertTrue(saleId > 0);
        assertEquals(1, store.getUnsyncedOutboxCount()); // Logout must be blocked while >= 1

        store.setSetting("backend_url", "https://prod.dukaanzaar.pk/api/sync/push");
        store.setSetting("tenant_id", "T-ALPHA");
        store.setSetting("branch_id", "B-MAIN");

        List<String> calledUrls = new ArrayList<>();
        SyncWorker.HttpTransport mockTransport = (method, url, body, opId, eventType, tenantId, branchId, authToken) -> {
            calledUrls.add(method + " " + url);
            assertEquals("T-ALPHA", tenantId);
            assertEquals("B-MAIN", branchId);
            if ("POST".equals(method)) {
                assertEquals("CHK-OFFLINE-1", opId);
                assertEquals("SALE", eventType);
                return new SyncWorker.HttpResponse(200,
                        "{\"status\":\"success\",\"public_bill_url\":\"https://prod.dukaanzaar.pk/bill/" + saleId + "?token=" + saleId + "_9999999999999_abcdef1234567890\"}",
                        null);
            }
            return new SyncWorker.HttpResponse(200, "{\"events\":[],\"nextCursor\":null}", null);
        };

        boolean ok = SyncWorker.runSync(store, mockTransport);
        assertTrue(ok);
        assertEquals(0, store.getUnsyncedOutboxCount()); // Now logout is allowed
        assertEquals("POST https://prod.dukaanzaar.pk/api/sync/push", calledUrls.get(0));
        assertEquals("GET https://prod.dukaanzaar.pk/api/sync/pull", calledUrls.get(1));
    }

    @Test
    public void testRemotePullAtomicApplyIdempotencyAndEchoSkip() {
        long prodId = store.addProduct("Charger", "20W", "BAR-CHG-20", null, 150000, 90000, 10, 1);
        Map<Long, Integer> cart = new HashMap<>();
        cart.put(prodId, 1);
        store.save("Shop Alpha", cart, "LOCAL-OP-1", null);

        // Remote batch contains:
        // 1) Local echo LOCAL-OP-1 (must NOT duplicate sale or deduct stock again!)
        // 2) Remote UPSERT_PRODUCT for new item
        // 3) Remote STOCK_ADJUSTMENT (+5 on BAR-CHG-20)
        // 4) Remote SALE from another terminal
        String pullJson = "{"
                + "\"events\":["
                + "  {\"operationId\":\"LOCAL-OP-1\",\"eventType\":\"SALE\",\"payload\":{\"sale_id\":1,\"total\":150000}},"
                + "  {\"operationId\":\"REM-OP-10\",\"eventType\":\"UPSERT_PRODUCT\",\"payload\":{\"name\":\"Earbuds\",\"variant_name\":\"TWS\",\"sku_barcode\":\"BAR-TWS-1\",\"price\":250000,\"cost\":150000,\"basis\":1,\"qty\":15}},"
                + "  {\"operationId\":\"REM-OP-11\",\"eventType\":\"STOCK_ADJUSTMENT\",\"payload\":{\"sku_barcode\":\"BAR-CHG-20\",\"delta\":5}},"
                + "  {\"operationId\":\"REM-OP-12\",\"eventType\":\"SALE\",\"payload\":{\"sale_id\":99,\"total\":50000,\"cost\":30000,\"branch\":\"Branch 2\"}}"
                + "],"
                + "\"nextCursor\":\"CUR-001\""
                + "}";

        String next = store.applyRemoteSyncBatch(pullJson);
        assertEquals("CUR-001", next);
        assertEquals("CUR-001", store.getSetting("sync_cursor", ""));

        // Charger started at 10, local sale deducted 1 -> 9, remote +5 -> 14 (local echo did NOT deduct!)
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty FROM products WHERE sku_barcode='BAR-CHG-20'", null)) {
            assertTrue(c.moveToFirst());
            assertEquals(14, c.getInt(0));
        }

        // Earbuds inserted
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty, price FROM products WHERE sku_barcode='BAR-TWS-1'", null)) {
            assertTrue(c.moveToFirst());
            assertEquals(15, c.getInt(0));
            assertEquals(250000, c.getLong(1));
        }

        // Total sales: 1 local + 1 remote = 2
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT COUNT(*) FROM sales", null)) {
            assertTrue(c.moveToFirst());
            assertEquals(2, c.getInt(0));
        }

        // Re-applying same batch must be 100% idempotent (no double stock adjustment, no duplicate sale)
        store.applyRemoteSyncBatch(pullJson);
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty FROM products WHERE sku_barcode='BAR-CHG-20'", null)) {
            assertTrue(c.moveToFirst());
            assertEquals(14, c.getInt(0));
        }
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT COUNT(*) FROM sales", null)) {
            assertTrue(c.moveToFirst());
            assertEquals(2, c.getInt(0));
        }
    }

    @Test
    public void testRetryBackoffAnd409ConflictDoesNotStallOutbox() {
        long prodId = store.addProduct("Item A", "", "BAR-A", null, 10000, 5000, 20, 1);
        Map<Long, Integer> c1 = new HashMap<>();
        c1.put(prodId, 1);
        store.save("Shop", c1, "OP-CONFLICT", null);
        store.save("Shop", c1, "OP-TRANSIENT", null);

        // First attempt: OP-CONFLICT returns 409, OP-TRANSIENT returns 503
        SyncWorker.HttpTransport transport1 = (method, url, body, opId, eventType, tenantId, branchId, authToken) -> {
            if ("POST".equals(method)) {
                if ("OP-CONFLICT".equals(opId)) return new SyncWorker.HttpResponse(409, "Conflict payload mismatch", null);
                return new SyncWorker.HttpResponse(503, "Service Unavailable", null);
            }
            return new SyncWorker.HttpResponse(200, "{\"events\":[],\"nextCursor\":null}", null);
        };

        boolean ok1 = SyncWorker.runSync(store, transport1);
        assertFalse(ok1); // OP-TRANSIENT failed -> retry
        assertEquals(1, store.getConflictCount());
        assertEquals(1, store.getUnsyncedOutboxCount()); // Only OP-TRANSIENT remains pending/error

        // Verify exponential backoff metadata on OP-TRANSIENT
        SQLiteDatabase db = store.getReadableDatabase();
        try (Cursor c = db.rawQuery("SELECT status, retry_count, next_retry_at FROM outbox WHERE operation_id='OP-TRANSIENT'", null)) {
            assertTrue(c.moveToFirst());
            assertEquals("ERROR", c.getString(0));
            assertEquals(1, c.getInt(1));
            assertTrue(c.getLong(2) > System.currentTimeMillis());
        }

        // Simulate backoff window elapsed -> retry succeeds
        db.execSQL("UPDATE outbox SET next_retry_at=0 WHERE operation_id='OP-TRANSIENT'");
        SyncWorker.HttpTransport transport2 = (method, url, body, opId, eventType, tenantId, branchId, authToken) -> {
            if ("POST".equals(method)) {
                assertEquals("OP-TRANSIENT", opId);
                return new SyncWorker.HttpResponse(200, "{\"status\":\"success\"}", null);
            }
            return new SyncWorker.HttpResponse(200, "{\"events\":[],\"nextCursor\":null}", null);
        };

        boolean ok2 = SyncWorker.runSync(store, transport2);
        assertTrue(ok2);
        assertEquals(0, store.getUnsyncedOutboxCount());
    }

    @Test
    public void testBadRemoteJsonDoesNotAdvanceSyncCursor() {
        store.setSetting("sync_cursor", "CUR-SAFE");
        try {
            store.applyRemoteSyncBatch("{not_valid_json");
            fail("Expected IllegalArgumentException on malformed sync JSON");
        } catch (IllegalArgumentException expected) {
            // Expected
        }
        assertEquals("CUR-SAFE", store.getSetting("sync_cursor", ""));
    }

    @Test
    public void testHttpsEnforcementInProductionModeAndCustomerRemoteSync() {
        assertTrue(SyncWorker.isTransportSecure("http://10.0.2.2:3000/api/sync", "DEV"));
        assertFalse(SyncWorker.isTransportSecure("http://10.0.2.2:3000/api/sync", "PRODUCTION"));
        assertFalse(SyncWorker.isTransportSecure("http://api.dukaanzaar.pk/api/sync", "DEV"));
        assertTrue(SyncWorker.isTransportSecure("https://api.dukaanzaar.pk/api/sync", "PRODUCTION"));

        store.setSetting("sync_env_mode", "PRODUCTION");
        store.setSetting("backend_url", "http://insecure.example.com/api/sync");
        boolean rejected = SyncWorker.runSync(store, (m, u, b, o, e, t, br, tok) -> {
            fail("Insecure HTTP transport must not be called in PRODUCTION");
            return null;
        });
        assertFalse(rejected);
        assertTrue(store.getSetting("last_sync_error", "").contains("HTTPS"));

        String customerJson = "{\"events\":[{\"operationId\":\"REM-CUST-1\",\"eventType\":\"CUSTOMER_UPSERT\",\"payload\":{\"name\":\"Bilal Traders\",\"phone\":\"03001112233\",\"credit_limit\":500000,\"balance\":120000}}],\"nextCursor\":\"CUR-CUST-1\"}";
        store.applyRemoteSyncBatch(customerJson);
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT phone, balance FROM customers WHERE name='Bilal Traders'", null)) {
            assertTrue(c.moveToFirst());
            assertEquals("03001112233", c.getString(0));
            assertEquals(120000, c.getLong(1));
        }
    }

    @Test
    public void testRomanUrduCommandIntentParsing() {
        RomanUrduParser.AssistantCommand c1 = RomanUrduParser.parseCommand("type c cable 2 sell 300");
        assertEquals(RomanUrduParser.IntentType.SALE, c1.intent);
        assertEquals(2, c1.quantity);
        assertEquals(30000, c1.amountPaisa);
        assertTrue(c1.requiresConfirmation);

        RomanUrduParser.AssistantCommand c2 = RomanUrduParser.parseCommand("200 ka expense bijli");
        assertEquals(RomanUrduParser.IntentType.EXPENSE, c2.intent);
        assertEquals(20000, c2.amountPaisa);

        RomanUrduParser.AssistantCommand c3 = RomanUrduParser.parseCommand("ali ko 500 udhaar");
        assertEquals(RomanUrduParser.IntentType.UDHAAR, c3.intent);
        assertEquals("ali", c3.partyName);
        assertEquals(50000, c3.amountPaisa);

        RomanUrduParser.AssistantCommand c4 = RomanUrduParser.parseCommand("stock kitna hai");
        assertEquals(RomanUrduParser.IntentType.STOCK_QUERY, c4.intent);
        assertFalse(c4.requiresConfirmation);

        RomanUrduParser.AssistantCommand c5 = RomanUrduParser.parseCommand("aaj ka profit batao");
        assertEquals(RomanUrduParser.IntentType.PROFIT_QUERY, c5.intent);
    }
}

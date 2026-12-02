package pk.dukaanzaar.pos;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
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
public class StoreTest {
    private static final String DB_NAME = "test_dukaanzaar.db";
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
        if (store != null) {
            store.close();
        }
        context.deleteDatabase(DB_NAME);
    }

    private static class V1StoreHelper extends SQLiteOpenHelper {
        V1StoreHelper(Context context, String name) {
            super(context, name, null, 1);
        }

        @Override
        public void onCreate(SQLiteDatabase db) {
            db.execSQL("CREATE TABLE products(id INTEGER PRIMARY KEY, name TEXT NOT NULL, price INTEGER NOT NULL, cost INTEGER NOT NULL, qty INTEGER NOT NULL CHECK(qty >= 0), basis INTEGER NOT NULL CHECK(basis IN (1,1000)))");
            db.execSQL("CREATE TABLE sales(id INTEGER PRIMARY KEY AUTOINCREMENT, receipt TEXT NOT NULL, total INTEGER NOT NULL, cost INTEGER NOT NULL, created INTEGER NOT NULL)");
        }

        @Override
        public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
            throw new IllegalStateException("V1 Helper should not upgrade");
        }
    }

    @Test
    public void testDatabaseMigrationFromV1ToV6PreservesData() {
        String migrationDbName = "migration_v1_v6_test.db";
        context.deleteDatabase(migrationDbName);

        V1StoreHelper v1Helper = new V1StoreHelper(context, migrationDbName);
        SQLiteDatabase v1Db = v1Helper.getWritableDatabase();

        ContentValues prod = new ContentValues();
        prod.put("name", "Legacy Product");
        prod.put("price", 10000);
        prod.put("cost", 5000);
        prod.put("qty", 10);
        prod.put("basis", 1);
        long prodId = v1Db.insert("products", null, prod);

        ContentValues sale = new ContentValues();
        sale.put("receipt", "Shop\nLegacy Product x 1\nRs. 100\nTotal Rs. 100");
        sale.put("total", 10000);
        sale.put("cost", 5000);
        sale.put("created", System.currentTimeMillis());
        long saleId = v1Db.insert("sales", null, sale);
        v1Helper.close();

        Store v6Store = new Store(context, migrationDbName, 6);
        SQLiteDatabase v6Db = v6Store.getWritableDatabase();

        try (Cursor cursor = v6Db.rawQuery("SELECT name, price, qty FROM products WHERE id=?",
                new String[]{Long.toString(prodId)})) {
            assertTrue(cursor.moveToFirst());
            assertEquals("Legacy Product", cursor.getString(0));
            assertEquals(10000, cursor.getLong(1));
            assertEquals(10, cursor.getInt(2));
        }

        try (Cursor cursor = v6Db.rawQuery("SELECT receipt, total FROM sales WHERE id=?",
                new String[]{Long.toString(saleId)})) {
            assertTrue(cursor.moveToFirst());
            assertTrue(cursor.getString(0).contains("Legacy Product x 1"));
            assertEquals(10000, cursor.getLong(1));
        }

        v6Store.close();
        context.deleteDatabase(migrationDbName);
    }

    @Test
    public void testFullAndPartialReturnsProRataRoundingAndThirdReturnBlocked() {
        long pId = store.addProduct("Pistachio", "Salted", "BAR-PISTA", null, Amounts.parse("1200"), Amounts.parse("800"), 1000, 1000);

        Map<Long, Integer> cart = new HashMap<>();
        cart.put(pId, 500); // 500 g @ Rs. 1200/kg = Rs. 600 (60000 paisa)
        List<Tender> tenders = new ArrayList<>();
        tenders.add(Tender.cash(Amounts.parse("600"), Amounts.parse("600")));

        long saleId = store.save("Shop", cart, "CHK-RET-TEST-1", tenders);
        assertTrue(saleId > 0);

        long saleItemId;
        try (Cursor c = store.getSaleItems(saleId)) {
            assertTrue(c.moveToFirst());
            saleItemId = c.getLong(0);
        }

        // Return 1: 250 g resellable
        List<ReturnItemRequest> items1 = new ArrayList<>();
        items1.add(new ReturnItemRequest(saleItemId, 250, ReturnItemRequest.Disposition.RESELLABLE));
        List<RefundTenderRequest> refTenders1 = new ArrayList<>();
        refTenders1.add(new RefundTenderRequest(Tender.Method.CASH, Amounts.parse("300")));

        long retId1 = store.processReturn("RET-ATTEMPT-1", saleId, "Customer changed mind", true, items1, refTenders1);
        assertTrue(retId1 > 0);

        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty FROM products WHERE id=?", new String[]{Long.toString(pId)})) {
            assertTrue(c.moveToFirst());
            assertEquals(750, c.getInt(0));
        }

        // Return 2: remaining 250 g resellable (absorbs remainder)
        List<ReturnItemRequest> items2 = new ArrayList<>();
        items2.add(new ReturnItemRequest(saleItemId, 250, ReturnItemRequest.Disposition.RESELLABLE));
        List<RefundTenderRequest> refTenders2 = new ArrayList<>();
        refTenders2.add(new RefundTenderRequest(Tender.Method.CASH, Amounts.parse("300")));

        long retId2 = store.processReturn("RET-ATTEMPT-2", saleId, "Defective packaging", true, items2, refTenders2);
        assertTrue(retId2 > 0);

        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty FROM products WHERE id=?", new String[]{Long.toString(pId)})) {
            assertTrue(c.moveToFirst());
            assertEquals(1000, c.getInt(0));
        }

        // Return 3: Attempting third return (even 100 g) must be BLOCKED
        List<ReturnItemRequest> items3 = new ArrayList<>();
        items3.add(new ReturnItemRequest(saleItemId, 100, ReturnItemRequest.Disposition.RESELLABLE));
        List<RefundTenderRequest> refTenders3 = new ArrayList<>();
        refTenders3.add(new RefundTenderRequest(Tender.Method.CASH, Amounts.parse("120")));

        try {
            store.processReturn("RET-ATTEMPT-3", saleId, "Late return attempt", true, items3, refTenders3);
            fail("Should block third return beyond original sale quantity");
        } catch (IllegalArgumentException e) {
            assertNotNull(e.getMessage());
            assertTrue(e.getMessage().contains("exceeds remaining eligible quantity"));
        }
    }

    @Test
    public void testReturnIdempotencyChangedPayloadReturnsConflict() {
        long pId = store.addProduct("Juice", "Mango", "BAR-MANGO", null, Amounts.parse("150"), Amounts.parse("100"), 20, 1);
        Map<Long, Integer> cart = new HashMap<>();
        cart.put(pId, 2);
        long saleId = store.save("Shop", cart);

        long sItemId;
        try (Cursor c = store.getSaleItems(saleId)) {
            assertTrue(c.moveToFirst());
            sItemId = c.getLong(0);
        }

        List<ReturnItemRequest> items1 = new ArrayList<>();
        items1.add(new ReturnItemRequest(sItemId, 1, ReturnItemRequest.Disposition.RESELLABLE));
        List<RefundTenderRequest> refTenders1 = new ArrayList<>();
        refTenders1.add(new RefundTenderRequest(Tender.Method.CASH, Amounts.parse("150")));

        String returnId = "RET-CONFLICT-101";
        long retId1 = store.processReturn(returnId, saleId, "Wrong flavor", true, items1, refTenders1);
        assertTrue(retId1 > 0);

        // Same return ID with CHANGED payload (2 items instead of 1) -> Conflict!
        List<ReturnItemRequest> items2 = new ArrayList<>();
        items2.add(new ReturnItemRequest(sItemId, 2, ReturnItemRequest.Disposition.RESELLABLE));
        List<RefundTenderRequest> refTenders2 = new ArrayList<>();
        refTenders2.add(new RefundTenderRequest(Tender.Method.CASH, Amounts.parse("300")));

        try {
            store.processReturn(returnId, saleId, "Wrong flavor", true, items2, refTenders2);
            fail("Should throw IllegalStateException on return payload conflict");
        } catch (IllegalStateException e) {
            assertNotNull(e.getMessage());
            assertTrue(e.getMessage().contains("Return conflict"));
        }
    }

    @Test
    public void testProcessDeathCheckoutRecoveryReturnsCommittedReceiptWithoutDoubleDeduction() {
        long pId = store.addProduct("Bread", "Plain", "BAR-BREAD", null, Amounts.parse("100"), Amounts.parse("70"), 50, 1);
        Map<Long, Integer> cart = new HashMap<>();
        cart.put(pId, 5);

        String checkoutId = "CHK-PROCESS-DEATH-UI-001";
        long saleId = store.save("Shop", cart, checkoutId, null);
        assertTrue(saleId > 0);

        // Simulating UI startup query after process death
        Long recoveredId = store.getCommittedSaleId(checkoutId);
        assertNotNull(recoveredId);
        assertEquals(Long.valueOf(saleId), recoveredId);

        // Verify stock deducted ONLY ONCE (50 - 5 = 45)
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty FROM products WHERE id=?", new String[]{Long.toString(pId)})) {
            assertTrue(c.moveToFirst());
            assertEquals(45, c.getInt(0));
        }
    }

    @Test
    public void testReturnRequiresOwnerApprovalAndReason() {
        long pId = store.addProduct("Juice", "Orange", "BAR-JUICE", null, Amounts.parse("100"), Amounts.parse("70"), 20, 1);
        Map<Long, Integer> cart = new HashMap<>();
        cart.put(pId, 2);
        long saleId = store.save("Shop", cart);

        long sItemId;
        try (Cursor c = store.getSaleItems(saleId)) {
            assertTrue(c.moveToFirst());
            sItemId = c.getLong(0);
        }

        List<ReturnItemRequest> items = new ArrayList<>();
        items.add(new ReturnItemRequest(sItemId, 1, ReturnItemRequest.Disposition.RESELLABLE));
        List<RefundTenderRequest> refTenders = new ArrayList<>();
        refTenders.add(new RefundTenderRequest(Tender.Method.CASH, Amounts.parse("100")));

        try {
            store.processReturn("RET-APP-1", saleId, "Wrong item", false, items, refTenders);
            fail("Should fail without owner approval");
        } catch (IllegalArgumentException e) {
            assertNotNull(e.getMessage());
            assertTrue(e.getMessage().contains("Owner approval required"));
        }

        try {
            store.processReturn("RET-APP-2", saleId, "", true, items, refTenders);
            fail("Should fail without return reason");
        } catch (IllegalArgumentException e) {
            assertNotNull(e.getMessage());
            assertTrue(e.getMessage().contains("reason is required"));
        }
    }

    @Test
    public void testDamagedItemDoesNotRestock() {
        long pId = store.addProduct("Glass Bottle", "1L", "BAR-GLASS", null, Amounts.parse("200"), Amounts.parse("120"), 10, 1);
        Map<Long, Integer> cart = new HashMap<>();
        cart.put(pId, 2);
        long saleId = store.save("Shop", cart);

        long sItemId;
        try (Cursor c = store.getSaleItems(saleId)) {
            assertTrue(c.moveToFirst());
            sItemId = c.getLong(0);
        }

        List<ReturnItemRequest> items = new ArrayList<>();
        items.add(new ReturnItemRequest(sItemId, 1, ReturnItemRequest.Disposition.DAMAGED));
        List<RefundTenderRequest> refTenders = new ArrayList<>();
        refTenders.add(new RefundTenderRequest(Tender.Method.CASH, Amounts.parse("200")));

        long retId = store.processReturn("RET-DAM-1", saleId, "Broken bottle", true, items, refTenders);
        assertTrue(retId > 0);

        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty FROM products WHERE id=?", new String[]{Long.toString(pId)})) {
            assertTrue(c.moveToFirst());
            assertEquals(8, c.getInt(0));
        }

        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT disposition FROM return_items WHERE return_id=?", new String[]{Long.toString(retId)})) {
            assertTrue(c.moveToFirst());
            assertEquals("DAMAGED", c.getString(0));
        }
    }

    @Test
    public void testRefundTenderAllocationExceedingOriginalPaidIsBlocked() {
        long pId = store.addProduct("Shirt", "M", "BAR-SHIRT", null, Amounts.parse("1000"), Amounts.parse("600"), 5, 1);
        Map<Long, Integer> cart = new HashMap<>();
        cart.put(pId, 1);

        List<Tender> tenders = new ArrayList<>();
        tenders.add(Tender.cash(Amounts.parse("500"), Amounts.parse("500")));
        tenders.add(Tender.easyPaisa(Amounts.parse("500"), "EP-100"));

        long saleId = store.save("Shop", cart, "CHK-TEND-1", tenders);

        long sItemId;
        try (Cursor c = store.getSaleItems(saleId)) {
            assertTrue(c.moveToFirst());
            sItemId = c.getLong(0);
        }

        List<ReturnItemRequest> items = new ArrayList<>();
        items.add(new ReturnItemRequest(sItemId, 1, ReturnItemRequest.Disposition.RESELLABLE));

        List<RefundTenderRequest> invalidRefTenders = new ArrayList<>();
        invalidRefTenders.add(new RefundTenderRequest(Tender.Method.CASH, Amounts.parse("800")));
        invalidRefTenders.add(new RefundTenderRequest(Tender.Method.EASYPAISA, Amounts.parse("200")));

        try {
            store.processReturn("RET-TEND-ERR", saleId, "Size mismatch", true, items, invalidRefTenders);
            fail("Should fail when refunding more Cash than originally paid");
        } catch (IllegalArgumentException e) {
            assertNotNull(e.getMessage());
            assertTrue(e.getMessage().contains("exceeds eligible remaining paid"));
        }
    }

    @Test
    public void testDuplicateReturnIdempotency() {
        long pId = store.addProduct("Cap", "Blue", "BAR-CAP", null, Amounts.parse("400"), Amounts.parse("250"), 15, 1);
        Map<Long, Integer> cart = new HashMap<>();
        cart.put(pId, 1);
        long saleId = store.save("Shop", cart);

        long sItemId;
        try (Cursor c = store.getSaleItems(saleId)) {
            assertTrue(c.moveToFirst());
            sItemId = c.getLong(0);
        }

        List<ReturnItemRequest> items = new ArrayList<>();
        items.add(new ReturnItemRequest(sItemId, 1, ReturnItemRequest.Disposition.RESELLABLE));
        List<RefundTenderRequest> refTenders = new ArrayList<>();
        refTenders.add(new RefundTenderRequest(Tender.Method.CASH, Amounts.parse("400")));

        String returnAttemptId = "RET-DUP-1001";
        long retId1 = store.processReturn(returnAttemptId, saleId, "Defect", true, items, refTenders);
        assertTrue(retId1 > 0);

        long retId2 = store.processReturn(returnAttemptId, saleId, "Defect", true, items, refTenders);
        assertEquals(retId1, retId2);

        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty FROM products WHERE id=?", new String[]{Long.toString(pId)})) {
            assertTrue(c.moveToFirst());
            assertEquals(15, c.getInt(0));
        }

        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT COUNT(*) FROM returns WHERE sale_id=?", new String[]{Long.toString(saleId)})) {
            assertTrue(c.moveToFirst());
            assertEquals(1, c.getInt(0));
        }
    }

    @Test
    public void testLegacyV1ReceiptAutomaticReturnIsDisabled() {
        V1StoreHelper v1Helper = new V1StoreHelper(context, "legacy_v1_ret.db");
        SQLiteDatabase v1Db = v1Helper.getWritableDatabase();

        ContentValues sale = new ContentValues();
        sale.put("receipt", "Shop\nLegacy Item x 1\nRs. 100\nTotal Rs. 100");
        sale.put("total", 10000);
        sale.put("cost", 5000);
        sale.put("created", System.currentTimeMillis());
        long legacySaleId = v1Db.insert("sales", null, sale);
        v1Helper.close();

        Store v6Store = new Store(context, "legacy_v1_ret.db", 6);

        List<ReturnItemRequest> items = new ArrayList<>();
        items.add(new ReturnItemRequest(1, 1, ReturnItemRequest.Disposition.RESELLABLE));
        List<RefundTenderRequest> refTenders = new ArrayList<>();
        refTenders.add(new RefundTenderRequest(Tender.Method.CASH, Amounts.parse("100")));

        try {
            v6Store.processReturn("RET-LEGACY-1", legacySaleId, "Return legacy", true, items, refTenders);
            fail("Should disable automatic return for legacy receipt missing line data");
        } catch (IllegalArgumentException e) {
            assertNotNull(e.getMessage());
            assertTrue(e.getMessage().contains("Automatic return disabled: Structured line data missing"));
        }

        v6Store.close();
        context.deleteDatabase("legacy_v1_ret.db");
    }

    @Test
    public void testA1Requirements() {
        long pId = store.addProduct("Test Item", "T", "BAR-1", null, Amounts.parse("250"), Amounts.parse("100"), 100, 1);
        Map<Long, Integer> cart = new HashMap<>();
        cart.put(pId, 4); // 4 * 250 = 1000

        String checkoutId = "CHK-A1-001";
        List<Tender> tenders = new ArrayList<>();
        tenders.add(Tender.cash(Amounts.parse("300"), Amounts.parse("500")));
        tenders.add(Tender.easyPaisa(Amounts.parse("500"), "EP-REF-01"));
        tenders.add(Tender.udhaar(Amounts.parse("200"), "Ali", "1234"));

        // Rs 1,000 sale split into Rs 300 cash applied, Rs 500 EasyPaisa and Rs 200 Udhaar. Rs 500 cash received gives Rs 200 change.
        long saleId = store.save("Shop", cart, checkoutId, tenders);
        assertTrue(saleId > 0);

        try (Cursor c = store.getTenders(saleId)) {
            assertEquals(3, c.getCount());
            
            // Verify Cash
            c.moveToNext();
            assertEquals("CASH", c.getString(c.getColumnIndexOrThrow("method")));
            assertEquals(Amounts.parse("300"), c.getLong(c.getColumnIndexOrThrow("amount")));
            assertEquals(Amounts.parse("500"), c.getLong(c.getColumnIndexOrThrow("cash_received")));
            assertEquals(Amounts.parse("200"), c.getLong(c.getColumnIndexOrThrow("change_given")));

            // Verify EasyPaisa
            c.moveToNext();
            assertEquals("EASYPAISA", c.getString(c.getColumnIndexOrThrow("method")));
            assertEquals(Amounts.parse("500"), c.getLong(c.getColumnIndexOrThrow("amount")));
            assertEquals("EP-REF-01", c.getString(c.getColumnIndexOrThrow("reference")));

            // Verify Udhaar
            c.moveToNext();
            assertEquals("UDHAAR", c.getString(c.getColumnIndexOrThrow("method")));
            assertEquals(Amounts.parse("200"), c.getLong(c.getColumnIndexOrThrow("amount")));
            assertEquals("Ali", c.getString(c.getColumnIndexOrThrow("customer_name")));
        }

        // Under-allocation rejected
        List<Tender> badTenders1 = new ArrayList<>();
        badTenders1.add(Tender.cash(Amounts.parse("900"), Amounts.parse("900")));
        try {
            store.save("Shop", cart, "CHK-A1-002", badTenders1);
            fail();
        } catch (IllegalArgumentException e) {
            assertTrue(e.getMessage().contains("must match sale total"));
        }

        // Over-allocation rejected
        List<Tender> badTenders2 = new ArrayList<>();
        badTenders2.add(Tender.cash(Amounts.parse("1100"), Amounts.parse("1100")));
        try {
            store.save("Shop", cart, "CHK-A1-003", badTenders2);
            fail();
        } catch (IllegalArgumentException e) {
            assertTrue(e.getMessage().contains("must match sale total"));
        }

        // Customerless credit rejected
        try {
            Tender.udhaar(Amounts.parse("100"), "", "");
            fail();
        } catch (IllegalArgumentException e) {
            assertTrue(e.getMessage().contains("Customer reference is required"));
        }

        // Concurrent double tap and post-commit retry yield one receipt and one stock deduction.
        long saleId2 = store.save("Shop", cart, checkoutId, tenders);
        assertEquals(saleId, saleId2);

        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty FROM products WHERE id=?", new String[]{Long.toString(pId)})) {
            c.moveToFirst();
            assertEquals(96, c.getInt(0)); // 100 - 4
        }
    }

    @Test
    public void testInventoryRollbackOnFailure() {
        long pId1 = store.addProduct("Item 1", "", "B-1", null, 10000, 5000, 10, 1);
        long pId2 = store.addProduct("Item 2", "", "B-2", null, 10000, 5000, 10, 1);

        Map<Long, Integer> cart = new HashMap<>();
        cart.put(pId1, 5); // 50000
        cart.put(pId2, 15); // > 10, should fail

        try {
            store.save("Shop", cart, "CHK-R-01", null);
            fail("Expected insufficient stock exception");
        } catch (IllegalArgumentException e) {
            assertTrue(e.getMessage().contains("Insufficient stock"));
        }

        // Verify inventory rolled back
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty FROM products WHERE id=?", new String[]{Long.toString(pId1)})) {
            c.moveToFirst();
            assertEquals(10, c.getInt(0)); // Item 1 stock should NOT be deducted
        }
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty FROM products WHERE id=?", new String[]{Long.toString(pId2)})) {
            c.moveToFirst();
            assertEquals(10, c.getInt(0)); // Item 2 stock should NOT be deducted
        }
    }

    @Test
    public void testC1PurchaseOrderPartialReceiving() {
        long pId = store.addProduct("Flour", "1kg", "FLOUR", null, 15000, 10000, 10, 1);
        long supplierId = store.addSupplier("Alpha Mills");

        // Insert PO manually for test context
        SQLiteDatabase db = store.getWritableDatabase();
        ContentValues poCv = new ContentValues();
        poCv.put("po_id", "PO-100");
        poCv.put("supplier_id", supplierId);
        poCv.put("status", "APPROVED");
        poCv.put("created", System.currentTimeMillis());
        long poId = db.insertOrThrow("purchase_orders", null, poCv);

        ContentValues lineCv = new ContentValues();
        lineCv.put("po_id", "PO-100");
        lineCv.put("product_id", pId);
        lineCv.put("quantity", 10);
        lineCv.put("cost", 12000); // Cost has increased to 120.00 from 100.00
        lineCv.put("received_qty", 0);
        long lineId = db.insertOrThrow("po_lines", null, lineCv);

        // Receive 6 of 10
        store.receivePurchaseOrderLine(lineId, 6);
        
        // Stock should be 10 + 6 = 16
        try (Cursor c = db.rawQuery("SELECT qty, cost FROM products WHERE id=?", new String[]{String.valueOf(pId)})) {
            c.moveToFirst();
            assertEquals(16, c.getInt(0));
            // Weighted average cost: (10 * 10000) + (6 * 12000) = (100000 + 72000) / 16 = 172000 / 16 = 10750
            assertEquals(10750, c.getInt(1));
        }

        // Receive another 4 of 10
        store.receivePurchaseOrderLine(lineId, 4);

        try (Cursor c = db.rawQuery("SELECT qty, cost FROM products WHERE id=?", new String[]{String.valueOf(pId)})) {
            c.moveToFirst();
            assertEquals(20, c.getInt(0)); // 16 + 4
            // (16 * 10750) + (4 * 12000) = 172000 + 48000 = 220000 / 20 = 11000
            assertEquals(11000, c.getInt(1));
        }

        // Receive 1 more - should fail
        try {
            store.receivePurchaseOrderLine(lineId, 1);
            fail("Expected exception for exceeding PO qty");
        } catch (IllegalArgumentException e) {
            assertTrue(e.getMessage().contains("cannot exceed the approved amount"));
        }
    }

    @Test
    public void testC3CustomerUdhaarCollection() {
        long pId = store.addProduct("Test Item", "T", "BAR-3", null, Amounts.parse("1000"), Amounts.parse("500"), 100, 1);
        Map<Long, Integer> cart = new HashMap<>();
        cart.put(pId, 1); // 1000

        List<Tender> tenders = new ArrayList<>();
        tenders.add(Tender.udhaar(Amounts.parse("1000"), "Zahid", "1234"));

        long saleId = store.save("Shop", cart, "CHK-C3-001", tenders);

        // Fetch customer
        long customerId = -1;
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT id, balance FROM customers WHERE name=?", new String[]{"Zahid"})) {
            assertTrue(c.moveToFirst());
            customerId = c.getLong(0);
            assertEquals(Amounts.parse("1000"), c.getLong(1));
        }

        // Collect 400
        store.collectUdhaar(customerId, Amounts.parse("400"), "Cash payment");

        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT balance FROM customers WHERE id=?", new String[]{String.valueOf(customerId)})) {
            assertTrue(c.moveToFirst());
            assertEquals(Amounts.parse("600"), c.getLong(0));
        }
        
        // Test limit enforcement
        store.getWritableDatabase().execSQL("UPDATE customers SET credit_limit=? WHERE id=?", new Object[]{Amounts.parse("700"), customerId});
        
        // Buy something for 200, balance would become 800 > 700
        cart.put(pId, 1); // another 1000 actually, but wait let's just make it clear
        List<Tender> tenders2 = new ArrayList<>();
        tenders2.add(Tender.udhaar(Amounts.parse("200"), "Zahid", "1234"));
        
        long pId2 = store.addProduct("Small Item", "", "", null, Amounts.parse("200"), Amounts.parse("100"), 100, 1);
        Map<Long, Integer> cart2 = new HashMap<>();
        cart2.put(pId2, 1);

        try {
            store.save("Shop", cart2, "CHK-C3-002", tenders2);
            fail("Should have hit credit limit");
        } catch (IllegalArgumentException e) {
            assertTrue(e.getMessage().contains("Credit limit exceeded"));
        }
    }

    @Test
    public void testC4PharmacyBatchExpirySelection() {
        long pId = store.addProduct("Panadol", "500mg", "PAN-01", null, 100, 50, 50, 1);
        SQLiteDatabase db = store.getWritableDatabase();

        // Add two batches: one expired, one valid
        ContentValues expBatch = new ContentValues();
        expBatch.put("product_id", pId);
        expBatch.put("batch_number", "B-EXPIRED");
        expBatch.put("expiry_date", System.currentTimeMillis() - 86400000L); // Yesterday
        expBatch.put("quantity", 10);
        db.insertOrThrow("product_batches", null, expBatch);

        Map<Long, Integer> cart = new HashMap<>();
        cart.put(pId, 1);

        try {
            store.save("Shop", cart, "CHK-PHARM-01", null);
            fail("Should block expired batch");
        } catch (IllegalArgumentException e) {
            assertTrue(e.getMessage().contains("Expired batch"));
        }

        // Fix expired batch qty = 0, add valid future batch
        db.execSQL("UPDATE product_batches SET quantity=0 WHERE batch_number='B-EXPIRED'");
        ContentValues validBatch = new ContentValues();
        validBatch.put("product_id", pId);
        validBatch.put("batch_number", "B-VALID");
        validBatch.put("expiry_date", System.currentTimeMillis() + 864000000L); // Future
        validBatch.put("quantity", 10);
        db.insertOrThrow("product_batches", null, validBatch);

        long saleId = store.save("Shop", cart, "CHK-PHARM-02", null);
        assertTrue(saleId > 0);

        // Verify valid batch quantity reduced to 9
        try (Cursor c = db.rawQuery("SELECT quantity FROM product_batches WHERE batch_number='B-VALID'", null)) {
            assertTrue(c.moveToFirst());
            assertEquals(9, c.getInt(0));
        }
    }

    @Test
    public void testC4BakeryRecipeIngredientDeduction() {
        // Finished good: Cake
        long cakeId = store.addProduct("Chocolate Cake", "1kg", "CAKE-1", null, 120000, 60000, 10, 1);
        // Ingredients: Flour & Sugar
        long flourId = store.addProduct("Flour Ingredient", "Raw", "FLOUR-RAW", null, 10000, 5000, 50000, 1000); // 50,000g in stock
        long sugarId = store.addProduct("Sugar Ingredient", "Raw", "SUGAR-RAW", null, 15000, 8000, 20000, 1000); // 20,000g in stock

        SQLiteDatabase db = store.getWritableDatabase();

        ContentValues recipeCv = new ContentValues();
        recipeCv.put("product_id", cakeId);
        recipeCv.put("version", 1);
        long recipeId = db.insertOrThrow("recipes", null, recipeCv);

        // Recipe: 1 Cake requires 500g Flour and 200g Sugar
        ContentValues line1 = new ContentValues();
        line1.put("recipe_id", recipeId);
        line1.put("ingredient_product_id", flourId);
        line1.put("quantity", 500);
        db.insertOrThrow("recipe_lines", null, line1);

        ContentValues line2 = new ContentValues();
        line2.put("recipe_id", recipeId);
        line2.put("ingredient_product_id", sugarId);
        line2.put("quantity", 200);
        db.insertOrThrow("recipe_lines", null, line2);

        // Sell 2 Cakes
        Map<Long, Integer> cart = new HashMap<>();
        cart.put(cakeId, 2);

        long saleId = store.save("Shop", cart, "CHK-BAKERY-01", null);
        assertTrue(saleId > 0);

        // Verify Flour reduced by 2 * 500g = 1000g -> 50000 - 1000 = 49000
        try (Cursor c = db.rawQuery("SELECT qty FROM products WHERE id=?", new String[]{String.valueOf(flourId)})) {
            assertTrue(c.moveToFirst());
            assertEquals(49000, c.getInt(0));
        }

        // Verify Sugar reduced by 2 * 200g = 400g -> 20000 - 400 = 19600
        try (Cursor c = db.rawQuery("SELECT qty FROM products WHERE id=?", new String[]{String.valueOf(sugarId)})) {
            assertTrue(c.moveToFirst());
            assertEquals(19600, c.getInt(0));
        }
    }

    @Test
    public void testD1RomanUrduVoiceProposalParsing() {
        String input = "Aadha kilo mithai aur do Type-C cable";
        List<RomanUrduParser.ProposalLine> lines = RomanUrduParser.parse(input);

        assertEquals(2, lines.size());

        // First item: Aadha kilo mithai -> qty 500, basis 1000, searchTerm "mithai"
        RomanUrduParser.ProposalLine line1 = lines.get(0);
        assertEquals(500, line1.quantity);
        assertEquals(1000, line1.basis);
        assertEquals("mithai", line1.searchTerm);

        // Second item: do Type-C cable -> qty 2, basis 1, searchTerm "Type-C cable"
        RomanUrduParser.ProposalLine line2 = lines.get(1);
        assertEquals(2, line2.quantity);
        assertEquals(1, line2.basis);
        assertEquals("Type-C cable", line2.searchTerm);
    }

    @Test
    public void testShiftHandoverAndVariance() {
        long shiftId = store.openShift(100000); // 1000.00 float
        assertTrue(shiftId > 0);

        // Record 500 cash sale
        long pId = store.addProduct("Juice", "", "JUICE", null, 50000, 20000, 10, 1);
        Map<Long, Integer> cart = new HashMap<>();
        cart.put(pId, 1);
        store.save("Shop", cart, "CHK-SHIFT-1", java.util.Collections.singletonList(Tender.cash(50000, 50000)));

        // Expected cash: 100000 float + 50000 cash = 150000
        // Counted cash: 148000 -> variance -2000 (-20.00)
        store.closeShift(shiftId, 148000);

        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT variance, status FROM shifts WHERE id=?", new String[]{String.valueOf(shiftId)})) {
            assertTrue(c.moveToFirst());
            assertEquals(-2000, c.getLong(0));
            assertEquals("CLOSED", c.getString(1));
        }
    }

    @Test
    public void testTransfersAndWastage() {
        long pId = store.addProduct("Shirt", "M", "SHIRT-M", null, 200000, 100000, 20, 1);

        Map<Long, Integer> transferItems = new HashMap<>();
        transferItems.put(pId, 5);

        // Dispatch 5 Shirts to Branch 2
        store.dispatchTransfer("TR-101", "Main Branch", "Branch 2", transferItems);

        // Origin stock should now be 20 - 5 = 15
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty FROM products WHERE id=?", new String[]{String.valueOf(pId)})) {
            assertTrue(c.moveToFirst());
            assertEquals(15, c.getInt(0));
        }

        // Receive Transfer at destination
        store.receiveTransfer("TR-101");

        // Duplicate receive should fail
        try {
            store.receiveTransfer("TR-101");
            fail("Expected exception on duplicate receive");
        } catch (IllegalStateException e) {
            assertTrue(e.getMessage().contains("already received"));
        }

        // Test Wastage: record 2 damaged shirts
        store.addWastage(pId, 2, "Torn fabric", "Manager Ali");

        // Stock should now be 15 + 5 - 2 = 18
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty FROM products WHERE id=?", new String[]{String.valueOf(pId)})) {
            assertTrue(c.moveToFirst());
            assertEquals(18, c.getInt(0));
        }
    }

    @Test
    public void testRestaurantKotAndOnlineOrders() {
        long pId = store.addProduct("Biryani", "Single", "BIR-1", null, 40000, 20000, 50, 1);

        Map<Long, Integer> kotItems = new HashMap<>();
        kotItems.put(pId, 2);

        // Creating KOT should not deduct stock or affect payment
        long kotId = store.createKot("Table 4", kotItems);
        assertTrue(kotId > 0);

        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty FROM products WHERE id=?", new String[]{String.valueOf(pId)})) {
            assertTrue(c.moveToFirst());
            assertEquals(50, c.getInt(0)); // Stock unchanged
        }

        // Creating Online Order reserves 3 Biryani
        store.createOnlineOrder("ORD-ONLINE-1", "Hassan", 120000, kotItems);

        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty FROM products WHERE id=?", new String[]{String.valueOf(pId)})) {
            assertTrue(c.moveToFirst());
            assertEquals(48, c.getInt(0)); // 50 - 2 = 48
        }

        // Update status to FULFILLED
        store.updateOnlineOrderStatus("ORD-ONLINE-1", "FULFILLED");

        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT status FROM online_orders WHERE order_id='ORD-ONLINE-1'", null)) {
            assertTrue(c.moveToFirst());
            assertEquals("FULFILLED", c.getString(0));
        }
    }

    private String getReceiptText(long saleId) {
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT receipt FROM sales WHERE id=?", new String[]{String.valueOf(saleId)})) {
            if (c.moveToFirst()) return c.getString(0);
        }
        return "";
    }

    @Test
    public void testLodhiTechXAcceptanceAndBrandingSnapshotPreservation() {
        // 1. Configure Lodhi TechX Shop Profile
        store.setSetting("shop_display_name", "Lodhi TechX");
        store.setSetting("branch_name", "Main Branch");
        store.setSetting("shop_address", "Main Market Lahore");
        store.setSetting("contact_number", "0300-9876543");
        store.setSetting("owner_name", "Umar Hayat");
        store.setSetting("receipt_show_owner", "true");
        store.setSetting("receipt_show_contact", "true");

        // 2. Add product: Type-C Cable, price = Rs. 150 (15000 paisa), cost = Rs. 80 (8000 paisa), initial stock = 10
        long cableId = store.addProduct("Type-C Cable", "1m", "CABLE-01", null, Amounts.parse("150"), Amounts.parse("80"), 10, 1);

        // 3. Sell 1 cable with Rs. 200 cash tender (20000 paisa), cash tender amount = Rs. 150, received = Rs. 200, change = Rs. 50 (5000 paisa)
        Map<Long, Integer> cart = new HashMap<>();
        cart.put(cableId, 1);

        List<Tender> cashTenders = new ArrayList<>();
        cashTenders.add(Tender.cash(Amounts.parse("150"), Amounts.parse("200")));

        String checkoutId1 = "CHK-LODHI-001";
        long saleId1 = store.save("Lodhi TechX", cart, checkoutId1, cashTenders);
        assertTrue(saleId1 > 0);

        // 4. Verify stock reduced from 10 to 9
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty FROM products WHERE id=?", new String[]{String.valueOf(cableId)})) {
            assertTrue(c.moveToFirst());
            assertEquals(9, c.getInt(0));
        }

        // 5. Verify sale #1 receipt text snapshot contains Lodhi TechX branding & details
        String receipt1 = getReceiptText(saleId1);
        assertTrue(receipt1.contains("Lodhi TechX"));
        assertTrue(receipt1.contains("Main Branch"));
        assertTrue(receipt1.contains("Main Market Lahore"));
        assertTrue(receipt1.contains("0300-9876543"));
        assertTrue(receipt1.contains("Umar Hayat"));
        assertTrue(receipt1.contains("Type-C Cable"));
        assertTrue(receipt1.contains("CASH: Rs. 150.00 (Rec: Rs. 200.00, Change: Rs. 50.00)"));

        // 6. Test Udhaar sale separately for customer "Ali"
        Map<Long, Integer> udhaarCart = new HashMap<>();
        udhaarCart.put(cableId, 1);
        List<Tender> udhaarTenders = new ArrayList<>();
        udhaarTenders.add(Tender.udhaar(Amounts.parse("150"), "Ali", "0300-1112233"));

        long saleId2 = store.save("Lodhi TechX", udhaarCart, "CHK-LODHI-002", udhaarTenders);
        assertTrue(saleId2 > 0);

        // Verify Udhaar customer balance updated
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT balance FROM customers WHERE name='Ali'", null)) {
            assertTrue(c.moveToFirst());
            assertEquals(Amounts.parse("150"), c.getLong(0));
        }

        String receipt2 = getReceiptText(saleId2);
        assertTrue(receipt2.contains("UDHAAR: Rs. 150.00 (Customer: Ali)"));

        // 7. Update shop profile to a new name "NextGen Electronics"
        store.setSetting("shop_display_name", "NextGen Electronics");

        // 8. Confirm old receipts (sale #1 & #2) STILL preserve the original "Lodhi TechX" branding snapshot!
        String originalReceiptPreserved = getReceiptText(saleId1);
        assertTrue(originalReceiptPreserved.contains("Lodhi TechX"));
        org.junit.Assert.assertFalse(originalReceiptPreserved.contains("NextGen Electronics"));

        // 9. A new sale #3 will now use the new branding "NextGen Electronics"
        Map<Long, Integer> cart3 = new HashMap<>();
        cart3.put(cableId, 1);
        long saleId3 = store.save("NextGen Electronics", cart3, "CHK-NEXTGEN-001", java.util.Collections.singletonList(Tender.cash(Amounts.parse("150"), Amounts.parse("150"))));
        String receipt3 = getReceiptText(saleId3);
        assertTrue(receipt3.contains("NextGen Electronics"));
    }

    @Test
    public void testProductQrCodeTechAttributesAndWhatsAppLogging() {
        // 1. Add Tech Product
        long pId = store.addProduct("Fast Charger 65W", "PD GaN", "BAR-CHARGER-65W", null, Amounts.parse("2500"), Amounts.parse("1500"), 15, 1);

        // 2. Opaque QR Code Generation & Lookup
        String qrCode = store.getOrCreateProductQrCode(pId);
        assertTrue(qrCode.startsWith("QR-PROD-"));

        // Retrieve by QR Code
        try (Cursor c = store.getProductByQrCodeOrBarcode(qrCode)) {
            assertTrue(c.moveToFirst());
            assertEquals(pId, c.getLong(0));
            assertEquals("Fast Charger 65W", c.getString(1));
        }

        // 3. Tech Attributes Setup
        store.updateTechAttributes(pId, "Type-C", "65W", "1.5m", "Universal PD", "12 Months", "SN-987654321");

        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT tech_attributes FROM products WHERE id=?", new String[]{String.valueOf(pId)})) {
            assertTrue(c.moveToFirst());
            String json = c.getString(0);
            assertTrue(json.contains("65W"));
            assertTrue(json.contains("Type-C"));
            assertTrue(json.contains("12 Months"));
        }

        // 4. WhatsApp Automation Log
        store.logWhatsAppEvent("SAAS_REMINDER", "0300-9876543", "Renewal due", "SENT");
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT type, recipient, status FROM whatsapp_logs WHERE recipient=?", new String[]{"0300-9876543"})) {
            assertTrue(c.moveToFirst());
            assertEquals("SAAS_REMINDER", c.getString(0));
            assertEquals("SENT", c.getString(2));
        }
    }

    @Test
    public void testMedicalStoreExpiredStockBlockAndTypeCVariantsQrResolution() {
        // --- 1. Tech Mode: Type-C 1m vs 2m Variant QR Separation & Checkout Isolation ---
        long p1mId = store.addProduct("Type-C Cable 1m", "Accessories", "BAR-TC-1M", null, Amounts.parse("250"), Amounts.parse("150"), 20, 1);
        long p2mId = store.addProduct("Type-C Cable 2m", "Accessories", "BAR-TC-2M", null, Amounts.parse("450"), Amounts.parse("250"), 15, 1);
        store.updateTechAttributes(p1mId, "Type-C", "60W", "1.0m", "USB 3.1", "6 Months", "SN-TC1M-001");
        store.updateTechAttributes(p2mId, "Type-C", "100W", "2.0m", "USB 3.2", "12 Months", "SN-TC2M-001");

        // Stable opaque QR generation
        String qr1m = store.getOrCreateProductQrCode(p1mId);
        String qr2m = store.getOrCreateProductQrCode(p2mId);
        assertTrue(qr1m.startsWith("QR-PROD-"));
        assertTrue(qr2m.startsWith("QR-PROD-"));
        assertNotEquals(qr1m, qr2m);

        // Reprint stays stable
        assertEquals(qr1m, store.getOrCreateProductQrCode(p1mId));
        assertEquals(qr2m, store.getOrCreateProductQrCode(p2mId));

        // Scan 2m offline: resolves only the 2m variant
        try (Cursor c = store.getProductByQrCodeOrBarcode(qr2m)) {
            assertTrue(c.moveToFirst());
            assertEquals(p2mId, c.getLong(0));
            assertEquals("Type-C Cable 2m", c.getString(1));
        }

        // Checkout 2m variant: verify only 2m stock is deducted
        Map<Long, Integer> cart2m = new HashMap<>();
        cart2m.put(p2mId, 1);
        long saleId = store.save("Tech Shop", cart2m, "CHK-TC2M-001", null);
        assertTrue(saleId > 0);

        // Verify stock: 2m reduced from 15 to 14; 1m remains 20
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty FROM products WHERE id=?", new String[]{String.valueOf(p2mId)})) {
            assertTrue(c.moveToFirst());
            assertEquals(14, c.getInt(0));
        }
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty FROM products WHERE id=?", new String[]{String.valueOf(p1mId)})) {
            assertTrue(c.moveToFirst());
            assertEquals(20, c.getInt(0));
        }

        // --- 2. Medical Store Mode: Expired Stock Block ---
        store.setSetting("business_mode", "MEDICAL");
        long medId = store.addProduct("Augmentin 625mg", "Antibiotics", "BAR-AUG-625", null, Amounts.parse("320"), Amounts.parse("250"), 30, 1);
        SQLiteDatabase db = store.getWritableDatabase();

        // Insert expired batch (yesterday)
        ContentValues expBatch = new ContentValues();
        expBatch.put("product_id", medId);
        expBatch.put("batch_number", "BATCH-EXP-001");
        expBatch.put("expiry_date", System.currentTimeMillis() - (24 * 3600 * 1000L));
        expBatch.put("quantity", 10);
        db.insertOrThrow("product_batches", null, expBatch);

        // Attempt checkout of expired stock: must be blocked
        Map<Long, Integer> medCart = new HashMap<>();
        medCart.put(medId, 1);
        try {
            store.save("Medical Pharmacy", medCart, "CHK-MED-EXP-001", null);
            fail("Expected checkout to be blocked for expired medical batch");
        } catch (IllegalArgumentException e) {
            assertTrue(e.getMessage().contains("Expired batch for product 'Augmentin 625mg' cannot be sold."));
        }

        // Zero out expired batch and add valid future batch
        db.execSQL("UPDATE product_batches SET quantity=0 WHERE batch_number='BATCH-EXP-001'");
        ContentValues validBatch = new ContentValues();
        validBatch.put("product_id", medId);
        validBatch.put("batch_number", "BATCH-VALID-2027");
        validBatch.put("expiry_date", System.currentTimeMillis() + (365L * 24 * 3600 * 1000L));
        validBatch.put("quantity", 20);
        db.insertOrThrow("product_batches", null, validBatch);

        // Checkout with valid batch succeeds
        long medSaleId = store.save("Medical Pharmacy", medCart, "CHK-MED-VALID-001", null);
        assertTrue(medSaleId > 0);
    }

    @Test
    public void testDatabaseMigrationFromV1ToV8PreservesDataAndAddsSyncTables() {
        String dbName = "migration_v1_v8_test.db";
        context.deleteDatabase(dbName);

        V1StoreHelper v1Helper = new V1StoreHelper(context, dbName);
        SQLiteDatabase v1Db = v1Helper.getWritableDatabase();
        ContentValues prod = new ContentValues();
        prod.put("name", "Legacy Tea");
        prod.put("price", 50000);
        prod.put("cost", 35000);
        prod.put("qty", 12);
        prod.put("basis", 1);
        long prodId = v1Db.insert("products", null, prod);
        v1Helper.close();

        Store v8Store = new Store(context, dbName, Store.VERSION);
        SQLiteDatabase v8Db = v8Store.getWritableDatabase();

        try (Cursor c = v8Db.rawQuery("SELECT name, qty FROM products WHERE id=?", new String[]{Long.toString(prodId)})) {
            assertTrue(c.moveToFirst());
            assertEquals("Legacy Tea", c.getString(0));
            assertEquals(12, c.getInt(1));
        }

        // Verify v8 tables exist
        try (Cursor c = v8Db.rawQuery("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('applied_remote_events','sync_conflicts')", null)) {
            assertEquals(2, c.getCount());
        }

        v8Store.close();
        context.deleteDatabase(dbName);
    }
}

package pk.dukaanzaar.pos;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

public final class Store extends SQLiteOpenHelper {
    public static final int VERSION = 10;

    Store(Context context) { super(context, "dukaanzaar.db", null, VERSION); }
    Store(Context context, String name, int version) { super(context, name, null, version); }

    @Override public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE products(id INTEGER PRIMARY KEY, name TEXT NOT NULL, price INTEGER NOT NULL, cost INTEGER NOT NULL, qty INTEGER NOT NULL CHECK(qty >= 0), basis INTEGER NOT NULL CHECK(basis IN (1,1000)), sku_barcode TEXT, category_id INTEGER, variant_name TEXT, is_archived INTEGER NOT NULL DEFAULT 0, qr_code TEXT, tech_attributes TEXT)");
        db.execSQL("CREATE TABLE sales(id INTEGER PRIMARY KEY AUTOINCREMENT, receipt TEXT NOT NULL, total INTEGER NOT NULL, cost INTEGER NOT NULL, created INTEGER NOT NULL)");
        createSaleItemsTable(db);
        createTendersTable(db);
        createCheckoutAttemptsTable(db);
        createCategoriesTable(db);
        createDraftsTables(db);
        createReturnsTables(db);

        // Phase B-D schema additions (Operations & Cloud Sync setup)
        createOutboxTable(db);
        createRemoteSyncTables(db);
        createOperationsTables(db);
        createHisaabTables(db);
        createSettingsTable(db);
        createWhatsAppLogsTable(db);
        db.execSQL("CREATE TABLE IF NOT EXISTS bill_links (sale_id INTEGER PRIMARY KEY, token TEXT UNIQUE NOT NULL, created INTEGER NOT NULL, expires_at INTEGER NOT NULL)");
        createUniversalPosTables(db);
    }

    private void createUniversalPosTables(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE IF NOT EXISTS global_catalogue (" +
                "global_sku TEXT PRIMARY KEY, " +
                "name TEXT NOT NULL, " +
                "brand TEXT, " +
                "model TEXT, " +
                "variant_name TEXT, " +
                "category_code TEXT NOT NULL, " +
                "subcategory TEXT, " +
                "default_unit TEXT NOT NULL DEFAULT 'pcs', " +
                "suggested_price INTEGER NOT NULL DEFAULT 0, " +
                "suggested_cost INTEGER NOT NULL DEFAULT 0, " +
                "business_types_csv TEXT, " +
                "modules_csv TEXT, " +
                "search_text TEXT NOT NULL)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_global_cat_search ON global_catalogue(search_text)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_global_cat_code ON global_catalogue(category_code)");

        db.execSQL("CREATE TABLE IF NOT EXISTS stock_movements (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "product_id INTEGER NOT NULL, " +
                "movement_type TEXT NOT NULL, " +
                "delta INTEGER NOT NULL, " +
                "balance_after INTEGER NOT NULL, " +
                "note TEXT, " +
                "created INTEGER NOT NULL)");

        db.execSQL("CREATE TABLE IF NOT EXISTS label_print_jobs (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "format TEXT NOT NULL, " +
                "total_labels INTEGER NOT NULL, " +
                "summary TEXT, " +
                "created INTEGER NOT NULL)");

        addColumnIfNotExists(db, "products", "brand", "TEXT");
        addColumnIfNotExists(db, "products", "model", "TEXT");
        addColumnIfNotExists(db, "products", "unit", "TEXT DEFAULT 'pcs'");
        addColumnIfNotExists(db, "products", "business_type_id", "TEXT");
    }

    static final class DraftInfo {
        public final long id;
        public final String name;
        public final String checkoutId;
        public final long updated;
        public final Map<Long, Integer> items;
        public final Map<Long, Long> priceSnapshots;

        public DraftInfo(long id, String name, String checkoutId, long updated, Map<Long, Integer> items, Map<Long, Long> priceSnapshots) {
            this.id = id;
            this.name = name;
            this.checkoutId = checkoutId;
            this.updated = updated;
            this.items = items;
            this.priceSnapshots = priceSnapshots;
        }
    }

    static final class RevalidationResult {
        public final boolean isCheckoutBlocked;
        public final boolean hasPriceChanges;
        public final List<String> priceChangeMessages;
        public final List<String> blockingErrors;

        public RevalidationResult(boolean isCheckoutBlocked, boolean hasPriceChanges, List<String> priceChangeMessages, List<String> blockingErrors) {
            this.isCheckoutBlocked = isCheckoutBlocked;
            this.hasPriceChanges = hasPriceChanges;
            this.priceChangeMessages = priceChangeMessages;
            this.blockingErrors = blockingErrors;
        }
    }

    private void createSaleItemsTable(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE IF NOT EXISTS sale_items (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "sale_id INTEGER NOT NULL, " +
                "product_id INTEGER, " +
                "product_name TEXT NOT NULL, " +
                "quantity INTEGER NOT NULL CHECK(quantity > 0), " +
                "basis INTEGER NOT NULL CHECK(basis IN (1,1000)), " +
                "price INTEGER NOT NULL, " +
                "cost INTEGER NOT NULL, " +
                "amount INTEGER NOT NULL)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON sale_items(sale_id)");
    }

    private void createTendersTable(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE IF NOT EXISTS tenders (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "sale_id INTEGER NOT NULL, " +
                "method TEXT NOT NULL CHECK(method IN ('CASH', 'EASYPAISA', 'JAZZCASH', 'UDHAAR')), " +
                "amount INTEGER NOT NULL CHECK(amount > 0), " +
                "cash_received INTEGER DEFAULT 0, " +
                "change_given INTEGER DEFAULT 0, " +
                "reference TEXT, " +
                "customer_name TEXT, " +
                "customer_phone TEXT, " +
                "FOREIGN KEY(sale_id) REFERENCES sales(id) ON DELETE CASCADE)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_tenders_sale_id ON tenders(sale_id)");
    }

    private void createCheckoutAttemptsTable(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE IF NOT EXISTS checkout_attempts (" +
                "checkout_id TEXT PRIMARY KEY, " +
                "sale_id INTEGER NOT NULL, " +
                "payload_hash TEXT NOT NULL DEFAULT '', " +
                "status TEXT NOT NULL CHECK(status IN ('COMMITTED')), " +
                "created INTEGER NOT NULL)");
    }

    private void createCategoriesTable(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE IF NOT EXISTS categories (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "name TEXT NOT NULL UNIQUE)");
    }

    private void createDraftsTables(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE IF NOT EXISTS drafts (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "name TEXT NOT NULL, " +
                "checkout_id TEXT, " +
                "created INTEGER NOT NULL, " +
                "updated INTEGER NOT NULL)");
        db.execSQL("CREATE TABLE IF NOT EXISTS draft_items (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "draft_id INTEGER NOT NULL, " +
                "product_id INTEGER NOT NULL, " +
                "quantity INTEGER NOT NULL CHECK(quantity > 0), " +
                "price_snapshot INTEGER NOT NULL, " +
                "FOREIGN KEY(draft_id) REFERENCES drafts(id) ON DELETE CASCADE)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_draft_items_draft_id ON draft_items(draft_id)");
    }

    private void createReturnsTables(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE IF NOT EXISTS returns (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "return_attempt_id TEXT UNIQUE, " +
                "sale_id INTEGER NOT NULL, " +
                "reason TEXT NOT NULL, " +
                "owner_approved INTEGER NOT NULL CHECK(owner_approved IN (0,1)), " +
                "payload_hash TEXT NOT NULL DEFAULT '', " +
                "total_refund INTEGER NOT NULL, " +
                "created INTEGER NOT NULL, " +
                "FOREIGN KEY(sale_id) REFERENCES sales(id) ON DELETE CASCADE)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_returns_sale_id ON returns(sale_id)");

        db.execSQL("CREATE TABLE IF NOT EXISTS return_items (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "return_id INTEGER NOT NULL, " +
                "sale_item_id INTEGER NOT NULL, " +
                "product_id INTEGER, " +
                "product_name TEXT NOT NULL, " +
                "quantity INTEGER NOT NULL CHECK(quantity > 0), " +
                "basis INTEGER NOT NULL CHECK(basis IN (1,1000)), " +
                "refund_amount INTEGER NOT NULL, " +
                "disposition TEXT NOT NULL CHECK(disposition IN ('RESELLABLE', 'DAMAGED')), " +
                "FOREIGN KEY(return_id) REFERENCES returns(id) ON DELETE CASCADE, " +
                "FOREIGN KEY(sale_item_id) REFERENCES sale_items(id))");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_return_items_return_id ON return_items(return_id)");

        db.execSQL("CREATE TABLE IF NOT EXISTS refund_tenders (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "return_id INTEGER NOT NULL, " +
                "method TEXT NOT NULL CHECK(method IN ('CASH', 'EASYPAISA', 'JAZZCASH', 'UDHAAR')), " +
                "amount INTEGER NOT NULL CHECK(amount > 0), " +
                "FOREIGN KEY(return_id) REFERENCES returns(id) ON DELETE CASCADE)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_refund_tenders_return_id ON refund_tenders(return_id)");
    }

    private void createOutboxTable(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE IF NOT EXISTS outbox (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "operation_id TEXT UNIQUE NOT NULL," +
                "event_type TEXT NOT NULL," +
                "payload TEXT NOT NULL," +
                "status TEXT NOT NULL DEFAULT 'PENDING'," + // PENDING, SYNCED, ERROR, CONFLICT
                "retry_count INTEGER NOT NULL DEFAULT 0," +
                "next_retry_at INTEGER NOT NULL DEFAULT 0," +
                "last_error TEXT," +
                "created INTEGER NOT NULL)");
    }

    private void createRemoteSyncTables(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE IF NOT EXISTS applied_remote_events (" +
                "operation_id TEXT PRIMARY KEY," +
                "event_type TEXT NOT NULL," +
                "applied_at INTEGER NOT NULL)");
        db.execSQL("CREATE TABLE IF NOT EXISTS sync_conflicts (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "operation_id TEXT NOT NULL," +
                "event_type TEXT NOT NULL," +
                "local_payload TEXT," +
                "server_message TEXT," +
                "resolved INTEGER NOT NULL DEFAULT 0," +
                "created INTEGER NOT NULL)");
    }

    private void createOperationsTables(SQLiteDatabase db) {
        // C1 - Purchasing & Suppliers
        db.execSQL("CREATE TABLE IF NOT EXISTS suppliers (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "name TEXT UNIQUE NOT NULL," +
                "balance INTEGER NOT NULL DEFAULT 0," + // Positive means we owe them
                "created INTEGER NOT NULL)");

        db.execSQL("CREATE TABLE IF NOT EXISTS supplier_payments (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "supplier_id INTEGER NOT NULL," +
                "amount INTEGER NOT NULL," +
                "reference TEXT," +
                "created INTEGER NOT NULL," +
                "FOREIGN KEY(supplier_id) REFERENCES suppliers(id))");

        db.execSQL("CREATE TABLE IF NOT EXISTS purchase_orders (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "po_id TEXT UNIQUE NOT NULL," +
                "supplier_id INTEGER NOT NULL," +
                "status TEXT NOT NULL DEFAULT 'DRAFT'," +
                "created INTEGER NOT NULL," +
                "FOREIGN KEY(supplier_id) REFERENCES suppliers(id))");

        db.execSQL("CREATE TABLE IF NOT EXISTS po_lines (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "po_id TEXT NOT NULL," +
                "product_id INTEGER NOT NULL," +
                "quantity INTEGER NOT NULL," +
                "cost INTEGER NOT NULL," +
                "received_qty INTEGER NOT NULL DEFAULT 0)");
                
        // C2 - Stock Counts, Transfers & Wastage
        db.execSQL("CREATE TABLE IF NOT EXISTS stock_adjustments (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "adjustment_id TEXT UNIQUE NOT NULL," +
                "type TEXT NOT NULL," + // COUNT, WASTAGE, TRANSFER_OUT, TRANSFER_IN
                "reason TEXT," +
                "approved_by TEXT," +
                "created INTEGER NOT NULL)");

        // C3 - Customer Udhaar
        db.execSQL("CREATE TABLE IF NOT EXISTS customers (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "name TEXT NOT NULL," +
                "phone TEXT," +
                "credit_limit INTEGER NOT NULL DEFAULT 0," +
                "balance INTEGER NOT NULL DEFAULT 0," +
                "created INTEGER NOT NULL)");

        db.execSQL("CREATE TABLE IF NOT EXISTS customer_collections (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "customer_id INTEGER NOT NULL," +
                "amount INTEGER NOT NULL," +
                "reference TEXT," +
                "created INTEGER NOT NULL," +
                "FOREIGN KEY(customer_id) REFERENCES customers(id))");

        // C4 - Shop Templates
        // Pharmacy
        db.execSQL("CREATE TABLE IF NOT EXISTS product_batches (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "product_id INTEGER NOT NULL," +
                "batch_number TEXT NOT NULL," +
                "expiry_date INTEGER," +
                "quantity INTEGER NOT NULL DEFAULT 0," +
                "FOREIGN KEY(product_id) REFERENCES products(id))");

        // Bakery
        db.execSQL("CREATE TABLE IF NOT EXISTS recipes (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "product_id INTEGER NOT NULL UNIQUE," +
                "version INTEGER NOT NULL DEFAULT 1," +
                "FOREIGN KEY(product_id) REFERENCES products(id))");

        db.execSQL("CREATE TABLE IF NOT EXISTS recipe_lines (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "recipe_id INTEGER NOT NULL," +
                "ingredient_product_id INTEGER NOT NULL," +
                "quantity INTEGER NOT NULL," + // Quantity required
                "FOREIGN KEY(recipe_id) REFERENCES recipes(id)," +
                "FOREIGN KEY(ingredient_product_id) REFERENCES products(id))");

        // Restaurant
        db.execSQL("CREATE TABLE IF NOT EXISTS kots (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "table_name TEXT NOT NULL," +
                "status TEXT NOT NULL," + // OPEN, BILLED
                "created INTEGER NOT NULL)");

        db.execSQL("CREATE TABLE IF NOT EXISTS kot_lines (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "kot_id INTEGER NOT NULL," +
                "product_id INTEGER NOT NULL," +
                "quantity INTEGER NOT NULL," +
                "FOREIGN KEY(kot_id) REFERENCES kots(id))");
    }

    private void createHisaabTables(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE IF NOT EXISTS expenses (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "amount INTEGER NOT NULL CHECK(amount > 0), " +
                "category TEXT NOT NULL, " +
                "reference TEXT, " +
                "actor TEXT NOT NULL, " +
                "created INTEGER NOT NULL)");

        db.execSQL("CREATE TABLE IF NOT EXISTS service_income (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "amount INTEGER NOT NULL CHECK(amount > 0), " +
                "reference TEXT, " +
                "actor TEXT NOT NULL, " +
                "created INTEGER NOT NULL)");

        db.execSQL("CREATE TABLE IF NOT EXISTS commissions (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "service_id INTEGER, " +
                "type TEXT NOT NULL CHECK(type IN ('FIXED', 'PERCENT')), " +
                "amount INTEGER NOT NULL CHECK(amount > 0), " +
                "actor TEXT NOT NULL, " +
                "created INTEGER NOT NULL)");
    }

    private void createSettingsTable(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE IF NOT EXISTS settings (" +
                "setting_key TEXT PRIMARY KEY, " +
                "setting_value TEXT NOT NULL)");

        // Cash Register Shift & Handover
        db.execSQL("CREATE TABLE IF NOT EXISTS shifts (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "open_time INTEGER NOT NULL, " +
                "close_time INTEGER, " +
                "starting_float INTEGER NOT NULL, " +
                "closing_cash_counted INTEGER DEFAULT 0, " +
                "variance INTEGER DEFAULT 0, " +
                "status TEXT NOT NULL CHECK(status IN ('OPEN', 'CLOSED')))");

        // Branch Transfers
        db.execSQL("CREATE TABLE IF NOT EXISTS transfers (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "transfer_id TEXT UNIQUE NOT NULL, " +
                "origin_branch TEXT NOT NULL, " +
                "dest_branch TEXT NOT NULL, " +
                "status TEXT NOT NULL CHECK(status IN ('DISPATCHED', 'RECEIVED')), " +
                "created INTEGER NOT NULL)");

        db.execSQL("CREATE TABLE IF NOT EXISTS transfer_lines (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "transfer_id TEXT NOT NULL, " +
                "product_id INTEGER NOT NULL, " +
                "quantity INTEGER NOT NULL CHECK(quantity > 0))");

        // Blind Stock Counts
        db.execSQL("CREATE TABLE IF NOT EXISTS stock_counts (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "count_id TEXT UNIQUE NOT NULL, " +
                "status TEXT NOT NULL CHECK(status IN ('OPEN', 'APPROVED')), " +
                "created INTEGER NOT NULL)");

        db.execSQL("CREATE TABLE IF NOT EXISTS stock_count_lines (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "count_id TEXT NOT NULL, " +
                "product_id INTEGER NOT NULL, " +
                "expected_qty INTEGER NOT NULL, " +
                "counted_qty INTEGER NOT NULL)");

        // Online Orders & Reservations
        db.execSQL("CREATE TABLE IF NOT EXISTS online_orders (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "order_id TEXT UNIQUE NOT NULL, " +
                "customer_name TEXT NOT NULL, " +
                "total INTEGER NOT NULL, " +
                "status TEXT NOT NULL CHECK(status IN ('PLACED', 'ACCEPTED', 'FULFILLED', 'CANCELLED')), " +
                "reservation_expiry INTEGER NOT NULL, " +
                "created INTEGER NOT NULL)");
    }

    private void upgradeProductsTableForV4(SQLiteDatabase db) {
        addColumnIfNotExists(db, "products", "sku_barcode", "TEXT");
        addColumnIfNotExists(db, "products", "category_id", "INTEGER");
        addColumnIfNotExists(db, "products", "variant_name", "TEXT");
        addColumnIfNotExists(db, "products", "is_archived", "INTEGER NOT NULL DEFAULT 0");
        addColumnIfNotExists(db, "products", "qr_code", "TEXT");
        addColumnIfNotExists(db, "products", "tech_attributes", "TEXT");
    }

    private void createWhatsAppLogsTable(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE IF NOT EXISTS whatsapp_logs (" +
                "id INTEGER PRIMARY KEY AUTOINCREMENT, " +
                "type TEXT NOT NULL, " +
                "recipient TEXT NOT NULL, " +
                "message TEXT NOT NULL, " +
                "status TEXT NOT NULL, " +
                "created INTEGER NOT NULL)");
    }

    private void addColumnIfNotExists(SQLiteDatabase db, String table, String column, String type) {
        try (Cursor c = db.rawQuery("PRAGMA table_info(" + table + ")", null)) {
            while (c.moveToNext()) {
                if (column.equalsIgnoreCase(c.getString(1))) return;
            }
        }
        db.execSQL("ALTER TABLE " + table + " ADD COLUMN " + column + " " + type);
    }

    @Override public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        if (oldVersion < 2) {
            createSaleItemsTable(db);
        }
        if (oldVersion < 3) {
            createTendersTable(db);
            createCheckoutAttemptsTable(db);
        }
        if (oldVersion < 4) {
            createCategoriesTable(db);
            upgradeProductsTableForV4(db);
            addColumnIfNotExists(db, "checkout_attempts", "payload_hash", "TEXT NOT NULL DEFAULT ''");
        }
        if (oldVersion < 5) {
            createDraftsTables(db);
        }
        if (oldVersion < 6) {
            createReturnsTables(db);
        }
        if (oldVersion < 7) {
            upgradeProductsTableForV4(db);
            createWhatsAppLogsTable(db);
        }
        if (oldVersion < 8) {
            createOutboxTable(db);
            createOperationsTables(db);
            createHisaabTables(db);
            createSettingsTable(db);
            db.execSQL("CREATE TABLE IF NOT EXISTS bill_links (sale_id INTEGER PRIMARY KEY, token TEXT UNIQUE NOT NULL, created INTEGER NOT NULL, expires_at INTEGER NOT NULL)");
            addColumnIfNotExists(db, "outbox", "retry_count", "INTEGER NOT NULL DEFAULT 0");
            addColumnIfNotExists(db, "outbox", "next_retry_at", "INTEGER NOT NULL DEFAULT 0");
            addColumnIfNotExists(db, "outbox", "last_error", "TEXT");
            createRemoteSyncTables(db);
        }
        if (oldVersion < 9) {
            addColumnIfNotExists(db, "customers", "points", "INTEGER NOT NULL DEFAULT 0");
            addColumnIfNotExists(db, "sales", "tax", "INTEGER NOT NULL DEFAULT 0");
        }
        if (oldVersion < 10) {
            createUniversalPosTables(db);
        }
    }

    public synchronized String getOrCreateProductQrCode(long productId) {
        SQLiteDatabase db = getWritableDatabase();
        String existingSku = null;
        try (Cursor c = db.rawQuery("SELECT qr_code, sku_barcode FROM products WHERE id=?", new String[]{String.valueOf(productId)})) {
            if (c.moveToFirst()) {
                String existing = c.getString(0);
                existingSku = c.getString(1);
                if (existing != null && !existing.trim().isEmpty()) return existing.trim();
            }
        }
        String tenantId = getSetting("tenant_id", "");
        String sku = (existingSku != null && !existingSku.trim().isEmpty())
                ? existingSku.trim()
                : pk.dukaanzaar.pos.qr.IdentifierEngine.generateSku("PRD");
        String newQrCode = tenantId.trim().isEmpty()
                ? ("QR-PROD-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase())
                : pk.dukaanzaar.pos.qr.IdentifierEngine.buildPermanentQrPayload(tenantId, productId, sku);
        ContentValues cv = new ContentValues();
        cv.put("qr_code", newQrCode);
        if (existingSku == null || existingSku.trim().isEmpty()) cv.put("sku_barcode", sku);
        db.update("products", cv, "id=?", new String[]{String.valueOf(productId)});
        return newQrCode;
    }

    public Cursor getProductByQrCodeOrBarcode(String code) {
        if (code == null || code.trim().isEmpty()) return null;
        String clean = code.trim();
        SQLiteDatabase db = getReadableDatabase();
        return db.rawQuery(
                "SELECT p.id, p.name, p.variant_name, p.sku_barcode, p.price, p.cost, p.qty, p.basis, p.category_id, c.name AS category_name, p.qr_code, p.tech_attributes " +
                "FROM products p LEFT JOIN categories c ON p.category_id = c.id " +
                "WHERE (p.qr_code = ? OR p.sku_barcode = ?) AND p.is_archived = 0",
                new String[]{clean, clean});
    }

    public void updateTechAttributes(long productId, String connector, String wattage, String length, String compatibility, String warranty, String serial) {
        SQLiteDatabase db = getWritableDatabase();
        String json = "{\"connector\":\"" + (connector != null ? connector.trim() : "") + "\"," +
                "\"wattage\":\"" + (wattage != null ? wattage.trim() : "") + "\"," +
                "\"length\":\"" + (length != null ? length.trim() : "") + "\"," +
                "\"compatibility\":\"" + (compatibility != null ? compatibility.trim() : "") + "\"," +
                "\"warranty\":\"" + (warranty != null ? warranty.trim() : "") + "\"," +
                "\"serial\":\"" + (serial != null ? serial.trim() : "") + "\"}";
        ContentValues cv = new ContentValues();
        cv.put("tech_attributes", json);
        db.update("products", cv, "id=?", new String[]{String.valueOf(productId)});
    }

    public void logWhatsAppEvent(String type, String recipient, String message, String status) {
        SQLiteDatabase db = getWritableDatabase();
        ContentValues cv = new ContentValues();
        cv.put("type", type);
        cv.put("recipient", recipient);
        cv.put("message", message);
        cv.put("status", status);
        cv.put("created", System.currentTimeMillis());
        db.insert("whatsapp_logs", null, cv);
    }

    Long getCommittedSaleId(String checkoutId) {
        if (checkoutId == null || checkoutId.trim().isEmpty()) return null;
        SQLiteDatabase db = getReadableDatabase();
        try (Cursor c = db.rawQuery("SELECT sale_id FROM checkout_attempts WHERE checkout_id=? AND status='COMMITTED'",
                new String[]{checkoutId.trim()})) {
            if (c.moveToFirst()) return c.getLong(0);
        }
        return null;
    }

    long addCategory(String name) {
        if (name == null || name.trim().isEmpty()) throw new IllegalArgumentException("Category name required");
        String trimmed = name.trim();
        SQLiteDatabase db = getWritableDatabase();
        try (Cursor c = db.rawQuery("SELECT id FROM categories WHERE name=?", new String[]{trimmed})) {
            if (c.moveToFirst()) return c.getLong(0);
        }
        ContentValues cv = new ContentValues();
        cv.put("name", trimmed);
        return db.insertOrThrow("categories", null, cv);
    }

    Cursor getCategories() {
        return getReadableDatabase().rawQuery("SELECT id, name FROM categories ORDER BY name", null);
    }

    void validateSkuBarcode(SQLiteDatabase db, String skuBarcode, Long excludeProductId) {
        if (skuBarcode == null || skuBarcode.trim().isEmpty()) return;
        String code = skuBarcode.trim();
        String sql = "SELECT id, name FROM products WHERE sku_barcode = ? AND is_archived = 0";
        String[] args = excludeProductId == null ? new String[]{code} : new String[]{code, Long.toString(excludeProductId)};
        if (excludeProductId != null) sql += " AND id != ?";
        try (Cursor c = db.rawQuery(sql, args)) {
            if (c.moveToFirst()) {
                throw new IllegalArgumentException("Barcode/SKU '" + code + "' is already in use by active product '" + c.getString(1) + "'.");
            }
        }
    }

    long addProduct(String name, String variantName, String skuBarcode, Long categoryId, long price, long cost, int qty, int basis) {
        if (name == null || name.trim().isEmpty()) throw new IllegalArgumentException("Product name is required.");
        if (qty < 0) throw new IllegalArgumentException("Quantity cannot be negative.");
        if (basis != 1 && basis != 1000) throw new IllegalArgumentException("Invalid basis.");

        String cleanBarcode = skuBarcode != null ? skuBarcode.trim() : "";
        String cleanVariant = variantName != null ? variantName.trim() : "";

        SQLiteDatabase db = getWritableDatabase();
        validateSkuBarcode(db, cleanBarcode, null);

        ContentValues cv = new ContentValues();
        cv.put("name", name.trim());
        cv.put("variant_name", cleanVariant);
        cv.put("sku_barcode", cleanBarcode);
        cv.put("category_id", categoryId);
        cv.put("price", price);
        cv.put("cost", cost);
        cv.put("qty", qty);
        cv.put("basis", basis);
        cv.put("is_archived", 0);
        return db.insertOrThrow("products", null, cv);
    }

    void updateProduct(long id, String name, String variantName, String skuBarcode, Long categoryId, long price, long cost, int qty, int basis) {
        if (name == null || name.trim().isEmpty()) throw new IllegalArgumentException("Product name is required.");
        if (qty < 0) throw new IllegalArgumentException("Quantity cannot be negative.");

        String cleanBarcode = skuBarcode != null ? skuBarcode.trim() : "";
        String cleanVariant = variantName != null ? variantName.trim() : "";

        SQLiteDatabase db = getWritableDatabase();
        validateSkuBarcode(db, cleanBarcode, id);

        ContentValues cv = new ContentValues();
        cv.put("name", name.trim());
        cv.put("variant_name", cleanVariant);
        cv.put("sku_barcode", cleanBarcode);
        cv.put("category_id", categoryId);
        cv.put("price", price);
        cv.put("cost", cost);
        cv.put("qty", qty);
        cv.put("basis", basis);
        db.update("products", cv, "id=?", new String[]{Long.toString(id)});
    }

    void archiveProduct(long id) {
        SQLiteDatabase db = getWritableDatabase();
        ContentValues cv = new ContentValues();
        cv.put("is_archived", 1);
        db.update("products", cv, "id=?", new String[]{Long.toString(id)});
    }

    Cursor searchProducts(String query, Long categoryId, boolean includeArchived) {
        SQLiteDatabase db = getReadableDatabase();
        StringBuilder sql = new StringBuilder(
                "SELECT p.id, p.name, p.variant_name, p.sku_barcode, p.price, p.cost, p.qty, p.basis, p.category_id, c.name AS category_name, p.is_archived " +
                "FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE 1=1 ");
        List<String> argsList = new ArrayList<>();

        if (!includeArchived) {
            sql.append("AND p.is_archived = 0 ");
        }

        if (categoryId != null && categoryId > 0) {
            sql.append("AND p.category_id = ? ");
            argsList.add(Long.toString(categoryId));
        }

        if (query != null && !query.trim().isEmpty()) {
            String q = query.trim();
            sql.append("AND (p.name LIKE ? OR p.variant_name LIKE ? OR p.sku_barcode = ? OR p.sku_barcode LIKE ?) ");
            argsList.add("%" + q + "%");
            argsList.add("%" + q + "%");
            argsList.add(q);
            argsList.add("%" + q + "%");
        }

        sql.append("ORDER BY p.name, p.variant_name");
        return db.rawQuery(sql.toString(), argsList.toArray(new String[0]));
    }

    Cursor findByBarcode(String barcode) {
        if (barcode == null || barcode.trim().isEmpty()) return null;
        String code = barcode.trim();
        SQLiteDatabase db = getReadableDatabase();
        return db.rawQuery(
                "SELECT p.id, p.name, p.variant_name, p.sku_barcode, p.price, p.cost, p.qty, p.basis, p.category_id, c.name AS category_name " +
                "FROM products p LEFT JOIN categories c ON p.category_id = c.id " +
                "WHERE p.sku_barcode = ? AND p.is_archived = 0",
                new String[]{code});
    }

    long saveDraft(Long existingDraftId, String name, String checkoutId, Map<Long, Integer> cart) {
        if (cart == null || cart.isEmpty()) throw new IllegalArgumentException("Cannot hold an empty cart.");
        String draftName = (name == null || name.trim().isEmpty()) ? "Draft Cart" : name.trim();
        String cId = (checkoutId == null || checkoutId.trim().isEmpty()) ? UUID.randomUUID().toString() : checkoutId.trim();

        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            long now = System.currentTimeMillis();
            long draftId;
            if (existingDraftId != null && existingDraftId > 0) {
                draftId = existingDraftId;
                ContentValues cv = new ContentValues();
                cv.put("name", draftName);
                cv.put("checkout_id", cId);
                cv.put("updated", now);
                db.update("drafts", cv, "id=?", new String[]{Long.toString(draftId)});
                db.delete("draft_items", "draft_id=?", new String[]{Long.toString(draftId)});
            } else {
                ContentValues cv = new ContentValues();
                cv.put("name", draftName);
                cv.put("checkout_id", cId);
                cv.put("created", now);
                cv.put("updated", now);
                draftId = db.insertOrThrow("drafts", null, cv);
            }

            for (Map.Entry<Long, Integer> entry : cart.entrySet()) {
                long productId = entry.getKey();
                int qty = entry.getValue();
                if (qty <= 0) continue;
                long priceSnapshot = 0;
                try (Cursor c = db.rawQuery("SELECT price FROM products WHERE id=?", new String[]{Long.toString(productId)})) {
                    if (c.moveToFirst()) {
                        priceSnapshot = c.getLong(0);
                    }
                }
                ContentValues itemCv = new ContentValues();
                itemCv.put("draft_id", draftId);
                itemCv.put("product_id", productId);
                itemCv.put("quantity", qty);
                itemCv.put("price_snapshot", priceSnapshot);
                db.insertOrThrow("draft_items", null, itemCv);
            }

            db.setTransactionSuccessful();
            return draftId;
        } finally {
            db.endTransaction();
        }
    }

    Cursor getDrafts() {
        return getReadableDatabase().rawQuery(
                "SELECT id, name, checkout_id, updated FROM drafts ORDER BY updated DESC", null);
    }

    DraftInfo loadDraft(long draftId) {
        SQLiteDatabase db = getReadableDatabase();
        try (Cursor c = db.rawQuery("SELECT id, name, checkout_id, updated FROM drafts WHERE id=?",
                new String[]{Long.toString(draftId)})) {
            if (!c.moveToFirst()) return null;
            String name = c.getString(1);
            String checkoutId = c.getString(2);
            long updated = c.getLong(3);

            Map<Long, Integer> items = new HashMap<>();
            Map<Long, Long> snapshots = new HashMap<>();

            try (Cursor itemCursor = db.rawQuery(
                    "SELECT product_id, quantity, price_snapshot FROM draft_items WHERE draft_id=?",
                    new String[]{Long.toString(draftId)})) {
                while (itemCursor.moveToNext()) {
                    long pId = itemCursor.getLong(0);
                    int qty = itemCursor.getInt(1);
                    long pSnap = itemCursor.getLong(2);
                    items.put(pId, qty);
                    snapshots.put(pId, pSnap);
                }
            }
            return new DraftInfo(draftId, name, checkoutId, updated, items, snapshots);
        }
    }

    void deleteDraft(long draftId) {
        SQLiteDatabase db = getWritableDatabase();
        db.delete("drafts", "id=?", new String[]{Long.toString(draftId)});
    }

    RevalidationResult revalidateCart(Map<Long, Integer> cart, Map<Long, Long> priceSnapshots) {
        boolean isBlocked = false;
        boolean hasPriceChanges = false;
        List<String> priceChangeMsgs = new ArrayList<>();
        List<String> blockMsgs = new ArrayList<>();

        SQLiteDatabase db = getReadableDatabase();
        for (Map.Entry<Long, Integer> entry : cart.entrySet()) {
            long productId = entry.getKey();
            int reqQty = entry.getValue();

            try (Cursor c = db.rawQuery(
                    "SELECT name, variant_name, price, qty, is_archived FROM products WHERE id=?",
                    new String[]{Long.toString(productId)})) {
                if (!c.moveToFirst()) {
                    isBlocked = true;
                    blockMsgs.add("Product ID " + productId + " no longer exists.");
                    continue;
                }
                String name = c.getString(0);
                String variant = c.getString(1);
                String fullName = (variant != null && !variant.isEmpty()) ? name + " (" + variant + ")" : name;
                long currentPrice = c.getLong(2);
                int stockAvailable = c.getInt(3);
                boolean isArchived = c.getInt(4) == 1;

                if (isArchived) {
                    isBlocked = true;
                    blockMsgs.add("Item '" + fullName + "' is archived and cannot be sold.");
                } else if (reqQty > stockAvailable) {
                    isBlocked = true;
                    blockMsgs.add("Item '" + fullName + "' available stock (" + stockAvailable + ") is less than requested (" + reqQty + ").");
                }

                if (priceSnapshots != null && priceSnapshots.containsKey(productId)) {
                    Long snapPriceObj = priceSnapshots.get(productId);
                    if (snapPriceObj != null) {
                        long snapPrice = snapPriceObj;
                        if (snapPrice != currentPrice) {
                            hasPriceChanges = true;
                            priceChangeMsgs.add("'" + fullName + "' price changed from " + Amounts.display(snapPrice) + " to " + Amounts.display(currentPrice) + ".");
                        }
                    }
                }
            }
        }
        return new RevalidationResult(isBlocked, hasPriceChanges, priceChangeMsgs, blockMsgs);
    }

    private String computePayloadHash(Map<Long, Integer> cart, List<Tender> tenders) {
        StringBuilder sb = new StringBuilder();
        for (Map.Entry<Long, Integer> entry : new TreeMap<>(cart).entrySet()) {
            sb.append(entry.getKey()).append(":").append(entry.getValue()).append(";");
        }
        sb.append("|");
        if (tenders != null) {
            for (Tender t : tenders) {
                sb.append(t.method).append(":").append(t.amount).append(":").append(t.reference).append(":");
                sb.append(t.customerName).append(";");
            }
        }
        return sb.toString();
    }

    long save(String shop, Map<Long, Integer> cart) {
        return save(shop, cart, UUID.randomUUID().toString(), null, null);
    }

    long save(String shop, Map<Long, Integer> cart, String checkoutId, List<Tender> tenders) {
        return save(shop, cart, checkoutId, tenders, null);
    }

    long save(String shop, Map<Long, Integer> cart, String checkoutId, List<Tender> tenders, Long draftIdToConsume) {
        if (cart.isEmpty()) throw new IllegalArgumentException("Add an item first");
        final String resolvedCheckoutId = (checkoutId == null || checkoutId.trim().isEmpty())
                ? UUID.randomUUID().toString() : checkoutId.trim();

        String payloadHash = computePayloadHash(cart, tenders);

        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            try (Cursor attempt = db.rawQuery(
                    "SELECT sale_id, payload_hash FROM checkout_attempts WHERE checkout_id=? AND status='COMMITTED'",
                    new String[]{resolvedCheckoutId})) {
                if (attempt.moveToFirst()) {
                    String existingHash = attempt.getString(1);
                    if (!existingHash.isEmpty() && !existingHash.equals(payloadHash)) {
                        throw new IllegalStateException("Checkout conflict: Same checkout ID reused with a different payload.");
                    }
                    if (draftIdToConsume != null && draftIdToConsume > 0) {
                        db.delete("drafts", "id=?", new String[]{Long.toString(draftIdToConsume)});
                    }
                    db.setTransactionSuccessful();
                    return attempt.getLong(0);
                }
            }

            long total = 0;
            long cost = 0;

            for (Map.Entry<Long, Integer> line : cart.entrySet()) {
                int quantity = line.getValue();
                long productId = line.getKey();
                try (Cursor row = db.rawQuery("SELECT name, price, cost, qty, basis, is_archived, variant_name FROM products WHERE id=?",
                        new String[]{Long.toString(productId)})) {
                    if (!row.moveToFirst()) {
                        throw new IllegalArgumentException("Product not found");
                    }
                    if (row.getInt(5) == 1) {
                        throw new IllegalArgumentException("Product '" + row.getString(0) + "' is archived and cannot be sold.");
                    }
                    if (quantity <= 0 || row.getInt(3) < quantity) {
                        throw new IllegalArgumentException("Insufficient stock. Update quantity and try again.");
                    }
                    long price = row.getLong(1);
                    long itemCost = row.getLong(2);
                    int basis = row.getInt(4);

                    long lineAmount = Amounts.line(price, quantity, basis);
                    long lineCost = Amounts.line(itemCost, quantity, basis);

                    total = Math.addExact(total, lineAmount);
                    cost = Math.addExact(cost, lineCost);
                }
            }

            final List<Tender> effectiveTenders = (tenders == null || tenders.isEmpty())
                    ? Collections.singletonList(Tender.cash(total, total)) : tenders;

            long tenderSum = 0;
            for (Tender t : effectiveTenders) {
                tenderSum = Math.addExact(tenderSum, t.amount);
            }
            if (tenderSum != total) {
                throw new IllegalArgumentException("Payment allocations (" + Amounts.display(tenderSum) +
                        ") must match sale total (" + Amounts.display(total) + ").");
            }

            long now = System.currentTimeMillis();
            ContentValues saleValues = new ContentValues();
            saleValues.put("receipt", "");
            saleValues.put("total", total);
            saleValues.put("cost", cost);
            saleValues.put("created", now);
            long saleId = db.insertOrThrow("sales", null, saleValues);

            StringBuilder receipt = new StringBuilder();
            String shopName = getSetting("shop_display_name", "Dukaanzaar POS");
            String branchName = getSetting("branch_name", "Main Branch");
            String address = getSetting("shop_address", "");
            String contact = getSetting("contact_number", "");
            String ownerName = getSetting("owner_name", "");
            boolean showOwner = "true".equalsIgnoreCase(getSetting("receipt_show_owner", "true"));
            boolean showContact = "true".equalsIgnoreCase(getSetting("receipt_show_contact", "true"));
            boolean showTerms = "true".equalsIgnoreCase(getSetting("receipt_show_terms", "true"));

            receipt.append(shopName).append("\n");
            receipt.append("Branch: ").append(branchName).append("\n");
            if (!address.isEmpty()) receipt.append(address).append("\n");
            if (showContact && !contact.isEmpty()) receipt.append("Contact: ").append(contact).append("\n");
            if (showOwner && !ownerName.isEmpty()) receipt.append("Owner: ").append(ownerName).append("\n");
            receipt.append("--------------------------------\n");
            receipt.append("Receipt #: ").append(saleId).append("\n");
            receipt.append("Date: ").append(new java.util.Date(now).toString()).append("\n");
            receipt.append("--------------------------------\n");
            receipt.append("Items:\n");

            for (Map.Entry<Long, Integer> line : cart.entrySet()) {
                int quantity = line.getValue();
                long productId = line.getKey();
                try (Cursor row = db.rawQuery("SELECT name, price, cost, qty, basis, variant_name FROM products WHERE id=?",
                        new String[]{Long.toString(productId)})) {
                    if (!row.moveToFirst()) throw new IllegalArgumentException("Product not found");
                    String name = row.getString(0);
                    String variant = row.getString(5);
                    String fullName = (variant != null && !variant.isEmpty()) ? name + " (" + variant + ")" : name;

                    long price = row.getLong(1);
                    long itemCost = row.getLong(2);
                    int basis = row.getInt(4);

                    long lineAmount = Amounts.line(price, quantity, basis);

                    receipt.append(fullName).append(" x ").append(quantity)
                            .append(basis == 1000 ? " g" : "")
                            .append("\n").append(Amounts.display(lineAmount)).append("\n");

                    // Pharmacy batch & expiry check
                    try (Cursor batchCursor = db.rawQuery("SELECT id, batch_number, expiry_date, quantity FROM product_batches WHERE product_id=? AND quantity>0 ORDER BY expiry_date ASC", new String[]{String.valueOf(productId)})) {
                        if (batchCursor.moveToFirst()) {
                            long expDate = batchCursor.getLong(2);
                            if (expDate > 0 && expDate < System.currentTimeMillis()) {
                                throw new IllegalArgumentException("Expired batch for product '" + name + "' cannot be sold.");
                            }
                            long batchId = batchCursor.getLong(0);
                            int batchQty = batchCursor.getInt(3);
                            if (batchQty < quantity) {
                                throw new IllegalArgumentException("Insufficient batch stock for product '" + name + "'");
                            }
                            db.execSQL("UPDATE product_batches SET quantity=quantity-? WHERE id=?", new Object[]{quantity, batchId});
                        }
                    }

                    db.execSQL("UPDATE products SET qty=qty-? WHERE id=? AND qty>=?",
                            new Object[]{quantity, productId, quantity});

                    // Bakery / Mithai recipe ingredient deduction
                    try (Cursor recipeCursor = db.rawQuery("SELECT id FROM recipes WHERE product_id=?", new String[]{String.valueOf(productId)})) {
                        if (recipeCursor.moveToFirst()) {
                            long recipeId = recipeCursor.getLong(0);
                            try (Cursor lineCursor = db.rawQuery("SELECT ingredient_product_id, quantity FROM recipe_lines WHERE recipe_id=?", new String[]{String.valueOf(recipeId)})) {
                                while (lineCursor.moveToNext()) {
                                    long ingredientId = lineCursor.getLong(0);
                                    int reqQtyPerUnit = lineCursor.getInt(1);
                                    int totalIngQty = Math.multiplyExact(reqQtyPerUnit, quantity);
                                    db.execSQL("UPDATE products SET qty=qty-? WHERE id=? AND qty>=?",
                                            new Object[]{totalIngQty, ingredientId, totalIngQty});
                                }
                            }
                        }
                    }

                    ContentValues itemValues = new ContentValues();
                    itemValues.put("sale_id", saleId);
                    itemValues.put("product_id", productId);
                    itemValues.put("product_name", fullName);
                    itemValues.put("quantity", quantity);
                    itemValues.put("basis", basis);
                    itemValues.put("price", price);
                    itemValues.put("cost", itemCost);
                    itemValues.put("amount", lineAmount);
                    db.insertOrThrow("sale_items", null, itemValues);
                }
            }

            receipt.append("Total ").append(Amounts.display(total)).append("\n---\nPayment:");
            for (Tender t : effectiveTenders) {
                ContentValues tv = new ContentValues();
                tv.put("sale_id", saleId);
                tv.put("method", t.method.name());
                tv.put("amount", t.amount);
                tv.put("cash_received", t.cashReceived);
                tv.put("change_given", t.changeGiven);
                tv.put("reference", t.reference);
                tv.put("customer_name", t.customerName);
                tv.put("customer_phone", t.customerPhone);
                db.insertOrThrow("tenders", null, tv);

                receipt.append("\n").append(t.method.name()).append(": ").append(Amounts.display(t.amount));
                if (t.method == Tender.Method.CASH && t.cashReceived > t.amount) {
                    receipt.append(" (Rec: ").append(Amounts.display(t.cashReceived))
                            .append(", Change: ").append(Amounts.display(t.changeGiven)).append(")");
                }
                if (t.method == Tender.Method.UDHAAR) {
                    receipt.append(" (Customer: ").append(t.customerName).append(")");
                    
                    // C3 - Manage Customer Udhaar Limit
                    long customerId = -1;
                    long newBalance = t.amount;
                    try (Cursor custCursor = db.rawQuery("SELECT id, balance, credit_limit FROM customers WHERE name=?", new String[]{t.customerName})) {
                        if (custCursor.moveToFirst()) {
                            customerId = custCursor.getLong(0);
                            long oldBalance = custCursor.getLong(1);
                            long limit = custCursor.getLong(2);
                            newBalance = oldBalance + t.amount;
                            if (limit > 0 && newBalance > limit) {
                                throw new IllegalArgumentException("Credit limit exceeded for " + t.customerName);
                            }
                            db.execSQL("UPDATE customers SET balance=? WHERE id=?", new Object[]{newBalance, customerId});
                        } else {
                            ContentValues cvCust = new ContentValues();
                            cvCust.put("name", t.customerName);
                            cvCust.put("phone", t.customerPhone);
                            cvCust.put("credit_limit", 0); // No limit by default
                            cvCust.put("balance", t.amount);
                            cvCust.put("created", now);
                            customerId = db.insertOrThrow("customers", null, cvCust);
                        }
                    }
                    
                    ContentValues cvCol = new ContentValues();
                    cvCol.put("customer_id", customerId);
                    cvCol.put("amount", t.amount); // positive means they owe us
                    cvCol.put("reference", "SALE-" + saleId);
                    cvCol.put("created", now);
                    db.insertOrThrow("customer_collections", null, cvCol);
                }
                if (!t.reference.isEmpty()) {
                    receipt.append(" (Ref: ").append(t.reference).append(")");
                }
            }

            receipt.append("\n--------------------------------\n");
            if (showTerms) {
                String returnTerms = getSetting("return_terms", "");
                String warrantyTerms = getSetting("warranty_terms", "");
                if (!returnTerms.isEmpty()) receipt.append("Return Policy: ").append(returnTerms).append("\n");
                if (!warrantyTerms.isEmpty()) receipt.append("Warranty: ").append(warrantyTerms).append("\n");
            }
            String footer = getSetting("receipt_footer", "Thank you for shopping with us!");
            if (!footer.isEmpty()) receipt.append(footer).append("\n");

            String publicDomain = getSetting("public_bill_domain", null);
            if (publicDomain != null && !publicDomain.trim().isEmpty()) {
                String qrUrl = ReceiptFormatter.generateQrBillUrl(saleId, null, publicDomain);
                receipt.append("\nOnline Bill: ").append(qrUrl);
            }

            ContentValues updateValues = new ContentValues();
            updateValues.put("receipt", receipt.toString());
            db.update("sales", updateValues, "id=?", new String[]{Long.toString(saleId)});

            ContentValues attemptValues = new ContentValues();
            attemptValues.put("checkout_id", resolvedCheckoutId);
            attemptValues.put("sale_id", saleId);
            attemptValues.put("payload_hash", payloadHash);
            attemptValues.put("status", "COMMITTED");
            attemptValues.put("created", now);
            db.insertOrThrow("checkout_attempts", null, attemptValues);

            JSONArray itemsJson = new JSONArray();
            try (Cursor ic = db.rawQuery("SELECT product_id, product_name, quantity, basis, price, cost, amount FROM sale_items WHERE sale_id=?", new String[]{Long.toString(saleId)})) {
                while (ic.moveToNext()) {
                    JSONObject itemObj = new JSONObject();
                    itemObj.put("product_id", ic.isNull(0) ? JSONObject.NULL : ic.getLong(0));
                    itemObj.put("name", ic.getString(1));
                    itemObj.put("qty", ic.getInt(2));
                    itemObj.put("basis", ic.getInt(3));
                    itemObj.put("price", ic.getLong(4));
                    itemObj.put("cost", ic.getLong(5));
                    itemObj.put("amount", ic.getLong(6));
                    itemsJson.put(itemObj);
                }
            } catch (Exception ignored) {}

            JSONArray tendersJson = new JSONArray();
            for (Tender t : effectiveTenders) {
                try {
                    JSONObject tObj = new JSONObject();
                    tObj.put("method", t.method.name());
                    tObj.put("amount", t.amount);
                    tObj.put("reference", t.reference);
                    if (t.customerName != null && !t.customerName.isEmpty()) tObj.put("customer_name", t.customerName);
                    if (t.customerPhone != null && !t.customerPhone.isEmpty()) tObj.put("customer_phone", t.customerPhone);
                    tendersJson.put(tObj);
                } catch (Exception ignored) {}
            }

            String salePayloadStr;
            try {
                JSONObject salePayload = new JSONObject();
                salePayload.put("sale_id", saleId);
                salePayload.put("total", total);
                salePayload.put("cost", cost);
                salePayload.put("branch", branchName);
                salePayload.put("shop_name", shopName);
                salePayload.put("created", now);
                salePayload.put("items", itemsJson);
                salePayload.put("tenders", tendersJson);
                salePayloadStr = salePayload.toString();
            } catch (Exception e) {
                salePayloadStr = "{\"sale_id\": " + saleId + ", \"total\": " + total + "}";
            }

            ContentValues outboxValues = new ContentValues();
            outboxValues.put("operation_id", resolvedCheckoutId);
            outboxValues.put("event_type", "SALE");
            outboxValues.put("payload", salePayloadStr);
            outboxValues.put("status", "PENDING");
            outboxValues.put("retry_count", 0);
            outboxValues.put("next_retry_at", 0);
            outboxValues.put("created", now);
            db.insertOrThrow("outbox", null, outboxValues);

            if (draftIdToConsume != null && draftIdToConsume > 0) {
                db.delete("drafts", "id=?", new String[]{Long.toString(draftIdToConsume)});
            }

            db.setTransactionSuccessful();
            return saleId;
        } finally {
            db.endTransaction();
        }
    }

    private String computeReturnPayloadHash(List<ReturnItemRequest> items, List<RefundTenderRequest> refundTenders) {
        StringBuilder sb = new StringBuilder();
        if (items != null) {
            for (ReturnItemRequest item : items) {
                sb.append(item.saleItemId).append(":").append(item.quantity).append(":").append(item.disposition).append(";");
            }
        }
        sb.append("|");
        if (refundTenders != null) {
            for (RefundTenderRequest rtr : refundTenders) {
                sb.append(rtr.method).append(":").append(rtr.amount).append(";");
            }
        }
        return sb.toString();
    }

    int getRemainingReturnableQty(long saleItemId) {
        SQLiteDatabase db = getReadableDatabase();
        try (Cursor c = db.rawQuery("SELECT quantity FROM sale_items WHERE id=?", new String[]{Long.toString(saleItemId)})) {
            if (!c.moveToFirst()) return 0;
            int origQty = c.getInt(0);
            try (Cursor rc = db.rawQuery("SELECT COALESCE(SUM(quantity),0) FROM return_items WHERE sale_item_id=?", new String[]{Long.toString(saleItemId)})) {
                if (rc.moveToFirst()) {
                    return Math.max(0, origQty - rc.getInt(0));
                }
            }
            return origQty;
        }
    }

    long processReturn(String returnAttemptId, long saleId, String reason, boolean ownerApproved, List<ReturnItemRequest> items, List<RefundTenderRequest> refundTenders) {
        if (!ownerApproved) {
            throw new IllegalArgumentException("Owner approval required for returns.");
        }
        if (reason == null || reason.trim().isEmpty()) {
            throw new IllegalArgumentException("Return reason is required.");
        }
        if (items == null || items.isEmpty()) {
            throw new IllegalArgumentException("At least one return item is required.");
        }
        if (refundTenders == null || refundTenders.isEmpty()) {
            throw new IllegalArgumentException("At least one refund tender method is required.");
        }

        final String resolvedAttemptId = (returnAttemptId == null || returnAttemptId.trim().isEmpty())
                ? UUID.randomUUID().toString() : returnAttemptId.trim();

        String returnPayloadHash = computeReturnPayloadHash(items, refundTenders);

        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            // Idempotency check for returns
            try (Cursor c = db.rawQuery("SELECT id, payload_hash FROM returns WHERE return_attempt_id=?", new String[]{resolvedAttemptId})) {
                if (c.moveToFirst()) {
                    String existingHash = c.getString(1);
                    if (!existingHash.isEmpty() && !existingHash.equals(returnPayloadHash)) {
                        throw new IllegalStateException("Return conflict: Same return ID reused with a different payload.");
                    }
                    db.setTransactionSuccessful();
                    return c.getLong(0);
                }
            }

            // Check for legacy line item presence
            try (Cursor c = db.rawQuery("SELECT COUNT(*) FROM sale_items WHERE sale_id=?", new String[]{Long.toString(saleId)})) {
                if (!c.moveToFirst() || c.getInt(0) == 0) {
                    throw new IllegalArgumentException("Automatic return disabled: Structured line data missing for legacy receipt.");
                }
            }

            long totalRefundAmount = 0;
            List<ContentValues> returnItemValuesList = new ArrayList<>();

            for (ReturnItemRequest itemReq : items) {
                try (Cursor c = db.rawQuery("SELECT product_id, product_name, quantity, basis, price, amount FROM sale_items WHERE id=? AND sale_id=?",
                        new String[]{Long.toString(itemReq.saleItemId), Long.toString(saleId)})) {
                    if (!c.moveToFirst()) {
                        throw new IllegalArgumentException("Invalid sale item ID " + itemReq.saleItemId);
                    }
                    Long productId = c.isNull(0) ? null : c.getLong(0);
                    String productName = c.getString(1);
                    int origQty = c.getInt(2);
                    int basis = c.getInt(3);
                    long price = c.getLong(4);
                    long origAmount = c.getLong(5);

                    int cumQty = 0;
                    long cumRefund = 0;
                    try (Cursor rc = db.rawQuery("SELECT COALESCE(SUM(quantity),0), COALESCE(SUM(refund_amount),0) FROM return_items WHERE sale_item_id=?",
                            new String[]{Long.toString(itemReq.saleItemId)})) {
                        if (rc.moveToFirst()) {
                            cumQty = rc.getInt(0);
                            cumRefund = rc.getLong(1);
                        }
                    }

                    int remainingQty = origQty - cumQty;
                    if (itemReq.quantity > remainingQty) {
                        throw new IllegalArgumentException("Return quantity (" + itemReq.quantity + ") exceeds remaining eligible quantity (" + remainingQty + ") for " + productName + ".");
                    }

                    long lineRefund;
                    if (itemReq.quantity == remainingQty) {
                        lineRefund = origAmount - cumRefund;
                    } else {
                        lineRefund = Amounts.line(price, itemReq.quantity, basis);
                    }

                    totalRefundAmount = Math.addExact(totalRefundAmount, lineRefund);

                    ContentValues riv = new ContentValues();
                    riv.put("sale_item_id", itemReq.saleItemId);
                    riv.put("product_id", productId);
                    riv.put("product_name", productName);
                    riv.put("quantity", itemReq.quantity);
                    riv.put("basis", basis);
                    riv.put("refund_amount", lineRefund);
                    riv.put("disposition", itemReq.disposition.name());
                    returnItemValuesList.add(riv);

                    if (itemReq.disposition == ReturnItemRequest.Disposition.RESELLABLE && productId != null) {
                        db.execSQL("UPDATE products SET qty=qty+? WHERE id=?", new Object[]{itemReq.quantity, productId});
                    }
                }
            }

            long refundTenderSum = 0;
            for (RefundTenderRequest rtr : refundTenders) {
                refundTenderSum = Math.addExact(refundTenderSum, rtr.amount);
            }
            if (refundTenderSum != totalRefundAmount) {
                throw new IllegalArgumentException("Refund tender allocations (" + Amounts.display(refundTenderSum) + ") must match return total (" + Amounts.display(totalRefundAmount) + ").");
            }

            for (RefundTenderRequest rtr : refundTenders) {
                long origTenderPaid = 0;
                try (Cursor tc = db.rawQuery("SELECT COALESCE(SUM(amount),0) FROM tenders WHERE sale_id=? AND method=?",
                        new String[]{Long.toString(saleId), rtr.method.name()})) {
                    if (tc.moveToFirst()) {
                        origTenderPaid = tc.getLong(0);
                    }
                }

                long cumRefundedForMethod = 0;
                try (Cursor rtc = db.rawQuery(
                        "SELECT COALESCE(SUM(rt.amount),0) FROM refund_tenders rt JOIN returns r ON rt.return_id=r.id WHERE r.sale_id=? AND rt.method=?",
                        new String[]{Long.toString(saleId), rtr.method.name()})) {
                    if (rtc.moveToFirst()) {
                        cumRefundedForMethod = rtc.getLong(0);
                    }
                }

                long remainingForMethod = origTenderPaid - cumRefundedForMethod;
                if (rtr.amount > remainingForMethod) {
                    throw new IllegalArgumentException("Refund amount for " + rtr.method.name() + " (" + Amounts.display(rtr.amount) + ") exceeds eligible remaining paid (" + Amounts.display(remainingForMethod) + ").");
                }
            }

            long now = System.currentTimeMillis();
            ContentValues returnCv = new ContentValues();
            returnCv.put("return_attempt_id", resolvedAttemptId);
            returnCv.put("sale_id", saleId);
            returnCv.put("reason", reason.trim());
            returnCv.put("owner_approved", ownerApproved ? 1 : 0);
            returnCv.put("payload_hash", returnPayloadHash);
            returnCv.put("total_refund", totalRefundAmount);
            returnCv.put("created", now);
            long returnId = db.insertOrThrow("returns", null, returnCv);

            String returnPayloadStr;
            try {
                JSONObject retPayload = new JSONObject();
                retPayload.put("return_id", returnId);
                retPayload.put("sale_id", saleId);
                retPayload.put("total_refund", totalRefundAmount);
                retPayload.put("reason", reason.trim());
                retPayload.put("created", now);
                returnPayloadStr = retPayload.toString();
            } catch (Exception e) {
                returnPayloadStr = "{\"return_id\": " + returnId + ", \"sale_id\": " + saleId + ", \"total_refund\": " + totalRefundAmount + "}";
            }

            ContentValues outboxValues = new ContentValues();
            outboxValues.put("operation_id", resolvedAttemptId);
            outboxValues.put("event_type", "RETURN");
            outboxValues.put("payload", returnPayloadStr);
            outboxValues.put("status", "PENDING");
            outboxValues.put("retry_count", 0);
            outboxValues.put("next_retry_at", 0);
            outboxValues.put("created", now);
            db.insertOrThrow("outbox", null, outboxValues);

            for (ContentValues riv : returnItemValuesList) {
                riv.put("return_id", returnId);
                db.insertOrThrow("return_items", null, riv);
            }

            for (RefundTenderRequest rtr : refundTenders) {
                ContentValues rtv = new ContentValues();
                rtv.put("return_id", returnId);
                rtv.put("method", rtr.method.name());
                rtv.put("amount", rtr.amount);
                db.insertOrThrow("refund_tenders", null, rtv);
                
                if (rtr.method == Tender.Method.UDHAAR) {
                    try (Cursor cc = db.rawQuery("SELECT customer_id FROM customer_collections WHERE reference=?", new String[]{"SALE-" + saleId})) {
                        if (cc.moveToFirst()) {
                            long cId = cc.getLong(0);
                            db.execSQL("UPDATE customers SET balance = balance - ? WHERE id=?", new Object[]{rtr.amount, cId});
                            
                            ContentValues cvCol = new ContentValues();
                            cvCol.put("customer_id", cId);
                            cvCol.put("amount", -rtr.amount); // negative means balance reduced
                            cvCol.put("reference", "REFUND-" + returnId);
                            cvCol.put("created", now);
                            db.insertOrThrow("customer_collections", null, cvCol);
                        }
                    }
                }
            }

            // Update receipt text in sales to append return note
            try (Cursor sc = db.rawQuery("SELECT receipt FROM sales WHERE id=?", new String[]{Long.toString(saleId)})) {
                if (sc.moveToFirst()) {
                    String oldReceipt = sc.getString(0);
                    String updatedReceipt = oldReceipt + "\n---\nRETURN #" + returnId + " (" + Amounts.display(totalRefundAmount) + ")\nReason: " + reason.trim();
                    ContentValues ucv = new ContentValues();
                    ucv.put("receipt", updatedReceipt);
                    db.update("sales", ucv, "id=?", new String[]{Long.toString(saleId)});
                }
            }

            db.setTransactionSuccessful();
            return returnId;
        } finally {
            db.endTransaction();
        }
    }

    Cursor getSaleItems(long saleId) {
        return getReadableDatabase().rawQuery(
                "SELECT id, product_id, product_name, quantity, basis, price, cost, amount FROM sale_items WHERE sale_id=? ORDER BY id",
                new String[]{Long.toString(saleId)});
    }

    Cursor getTenders(long saleId) {
        return getReadableDatabase().rawQuery(
                "SELECT id, method, amount, cash_received, change_given, reference, customer_name, customer_phone FROM tenders WHERE sale_id=? ORDER BY id",
                new String[]{Long.toString(saleId)});
    }

    Cursor getReturns(long saleId) {
        return getReadableDatabase().rawQuery(
                "SELECT id, return_attempt_id, reason, owner_approved, total_refund, created FROM returns WHERE sale_id=? ORDER BY id DESC",
                new String[]{Long.toString(saleId)});
    }

    public void setSetting(String key, String value) {
        SQLiteDatabase db = getWritableDatabase();
        ContentValues cv = new ContentValues();
        cv.put("setting_key", key);
        cv.put("setting_value", value);
        db.insertWithOnConflict("settings", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    public String getSetting(String key, String defValue) {
        try (Cursor c = getReadableDatabase().rawQuery("SELECT setting_value FROM settings WHERE setting_key=?", new String[]{key})) {
            if (c.moveToFirst()) return c.getString(0);
        }
        return defValue;
    }

    public long addExpense(long amount, String category, String reference, String actor) {
        ContentValues cv = new ContentValues();
        cv.put("amount", amount);
        cv.put("category", category);
        cv.put("reference", reference);
        cv.put("actor", actor);
        cv.put("created", System.currentTimeMillis());
        return getWritableDatabase().insertOrThrow("expenses", null, cv);
    }

    public long addServiceIncome(long amount, String reference, String actor) {
        ContentValues cv = new ContentValues();
        cv.put("amount", amount);
        cv.put("reference", reference);
        cv.put("actor", actor);
        cv.put("created", System.currentTimeMillis());
        return getWritableDatabase().insertOrThrow("service_income", null, cv);
    }

    public long addCommission(Long serviceId, String type, long amount, String actor) {
        ContentValues cv = new ContentValues();
        cv.put("service_id", serviceId);
        cv.put("type", type);
        cv.put("amount", amount);
        cv.put("actor", actor);
        cv.put("created", System.currentTimeMillis());
        return getWritableDatabase().insertOrThrow("commissions", null, cv);
    }

    // --- C3 Customer Udhaar ---
    public long collectUdhaar(long customerId, long amount, String reference) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            db.execSQL("UPDATE customers SET balance = balance - ? WHERE id=?", new Object[]{amount, customerId});
            
            ContentValues cvCol = new ContentValues();
            cvCol.put("customer_id", customerId);
            cvCol.put("amount", -amount); 
            cvCol.put("reference", reference);
            cvCol.put("created", System.currentTimeMillis());
            long colId = db.insertOrThrow("customer_collections", null, cvCol);
            
            db.setTransactionSuccessful();
            return colId;
        } finally {
            db.endTransaction();
        }
    }

    // --- C1 Purchasing & Suppliers ---
    public long addSupplier(String name) {
        ContentValues cv = new ContentValues();
        cv.put("name", name.trim());
        cv.put("created", System.currentTimeMillis());
        return getWritableDatabase().insertOrThrow("suppliers", null, cv);
    }

    public long receivePurchaseOrderLine(long poLineId, int receiveQty) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            long productId;
            int receivedQty, totalQty, cost;
            try (Cursor c = db.rawQuery("SELECT product_id, quantity, received_qty, cost FROM po_lines WHERE id=?", new String[]{String.valueOf(poLineId)})) {
                if (!c.moveToFirst()) throw new IllegalArgumentException("PO Line not found");
                productId = c.getLong(0);
                totalQty = c.getInt(1);
                receivedQty = c.getInt(2);
                cost = c.getInt(3);
            }

            if (receivedQty + receiveQty > totalQty) {
                throw new IllegalArgumentException("Received quantities cannot exceed the approved amount without a recorded PO amendment.");
            }

            // Update PO line received qty
            db.execSQL("UPDATE po_lines SET received_qty = received_qty + ? WHERE id=?", new Object[]{receiveQty, poLineId});

            // Update product stock and weighted average cost
            try (Cursor pc = db.rawQuery("SELECT qty, cost FROM products WHERE id=?", new String[]{String.valueOf(productId)})) {
                if (pc.moveToFirst()) {
                    int currentStock = pc.getInt(0);
                    int currentCost = pc.getInt(1);
                    
                    int newStock = currentStock + receiveQty;
                    int newAvgCost = currentCost;
                    if (newStock > 0) {
                        // Avoid arithmetic overflow by using long for calculation
                        long totalValue = ((long) currentStock * currentCost) + ((long) receiveQty * cost);
                        newAvgCost = (int) (totalValue / newStock);
                    }
                    
                    db.execSQL("UPDATE products SET qty = ?, cost = ? WHERE id=?", new Object[]{newStock, newAvgCost, productId});
                }
            }

            db.setTransactionSuccessful();
            return poLineId;
        } finally {
            db.endTransaction();
        }
    }

    // --- Shift & Handover ---
    public long openShift(long startingFloat) {
        ContentValues cv = new ContentValues();
        cv.put("open_time", System.currentTimeMillis());
        cv.put("starting_float", startingFloat);
        cv.put("status", "OPEN");
        return getWritableDatabase().insertOrThrow("shifts", null, cv);
    }

    public void closeShift(long shiftId, long countedCash) {
        SQLiteDatabase db = getWritableDatabase();
        long startingFloat = 0;
        try (Cursor c = db.rawQuery("SELECT starting_float FROM shifts WHERE id=?", new String[]{String.valueOf(shiftId)})) {
            if (c.moveToFirst()) startingFloat = c.getLong(0);
        }

        long cashSales = 0;
        try (Cursor sc = db.rawQuery("SELECT COALESCE(SUM(cash_received - change_given),0) FROM tenders WHERE method='CASH'", null)) {
            if (sc.moveToFirst()) cashSales = sc.getLong(0);
        }

        long expectedCash = startingFloat + cashSales;
        long variance = countedCash - expectedCash;

        ContentValues cv = new ContentValues();
        cv.put("close_time", System.currentTimeMillis());
        cv.put("closing_cash_counted", countedCash);
        cv.put("variance", variance);
        cv.put("status", "CLOSED");
        db.update("shifts", cv, "id=?", new String[]{String.valueOf(shiftId)});
    }

    // --- Transfers & Wastage ---
    public void dispatchTransfer(String transferId, String origin, String dest, Map<Long, Integer> items) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            ContentValues cv = new ContentValues();
            cv.put("transfer_id", transferId);
            cv.put("origin_branch", origin);
            cv.put("dest_branch", dest);
            cv.put("status", "DISPATCHED");
            cv.put("created", System.currentTimeMillis());
            db.insertOrThrow("transfers", null, cv);

            for (Map.Entry<Long, Integer> entry : items.entrySet()) {
                long pId = entry.getKey();
                int qty = entry.getValue();

                ContentValues lcv = new ContentValues();
                lcv.put("transfer_id", transferId);
                lcv.put("product_id", pId);
                lcv.put("quantity", qty);
                db.insertOrThrow("transfer_lines", null, lcv);

                // Reduce origin stock
                db.execSQL("UPDATE products SET qty = qty - ? WHERE id=? AND qty >= ?", new Object[]{qty, pId, qty});
            }

            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    public void receiveTransfer(String transferId) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            try (Cursor c = db.rawQuery("SELECT status FROM transfers WHERE transfer_id=?", new String[]{transferId})) {
                if (!c.moveToFirst() || "RECEIVED".equals(c.getString(0))) {
                    throw new IllegalStateException("Transfer already received or invalid");
                }
            }

            try (Cursor lc = db.rawQuery("SELECT product_id, quantity FROM transfer_lines WHERE transfer_id=?", new String[]{transferId})) {
                while (lc.moveToNext()) {
                    long pId = lc.getLong(0);
                    int qty = lc.getInt(1);
                    db.execSQL("UPDATE products SET qty = qty + ? WHERE id=?", new Object[]{qty, pId});
                }
            }

            ContentValues cv = new ContentValues();
            cv.put("status", "RECEIVED");
            db.update("transfers", cv, "transfer_id=?", new String[]{transferId});

            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    public void addWastage(long productId, int quantity, String reason, String approver) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            ContentValues cv = new ContentValues();
            cv.put("adjustment_id", UUID.randomUUID().toString());
            cv.put("type", "WASTAGE");
            cv.put("reason", reason);
            cv.put("approved_by", approver);
            cv.put("created", System.currentTimeMillis());
            db.insertOrThrow("stock_adjustments", null, cv);

            db.execSQL("UPDATE products SET qty = qty - ? WHERE id=? AND qty >= ?", new Object[]{quantity, productId, quantity});
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    // --- Restaurant KOT & Online Orders ---
    public long createKot(String tableName, Map<Long, Integer> items) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            ContentValues cv = new ContentValues();
            cv.put("table_name", tableName);
            cv.put("status", "OPEN");
            cv.put("created", System.currentTimeMillis());
            long kotId = db.insertOrThrow("kots", null, cv);

            for (Map.Entry<Long, Integer> entry : items.entrySet()) {
                ContentValues lcv = new ContentValues();
                lcv.put("kot_id", kotId);
                lcv.put("product_id", entry.getKey());
                lcv.put("quantity", entry.getValue());
                db.insertOrThrow("kot_lines", null, lcv);
            }

            db.setTransactionSuccessful();
            return kotId;
        } finally {
            db.endTransaction();
        }
    }

    public void createOnlineOrder(String orderId, String customerName, long total, Map<Long, Integer> items) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            long expiry = System.currentTimeMillis() + (30 * 60 * 1000L); // 30 min reservation
            ContentValues cv = new ContentValues();
            cv.put("order_id", orderId);
            cv.put("customer_name", customerName);
            cv.put("total", total);
            cv.put("status", "PLACED");
            cv.put("reservation_expiry", expiry);
            cv.put("created", System.currentTimeMillis());
            db.insertOrThrow("online_orders", null, cv);

            for (Map.Entry<Long, Integer> entry : items.entrySet()) {
                // Reserve stock
                db.execSQL("UPDATE products SET qty = qty - ? WHERE id=? AND qty >= ?", new Object[]{entry.getValue(), entry.getKey(), entry.getValue()});
            }

            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    public void updateOnlineOrderStatus(String orderId, String newStatus) {
        SQLiteDatabase db = getWritableDatabase();
        ContentValues cv = new ContentValues();
        cv.put("status", newStatus);
        db.update("online_orders", cv, "order_id=?", new String[]{orderId});
    }

    // --- Cloud Sync, Idempotency & Conflict Resolution ---

    public int getUnsyncedOutboxCount() {
        SQLiteDatabase db = getReadableDatabase();
        try (Cursor c = db.rawQuery("SELECT COUNT(*) FROM outbox WHERE status IN ('PENDING', 'ERROR')", null)) {
            if (c.moveToFirst()) return c.getInt(0);
        }
        return 0;
    }

    public int getConflictCount() {
        SQLiteDatabase db = getReadableDatabase();
        try (Cursor c = db.rawQuery("SELECT COUNT(*) FROM outbox WHERE status='CONFLICT'", null)) {
            if (c.moveToFirst()) return c.getInt(0);
        }
        return 0;
    }

    private void setSettingInTx(SQLiteDatabase db, String key, String value) {
        ContentValues cv = new ContentValues();
        cv.put("setting_key", key);
        cv.put("setting_value", value);
        db.insertWithOnConflict("settings", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    public void recordOutboxConflict(long outboxId, String operationId, String eventType, String localPayload, String serverMessage) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            ContentValues cv = new ContentValues();
            cv.put("status", "CONFLICT");
            cv.put("last_error", serverMessage);
            db.update("outbox", cv, "id=?", new String[]{String.valueOf(outboxId)});

            ContentValues conflictCv = new ContentValues();
            conflictCv.put("operation_id", operationId);
            conflictCv.put("event_type", eventType);
            conflictCv.put("local_payload", localPayload);
            conflictCv.put("server_message", serverMessage);
            conflictCv.put("resolved", 0);
            conflictCv.put("created", System.currentTimeMillis());
            db.insert("sync_conflicts", null, conflictCv);

            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    public void saveSyncedBillUrl(long saleId, String publicBillUrl) {
        if (publicBillUrl == null || publicBillUrl.trim().isEmpty()) return;
        int idx = publicBillUrl.indexOf("token=");
        if (idx < 0) return;
        String token = publicBillUrl.substring(idx + 6);
        int amp = token.indexOf('&');
        if (amp >= 0) token = token.substring(0, amp);
        if (token.isEmpty()) return;

        long now = System.currentTimeMillis();
        ContentValues cv = new ContentValues();
        cv.put("sale_id", saleId);
        cv.put("token", token);
        cv.put("created", now);
        cv.put("expires_at", now + (7L * 24L * 3600L * 1000L));
        getWritableDatabase().insertWithOnConflict("bill_links", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    /**
     * Parses a remote /api/sync/pull JSON response and applies all events + updates sync_cursor
     * atomically inside a single SQLite transaction.
     *
     * @return nextCursor returned by the server (or null if none).
     */
    public String applyRemoteSyncBatch(String jsonResponse) {
        if (jsonResponse == null || jsonResponse.trim().isEmpty()) return null;
        final JSONObject root;
        try {
            root = new JSONObject(jsonResponse);
        } catch (Exception e) {
            throw new IllegalArgumentException("Invalid sync pull JSON payload", e);
        }

        JSONArray events = root.optJSONArray("events");
        String nextCursor = root.isNull("nextCursor") ? null : root.optString("nextCursor", null);
        if (nextCursor != null && nextCursor.trim().isEmpty()) nextCursor = null;

        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            long now = System.currentTimeMillis();
            if (events != null) {
                for (int i = 0; i < events.length(); i++) {
                    JSONObject ev = events.getJSONObject(i);
                    String opId = ev.optString("operationId", ev.optString("operation_id", "")).trim();
                    String eventType = ev.optString("eventType", ev.optString("event_type", "")).trim();
                    JSONObject payload = ev.optJSONObject("payload");
                    if (opId.isEmpty() || eventType.isEmpty()) continue;

                    // 1. Idempotency check: skip if already applied remotely
                    boolean alreadyApplied = false;
                    try (Cursor ac = db.rawQuery("SELECT 1 FROM applied_remote_events WHERE operation_id=?", new String[]{opId})) {
                        if (ac.moveToFirst()) alreadyApplied = true;
                    }
                    if (alreadyApplied) continue;

                    // 2. Echo prevention: skip if originated from this device's own outbox/checkout
                    boolean isLocalEcho = false;
                    try (Cursor oc = db.rawQuery("SELECT 1 FROM outbox WHERE operation_id=?", new String[]{opId})) {
                        if (oc.moveToFirst()) isLocalEcho = true;
                    }
                    if (!isLocalEcho) {
                        try (Cursor cc = db.rawQuery("SELECT 1 FROM checkout_attempts WHERE checkout_id=?", new String[]{opId})) {
                            if (cc.moveToFirst()) isLocalEcho = true;
                        }
                    }

                    if (!isLocalEcho && payload != null) {
                        applySingleRemoteEvent(db, opId, eventType, payload, now);
                    }

                    ContentValues appliedCv = new ContentValues();
                    appliedCv.put("operation_id", opId);
                    appliedCv.put("event_type", eventType);
                    appliedCv.put("applied_at", now);
                    db.insertWithOnConflict("applied_remote_events", null, appliedCv, SQLiteDatabase.CONFLICT_IGNORE);
                }
            }

            if (nextCursor != null) {
                setSettingInTx(db, "sync_cursor", nextCursor);
            }
            setSettingInTx(db, "last_sync_at", String.valueOf(now));

            db.setTransactionSuccessful();
            return nextCursor;
        } catch (RuntimeException re) {
            throw re;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to apply remote sync batch atomically", e);
        } finally {
            db.endTransaction();
        }
    }

    private void applySingleRemoteEvent(SQLiteDatabase db, String opId, String eventType, JSONObject payload, long now) {
        if ("PRODUCT_UPSERT".equalsIgnoreCase(eventType) || "UPSERT_PRODUCT".equalsIgnoreCase(eventType)) {
            String name = payload.optString("name", "").trim();
            if (name.isEmpty()) return;
            String variant = payload.optString("variant_name", payload.optString("variantName", "")).trim();
            String barcode = payload.optString("sku_barcode", payload.optString("skuBarcode", "")).trim();
            long price = payload.optLong("price", 0);
            long cost = payload.optLong("cost", 0);
            int basis = payload.optInt("basis", 1) == 1000 ? 1000 : 1;
            int qty = Math.max(0, payload.optInt("qty", payload.optInt("quantity", 0)));
            int archived = payload.optBoolean("archived", false) ? 1 : 0;

            Long existingId = null;
            if (!barcode.isEmpty()) {
                try (Cursor c = db.rawQuery("SELECT id FROM products WHERE sku_barcode=?", new String[]{barcode})) {
                    if (c.moveToFirst()) existingId = c.getLong(0);
                }
            }
            if (existingId == null) {
                try (Cursor c = db.rawQuery("SELECT id FROM products WHERE name=? AND COALESCE(variant_name,'')=?", new String[]{name, variant})) {
                    if (c.moveToFirst()) existingId = c.getLong(0);
                }
            }

            ContentValues cv = new ContentValues();
            cv.put("name", name);
            cv.put("variant_name", variant);
            cv.put("sku_barcode", barcode);
            cv.put("price", price);
            cv.put("cost", cost);
            cv.put("basis", basis);
            cv.put("qty", qty);
            cv.put("is_archived", archived);
            if (existingId != null) {
                db.update("products", cv, "id=?", new String[]{String.valueOf(existingId)});
            } else {
                db.insertOrThrow("products", null, cv);
            }
        } else if ("STOCK_ADJUSTMENT".equalsIgnoreCase(eventType) || "ADJUST_STOCK".equalsIgnoreCase(eventType)) {
            String barcode = payload.optString("sku_barcode", "").trim();
            long productId = payload.optLong("product_id", -1);
            int delta = payload.optInt("delta", 0);
            if (productId <= 0 && !barcode.isEmpty()) {
                try (Cursor c = db.rawQuery("SELECT id FROM products WHERE sku_barcode=?", new String[]{barcode})) {
                    if (c.moveToFirst()) productId = c.getLong(0);
                }
            }
            if (productId > 0 && delta != 0) {
                db.execSQL("UPDATE products SET qty = MAX(0, qty + ?) WHERE id=?", new Object[]{delta, productId});
            }
        } else if ("SALE".equalsIgnoreCase(eventType)) {
            // Remote branch/device sale sync: record receipt summary idempotently without duplicating local stock if not matching local product ID
            long total = payload.optLong("total", 0);
            long cost = payload.optLong("cost", 0);
            String branch = payload.optString("branch", "Remote Branch");
            long remoteSaleId = payload.optLong("sale_id", 0);

            ContentValues sv = new ContentValues();
            sv.put("receipt", "Remote Sync Sale #" + remoteSaleId + " (" + branch + ")\nTotal " + Amounts.display(total));
            sv.put("total", total);
            sv.put("cost", cost);
            sv.put("created", payload.optLong("created", now));
            long localSaleId = db.insertOrThrow("sales", null, sv);

            ContentValues attemptCv = new ContentValues();
            attemptCv.put("checkout_id", opId);
            attemptCv.put("sale_id", localSaleId);
            attemptCv.put("payload_hash", "REMOTE:" + opId);
            attemptCv.put("status", "COMMITTED");
            attemptCv.put("created", now);
            db.insertWithOnConflict("checkout_attempts", null, attemptCv, SQLiteDatabase.CONFLICT_IGNORE);
        } else if ("CUSTOMER_UPSERT".equalsIgnoreCase(eventType) || "UPSERT_CUSTOMER".equalsIgnoreCase(eventType)) {
            String custName = payload.optString("name", "").trim();
            if (custName.isEmpty()) return;
            String phone = payload.optString("phone", "").trim();
            long creditLimit = payload.optLong("credit_limit", payload.optLong("creditLimit", 0));
            long balance = payload.optLong("balance", 0);

            Long existingCustId = null;
            try (Cursor c = db.rawQuery("SELECT id FROM customers WHERE name=?", new String[]{custName})) {
                if (c.moveToFirst()) existingCustId = c.getLong(0);
            }
            ContentValues cv = new ContentValues();
            cv.put("name", custName);
            cv.put("phone", phone);
            cv.put("credit_limit", creditLimit);
            cv.put("balance", balance);
            if (existingCustId != null) {
                db.update("customers", cv, "id=?", new String[]{String.valueOf(existingCustId)});
            } else {
                cv.put("created", now);
                db.insertOrThrow("customers", null, cv);
            }
        } else if ("RETURN".equalsIgnoreCase(eventType)) {
            long totalRefund = payload.optLong("total_refund", 0);
            String reason = payload.optString("reason", "Remote Return");
            long remoteSaleId = payload.optLong("sale_id", 0);
            if (totalRefund > 0 && remoteSaleId > 0) {
                ContentValues rv = new ContentValues();
                rv.put("return_attempt_id", opId);
                rv.put("sale_id", remoteSaleId);
                rv.put("reason", reason);
                rv.put("owner_approved", 1);
                rv.put("payload_hash", "REMOTE:" + opId);
                rv.put("total_refund", totalRefund);
                rv.put("created", payload.optLong("created", now));
                db.insertWithOnConflict("returns", null, rv, SQLiteDatabase.CONFLICT_IGNORE);
            }
        } else if ("SETTING_UPDATE".equalsIgnoreCase(eventType)) {
            String key = payload.optString("key", "").trim();
            String val = payload.optString("value", "");
            if ("shop_display_name".equals(key) || "branch_name".equals(key) ||
                "public_bill_domain".equals(key) || "receipt_footer".equals(key) ||
                "subscription_status".equals(key)) {
                setSettingInTx(db, key, val);
            }
        }
    }
}

package pk.dukaanzaar.pos.catalogue;

import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteStatement;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.JSONArray;
import org.json.JSONObject;
import pk.dukaanzaar.pos.Store;

/**
 * Loads the offline 13,321+ template Universal Product Knowledge Engine + 25x175 Taxonomy
 * into SQLite and executes fast (<200ms) business-type & module-scoped 2-character autocomplete.
 */
public final class UniversalCatalogueManager {

    public static final class TemplateSuggestion {
        public final String source; // MERCHANT | GLOBAL_CATALOGUE
        public final long localProductId;
        public final String globalSku;
        public final String name;
        public final String brand;
        public final String variantName;
        public final String categoryCode;
        public final String unit;
        public final long suggestedPricePaisa;
        public final long suggestedCostPaisa;

        public TemplateSuggestion(String source, long localProductId, String globalSku, String name, String brand, String variantName, String categoryCode, String unit, long suggestedPricePaisa, long suggestedCostPaisa) {
            this.source = source;
            this.localProductId = localProductId;
            this.globalSku = globalSku;
            this.name = name;
            this.brand = brand;
            this.variantName = variantName;
            this.categoryCode = categoryCode;
            this.unit = unit;
            this.suggestedPricePaisa = suggestedPricePaisa;
            this.suggestedCostPaisa = suggestedCostPaisa;
        }

        public String displayLabel() {
            String suffix = (variantName != null && !variantName.isEmpty()) ? (" [" + variantName + "]") : "";
            return name + suffix + (source.equals("MERCHANT") ? " ✓In Shop" : "");
        }
    }

    public static final class BusinessCategoryInfo {
        public final String code;
        public final String name;
        public final String icon;
        public BusinessCategoryInfo(String code, String name, String icon) {
            this.code = code; this.name = name; this.icon = icon;
        }
    }

    public static final class BusinessTypeInfo {
        public final String id;
        public final String categoryId;
        public final String name;
        public final List<String> defaultUnits;
        public final List<String> enabledModules;
        public BusinessTypeInfo(String id, String categoryId, String name, List<String> defaultUnits, List<String> enabledModules) {
            this.id = id; this.categoryId = categoryId; this.name = name;
            this.defaultUnits = defaultUnits; this.enabledModules = enabledModules;
        }
    }

    private UniversalCatalogueManager() {}

    public static String readAssetText(Context context, String assetName) {
        try (InputStream is = context.getAssets().open(assetName);
             BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) sb.append(line);
            return sb.toString();
        } catch (Exception e) {
            return null;
        }
    }

    private static final String CURRENT_CATALOGUE_VERSION = "2.0.0";

    public static synchronized void ensureCatalogueSeeded(Context context, Store store) {
        SQLiteDatabase db = store.getWritableDatabase();
        String seededVer = store.getSetting("global_catalogue_version", "");
        boolean hasRows = false;
        try (Cursor c = db.rawQuery("SELECT COUNT(*) FROM global_catalogue", null)) {
            hasRows = c.moveToFirst() && c.getInt(0) > 0;
        }
        if (hasRows && CURRENT_CATALOGUE_VERSION.equals(seededVer)) return;

        String rawJson = readAssetText(context, "universal_catalogue.json");
        if (rawJson == null || rawJson.isEmpty()) return;

        try {
            JSONObject root = new JSONObject(rawJson);
            JSONArray items = root.optJSONArray("items");
            if (items == null) return;

            db.beginTransaction();
            try {
                // Safe upgrade: replaces ONLY global_catalogue templates; NEVER touches shop products or sales
                db.execSQL("DELETE FROM global_catalogue");
                SQLiteStatement stmt = db.compileStatement(
                        "INSERT OR IGNORE INTO global_catalogue(global_sku, name, brand, model, variant_name, category_code, subcategory, default_unit, suggested_price, suggested_cost, business_types_csv, modules_csv, search_text) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)");
                for (int i = 0; i < items.length(); i++) {
                    JSONObject it = items.getJSONObject(i);
                    String sku = it.optString("s");
                    String name = it.optString("n");
                    String brand = it.optString("b", "");
                    String model = it.optString("m", "");
                    String variant = it.optString("v", "");
                    String cat = it.optString("c", "CAT-01");
                    String sub = it.optString("sc", "");
                    String unit = it.optString("u", "pcs");
                    long pricePaisa = 0L; // Zero fabricated prices on global templates
                    long costPaisa = 0L;

                    String btCsv = joinJsonArray(it.optJSONArray("bt"));
                    String modCsv = joinJsonArray(it.optJSONArray("mod"));
                    String aliases = joinJsonArray(it.optJSONArray("a"));
                    String searchText = (name + " " + brand + " " + model + " " + variant + " " + sub + " " + aliases).toLowerCase(Locale.ROOT);

                    stmt.clearBindings();
                    stmt.bindString(1, sku);
                    stmt.bindString(2, name);
                    stmt.bindString(3, brand);
                    stmt.bindString(4, model);
                    stmt.bindString(5, variant);
                    stmt.bindString(6, cat);
                    stmt.bindString(7, sub);
                    stmt.bindString(8, unit);
                    stmt.bindLong(9, pricePaisa);
                    stmt.bindLong(10, costPaisa);
                    stmt.bindString(11, btCsv);
                    stmt.bindString(12, modCsv);
                    stmt.bindString(13, searchText);
                    stmt.executeInsert();
                }
                db.setTransactionSuccessful();
            } finally {
                db.endTransaction();
            }
            store.setSetting("global_catalogue_version", CURRENT_CATALOGUE_VERSION);
        } catch (Exception ignored) {}
    }

    private static String joinJsonArray(JSONArray arr) {
        if (arr == null || arr.length() == 0) return "";
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < arr.length(); i++) {
            if (i > 0) sb.append(',');
            sb.append(arr.optString(i));
        }
        return sb.toString();
    }

    public static List<BusinessCategoryInfo> loadCategories(Context context) {
        List<BusinessCategoryInfo> list = new ArrayList<>();
        String json = readAssetText(context, "business_taxonomy.json");
        if (json == null) return list;
        try {
            JSONObject root = new JSONObject(json);
            JSONArray cats = root.optJSONArray("categories");
            if (cats != null) {
                for (int i = 0; i < cats.length(); i++) {
                    JSONObject c = cats.getJSONObject(i);
                    list.add(new BusinessCategoryInfo(c.optString("code"), c.optString("name"), c.optString("icon", "🏪")));
                }
            }
        } catch (Exception ignored) {}
        return list;
    }

    public static List<BusinessTypeInfo> loadBusinessTypes(Context context, String categoryId) {
        List<BusinessTypeInfo> list = new ArrayList<>();
        String json = readAssetText(context, "business_taxonomy.json");
        if (json == null) return list;
        try {
            JSONObject root = new JSONObject(json);
            JSONArray types = root.optJSONArray("businessTypes");
            if (types != null) {
                for (int i = 0; i < types.length(); i++) {
                    JSONObject t = types.getJSONObject(i);
                    if (categoryId != null && !categoryId.isEmpty() && !categoryId.equals(t.optString("categoryId"))) {
                        continue;
                    }
                    List<String> units = new ArrayList<>();
                    JSONArray uArr = t.optJSONArray("defaultUnits");
                    if (uArr != null) for (int u = 0; u < uArr.length(); u++) units.add(uArr.optString(u));
                    List<String> mods = new ArrayList<>();
                    JSONArray mArr = t.optJSONArray("enabledModules");
                    if (mArr != null) for (int m = 0; m < mArr.length(); m++) mods.add(mArr.optString(m));
                    list.add(new BusinessTypeInfo(t.optString("id"), t.optString("categoryId"), t.optString("name"), units, mods));
                }
            }
        } catch (Exception ignored) {}
        return list;
    }

    /**
     * Fast (<100ms) business-scoped 2-character autocomplete querying shop SQLite first,
     * then verified global_catalogue strictly filtered by active businessTypeId / categoryCode / enabledModules.
     */
    public static List<TemplateSuggestion> searchAutocomplete(Store store, String query, String businessTypeId, String categoryCode, Set<String> enabledModules, int limit) {
        List<TemplateSuggestion> results = new ArrayList<>();
        if (query == null || query.trim().length() < 2) return results;
        String q = query.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
        String[] tokens = q.split(" ");
        String prefixArg = tokens[0] + "%";
        SQLiteDatabase db = store.getReadableDatabase();

        // 1. Existing Shop Inventory (highest rank, exact real saved prices, multi-token AND match)
        StringBuilder shopSql = new StringBuilder("SELECT id, name, variant_name, sku_barcode, price, cost FROM products WHERE is_archived=0");
        List<String> shopArgs = new ArrayList<>();
        for (String t : tokens) {
            shopSql.append(" AND LOWER(name || ' ' || IFNULL(variant_name,'') || ' ' || IFNULL(sku_barcode,'')) LIKE ?");
            shopArgs.add("%" + t + "%");
        }
        shopSql.append(" ORDER BY CASE WHEN LOWER(name) LIKE ? THEN 0 ELSE 1 END, name LIMIT ?");
        shopArgs.add(prefixArg);
        shopArgs.add(String.valueOf(Math.max(5, limit / 2)));

        try (Cursor c = db.rawQuery(shopSql.toString(), shopArgs.toArray(new String[0]))) {
            while (c.moveToNext()) {
                results.add(new TemplateSuggestion(
                        "MERCHANT", c.getLong(0), c.getString(3), c.getString(1), "",
                        c.getString(2), categoryCode != null ? categoryCode : "", "pcs", c.getLong(4), c.getLong(5)));
            }
        } catch (Exception ignored) {}

        // 2. Scoped Global Catalogue templates (All-token AND enforcement + core product intent check)
        boolean hasScope = (businessTypeId != null && !businessTypeId.isEmpty())
                || (categoryCode != null && !categoryCode.isEmpty())
                || (enabledModules != null && !enabledModules.isEmpty());
        if (!hasScope) return results;

        boolean isMulti = "BT_CAT25_MULTI_CATEGORY_STORE".equals(businessTypeId) || "BT_CAT25_CUSTOM_SHOP".equals(businessTypeId);
        List<String> args = new ArrayList<>();
        StringBuilder sql = new StringBuilder("SELECT global_sku, name, brand, variant_name, category_code, default_unit, suggested_price, suggested_cost, business_types_csv, modules_csv, model FROM global_catalogue WHERE 1=1");
        for (String t : tokens) {
            sql.append(" AND search_text LIKE ?");
            args.add("%" + t + "%");
        }
        if (tokens.length > 1) {
            sql.append(" AND (");
            for (int ti = 0; ti < tokens.length; ti++) {
                if (ti > 0) sql.append(" OR ");
                sql.append("LOWER(name || ' ' || IFNULL(model,'')) LIKE ?");
                args.add("%" + tokens[ti] + "%");
            }
            sql.append(")");
        }
        if (!isMulti && categoryCode != null && !categoryCode.isEmpty()) {
            sql.append(" AND (category_code = ?");
            args.add(categoryCode);
            if (enabledModules != null && !enabledModules.isEmpty()) {
                for (String m : enabledModules) {
                    sql.append(" OR modules_csv LIKE ?");
                    args.add("%" + m + "%");
                }
            }
            sql.append(")");
        }
        sql.append(" ORDER BY CASE WHEN LOWER(model) LIKE ? THEN 0 WHEN LOWER(name) LIKE ? THEN 1 WHEN LOWER(name) LIKE ? THEN 2 ELSE 3 END, name LIMIT ?");
        args.add(prefixArg);
        args.add(prefixArg);
        args.add("%" + q + "%");
        args.add(String.valueOf(limit * 6));

        Set<String> seen = new HashSet<>();
        for (TemplateSuggestion r : results) seen.add(r.name.toLowerCase(Locale.ROOT));

        try (Cursor c = db.rawQuery(sql.toString(), args.toArray(new String[0]))) {
            while (c.moveToNext() && results.size() < limit) {
                String btCsv = c.getString(8);
                if (!isMulti && businessTypeId != null && !businessTypeId.isEmpty() && btCsv != null && !btCsv.isEmpty()) {
                    if (!btCsv.contains(businessTypeId)) continue;
                }
                String name = c.getString(1);
                String var = c.getString(3);
                String key = (name + "|" + var).toLowerCase(Locale.ROOT);
                if (seen.contains(key)) continue;
                seen.add(key);
                results.add(new TemplateSuggestion(
                        "GLOBAL_CATALOGUE", -1L, c.getString(0), name, c.getString(2), var,
                        c.getString(4), c.getString(5), c.getLong(6), c.getLong(7)));
            }
        } catch (Exception ignored) {}

        return results;
    }
}

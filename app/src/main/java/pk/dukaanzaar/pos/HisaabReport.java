package pk.dukaanzaar.pos;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;

public class HisaabReport {
    public long sales = 0;
    public long salesCost = 0;
    public long refunds = 0;
    public long returnedCost = 0;
    public long damagedCost = 0;
    public long serviceIncome = 0;
    public long commission = 0;
    public long expenses = 0;
    public long outstandingUdhaar = 0;
    public long udhaarCollections = 0;

    public void calculate(Store store) {
        SQLiteDatabase db = store.getReadableDatabase();
        try (Cursor c = db.rawQuery("SELECT COALESCE(SUM(total),0), COALESCE(SUM(cost),0) FROM sales", null)) {
            if (c.moveToFirst()) {
                sales = c.getLong(0);
                salesCost = c.getLong(1);
            }
        }
        try (Cursor c = db.rawQuery("SELECT COALESCE(SUM(total_refund),0) FROM returns", null)) {
            if (c.moveToFirst()) {
                refunds = c.getLong(0);
            }
        }
        try (Cursor c = db.rawQuery("SELECT COALESCE(SUM(CASE WHEN ri.basis=1000 THEN (si.cost * ri.quantity)/1000 ELSE (si.cost * ri.quantity) END),0) FROM return_items ri JOIN sale_items si ON ri.sale_item_id = si.id WHERE ri.disposition='RESELLABLE'", null)) {
            if (c.moveToFirst()) returnedCost = c.getLong(0);
        }
        try (Cursor c = db.rawQuery("SELECT COALESCE(SUM(CASE WHEN ri.basis=1000 THEN (si.cost * ri.quantity)/1000 ELSE (si.cost * ri.quantity) END),0) FROM return_items ri JOIN sale_items si ON ri.sale_item_id = si.id WHERE ri.disposition='DAMAGED'", null)) {
            if (c.moveToFirst()) damagedCost = c.getLong(0);
        }
        try (Cursor c = db.rawQuery("SELECT COALESCE(SUM(amount),0) FROM service_income", null)) {
            if (c.moveToFirst()) serviceIncome = c.getLong(0);
        }
        try (Cursor c = db.rawQuery("SELECT COALESCE(SUM(amount),0) FROM commissions", null)) {
            if (c.moveToFirst()) commission = c.getLong(0);
        }
        try (Cursor c = db.rawQuery("SELECT COALESCE(SUM(amount),0) FROM expenses", null)) {
            if (c.moveToFirst()) expenses = c.getLong(0);
        }
        try (Cursor c = db.rawQuery("SELECT COALESCE(SUM(amount),0) FROM tenders WHERE method='UDHAAR'", null)) {
            if (c.moveToFirst()) outstandingUdhaar = c.getLong(0);
        }
        // Refunds against UDHAAR count as reducing outstanding Udhaar.
        try (Cursor c = db.rawQuery("SELECT COALESCE(SUM(amount),0) FROM refund_tenders WHERE method='UDHAAR'", null)) {
            if (c.moveToFirst()) outstandingUdhaar -= c.getLong(0);
        }
    }

    public long getNetMerchandiseSales() { return sales - refunds; }
    public long getNetCost() { return salesCost - returnedCost - damagedCost; }
    public long getGrossProfit() { return getNetMerchandiseSales() - getNetCost(); }
    public long getNetProfit() { return getGrossProfit() + serviceIncome + commission - expenses - damagedCost; }
}

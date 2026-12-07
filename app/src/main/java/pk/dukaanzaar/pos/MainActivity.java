package pk.dukaanzaar.pos;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.widget.*;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.util.*;
import org.json.JSONArray;
import org.json.JSONObject;
import pk.dukaanzaar.pos.business.UniversalOnboardingDialogHelper;
import pk.dukaanzaar.pos.catalogue.UniversalCatalogueManager;
import pk.dukaanzaar.pos.printing.LabelPrintManager;
import pk.dukaanzaar.pos.qr.IdentifierEngine;
import pk.dukaanzaar.pos.ui.ResponsiveLayoutHelper;

public final class MainActivity extends Activity {
    // Design System Color Palette
    private static final int NAVY = 0xff0b192c;
    private static final int DEEP_BLUE = 0xff2458eb;
    private static final int LIGHT_BG = 0xfff4f6fb;
    private static final int SURFACE_WHITE = 0xffffffff;
    private static final int TEXT_PRIMARY = 0xff0f172a;
    private static final int TEXT_MUTED = 0xff64748b;
    private static final int BORDER_COLOR = 0xffe2e8f0;
    private static final int SUCCESS_GREEN = 0xff10b981;
    private static final int WARNING_AMBER = 0xfff59e0b;
    private static final int ERROR_RED = 0xffef4444;
    private static final int INFO_PURPLE = 0xff6366f1;

    private static final int PERM_BT = 41;
    private static final int PERM_CAM = 42;

    private final Map<Long, Integer> cart = new LinkedHashMap<>();
    private final Map<Long, Long> activePriceSnapshots = new HashMap<>();
    private String activeDraftId = null;
    private boolean isOwner = false;
    private int invalidPinAttempts = 0;
    private long lockoutEndTime = 0;

    private FrameLayout rootFrame;
    private LinearLayout page;
    private FrameLayout drawerOverlay;
    private LinearLayout drawerContent;
    private Store store;
    private String shop;
    private boolean printing;
    private String pendingReceipt;

    private String searchQuery = "";
    private Long selectedCategoryId = null;
    private String currentActiveTab = "home";
    private final IdentifierEngine.ScanDebouncer scanDebouncer = new IdentifierEngine.ScanDebouncer(900);

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        store = new Store(this);
        shop = store.getSetting("shop_display_name", getPreferences(MODE_PRIVATE).getString("shop", "Dukaanzaar POS"));

        if (state != null) {
            currentActiveTab = state.getString("currentActiveTab", "home");
            searchQuery = state.getString("searchQuery", "");
            if (state.containsKey("selectedCategoryId")) {
                long catVal = state.getLong("selectedCategoryId", -1L);
                selectedCategoryId = catVal > 0 ? catVal : null;
            }
        }

        new Thread(() -> UniversalCatalogueManager.ensureCatalogueSeeded(getApplicationContext(), store)).start();

        androidx.work.PeriodicWorkRequest syncWork = new androidx.work.PeriodicWorkRequest.Builder(
                SyncWorker.class, 15, java.util.concurrent.TimeUnit.MINUTES)
                .setConstraints(new androidx.work.Constraints.Builder()
                        .setRequiredNetworkType(androidx.work.NetworkType.CONNECTED)
                        .build())
                .setBackoffCriteria(androidx.work.BackoffPolicy.EXPONENTIAL, 30, java.util.concurrent.TimeUnit.SECONDS)
                .build();
        androidx.work.WorkManager.getInstance(this).enqueueUniquePeriodicWork(
                "DukaanzaarSync", androidx.work.ExistingPeriodicWorkPolicy.KEEP, syncWork);

        restoreActiveCartState();

        String activeCheckoutId = getPreferences(MODE_PRIVATE).getString("active_checkout_id", null);
        if (activeCheckoutId != null) {
            Long committedSaleId = store.getCommittedSaleId(activeCheckoutId);
            if (committedSaleId != null) {
                getPreferences(MODE_PRIVATE).edit().remove("active_checkout_id").apply();
                clearActiveCartState();
                toast("Recovered completed sale #" + committedSaleId);
                receipt(committedSaleId);
                return;
            }
        }

        boolean isLoggedIn = "true".equalsIgnoreCase(store.getSetting("user_logged_in", "false"))
                && !store.getSetting("auth_token", "").trim().isEmpty()
                && !store.getSetting("tenant_id", "").trim().isEmpty();
        if (!isLoggedIn) {
            showLoginDialog();
            return;
        }

        if ("sale".equals(currentActiveTab)) sale();
        else if ("stock".equals(currentActiveTab)) stock();
        else if ("settings".equals(currentActiveTab)) settingsScreen();
        else home();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        saveActiveCartState();
        outState.putString("currentActiveTab", currentActiveTab);
        outState.putString("searchQuery", searchQuery != null ? searchQuery : "");
        if (selectedCategoryId != null) outState.putLong("selectedCategoryId", selectedCategoryId);
    }

    @Override
    public void onBackPressed() {
        if (drawerOverlay != null && drawerOverlay.getVisibility() == View.VISIBLE) {
            closeDrawer();
        } else {
            super.onBackPressed();
        }
    }

    private void saveActiveCartState() {
        StringBuilder sb = new StringBuilder();
        for (Map.Entry<Long, Integer> entry : cart.entrySet()) {
            sb.append(entry.getKey()).append(":").append(entry.getValue()).append(";");
        }
        getPreferences(MODE_PRIVATE).edit().putString("active_cart_state", sb.toString()).apply();
    }

    private void restoreActiveCartState() {
        String saved = getPreferences(MODE_PRIVATE).getString("active_cart_state", null);
        if (saved == null || saved.isEmpty()) return;
        cart.clear();
        String[] pairs = saved.split(";");
        for (String pair : pairs) {
            if (pair.isEmpty()) continue;
            String[] kv = pair.split(":");
            if (kv.length == 2) {
                try {
                    long pid = Long.parseLong(kv[0]);
                    int qty = Integer.parseInt(kv[1]);
                    if (qty > 0) cart.put(pid, qty);
                } catch (NumberFormatException ignored) {}
            }
        }
    }

    private void clearActiveCartState() {
        cart.clear();
        activePriceSnapshots.clear();
        activeDraftId = null;
        getPreferences(MODE_PRIVATE).edit().remove("active_cart_state").apply();
    }

    // --- DB Helper Wrappers ---

    private int getPendingSyncCount() {
        return store.getUnsyncedOutboxCount();
    }

    private void triggerImmediateSync() {
        androidx.work.OneTimeWorkRequest req = new androidx.work.OneTimeWorkRequest.Builder(SyncWorker.class)
                .setConstraints(new androidx.work.Constraints.Builder()
                        .setRequiredNetworkType(androidx.work.NetworkType.CONNECTED)
                        .build())
                .setBackoffCriteria(androidx.work.BackoffPolicy.EXPONENTIAL, 30, java.util.concurrent.TimeUnit.SECONDS)
                .build();
        androidx.work.WorkManager.getInstance(this).enqueueUniqueWork(
                "DukaanzaarSyncImmediate", androidx.work.ExistingWorkPolicy.REPLACE, req);
    }

    private Cursor getSalesCursor() {
        return store.getReadableDatabase().rawQuery("SELECT id, total, created FROM sales ORDER BY id DESC", null);
    }

    private Cursor getCustomersCursor() {
        return store.getReadableDatabase().rawQuery("SELECT id, name, phone, balance, credit_limit FROM customers", null);
    }

    private String getReceiptText(long saleId) {
        SQLiteDatabase db = store.getReadableDatabase();
        try (Cursor c = db.rawQuery("SELECT receipt FROM sales WHERE id=?", new String[]{String.valueOf(saleId)})) {
            if (c.moveToFirst()) return c.getString(0);
        }
        return "Receipt #" + saleId + " not found.";
    }

    // --- UI Structure & Layout Helpers ---

    private void screen(String title, String activeTab) {
        this.currentActiveTab = activeTab;
        rootFrame = new FrameLayout(this);
        rootFrame.setBackgroundColor(LIGHT_BG);
        setContentView(rootFrame);

        LinearLayout mainLayout = new LinearLayout(this);
        mainLayout.setOrientation(LinearLayout.VERTICAL);
        rootFrame.addView(mainLayout, new FrameLayout.LayoutParams(-1, -1));

        // Top App Bar
        LinearLayout topBar = new LinearLayout(this);
        topBar.setOrientation(LinearLayout.HORIZONTAL);
        topBar.setBackgroundColor(NAVY);
        topBar.setGravity(Gravity.CENTER_VERTICAL);
        int p12 = dp(12);
        topBar.setPadding(p12, p12, p12, p12);

        TextView hamburger = new TextView(this);
        hamburger.setText(" ☰ ");
        hamburger.setTextSize(22);
        hamburger.setTextColor(Color.WHITE);
        hamburger.setPadding(0, 0, dp(12), 0);
        hamburger.setOnClickListener(v -> toggleDrawer());
        topBar.addView(hamburger);

        TextView titleView = new TextView(this);
        titleView.setText(title);
        titleView.setTextSize(18);
        titleView.setTypeface(Typeface.DEFAULT_BOLD);
        titleView.setTextColor(Color.WHITE);
        titleView.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));
        topBar.addView(titleView);

        // Right side Status & Profile Badges
        int pending = getPendingSyncCount();
        TextView statusBadge = new TextView(this);
        statusBadge.setText(pending > 0 ? "Offline (" + pending + ")" : "Online");
        statusBadge.setTextSize(11);
        statusBadge.setTextColor(Color.WHITE);
        statusBadge.setPadding(dp(6), dp(3), dp(6), dp(3));
        statusBadge.setBackground(drawable(pending > 0 ? INFO_PURPLE : SUCCESS_GREEN, dp(12)));
        topBar.addView(statusBadge);

        TextView profileBtn = new TextView(this);
        profileBtn.setText(isOwner ? " 👤 Owner " : " 👤 Cashier ");
        profileBtn.setTextSize(11);
        profileBtn.setTypeface(Typeface.DEFAULT_BOLD);
        profileBtn.setTextColor(Color.WHITE);
        profileBtn.setPadding(dp(6), dp(3), dp(6), dp(3));
        profileBtn.setBackground(drawable(isOwner ? DEEP_BLUE : TEXT_MUTED, dp(12)));
        profileBtn.setOnClickListener(v -> toggleRole());
        LinearLayout.LayoutParams lpProfile = new LinearLayout.LayoutParams(-2, -2);
        lpProfile.setMargins(dp(6), 0, 0, 0);
        topBar.addView(profileBtn, lpProfile);

        TextView settingsBtn = new TextView(this);
        settingsBtn.setText(" ⚙️ ");
        settingsBtn.setTextSize(18);
        settingsBtn.setTextColor(Color.WHITE);
        settingsBtn.setPadding(dp(6), 0, 0, 0);
        settingsBtn.setOnClickListener(v -> settingsScreen());
        topBar.addView(settingsBtn);

        mainLayout.addView(topBar);

        boolean multiPane = ResponsiveLayoutHelper.isMultiPane(getResources().getConfiguration());
        if (multiPane) {
            LinearLayout splitBody = new LinearLayout(this);
            splitBody.setOrientation(LinearLayout.HORIZONTAL);
            mainLayout.addView(splitBody, new LinearLayout.LayoutParams(-1, 0, 1));

            // Left persistent navigation & business module rail (Landscape / Tablet)
            LinearLayout leftRail = new LinearLayout(this);
            leftRail.setOrientation(LinearLayout.VERTICAL);
            leftRail.setBackgroundColor(SURFACE_WHITE);
            leftRail.setPadding(dp(8), dp(12), dp(8), dp(12));
            splitBody.addView(leftRail, new LinearLayout.LayoutParams(dp(190), -1));

            renderRailTab(leftRail, "🏠 Home", "home".equals(activeTab), this::home);
            renderRailTab(leftRail, "🛒 Counter Sale", "sale".equals(activeTab), this::sale);
            renderRailTab(leftRail, "📦 Inventory", "stock".equals(activeTab), this::stock);
            renderRailTab(leftRail, "⚙️ Business & Setup", "settings".equals(activeTab), this::settingsScreen);

            View vDiv = new View(this);
            vDiv.setBackgroundColor(BORDER_COLOR);
            splitBody.addView(vDiv, new LinearLayout.LayoutParams(dp(1), -1));

            ScrollView scroll = new ScrollView(this);
            splitBody.addView(scroll, new LinearLayout.LayoutParams(0, -1, 1));

            page = new LinearLayout(this);
            page.setOrientation(LinearLayout.VERTICAL);
            page.setPadding(dp(16), dp(14), dp(16), dp(14));
            scroll.addView(page);
        } else {
            // Portrait Phone Layout with bottom navigation bar
            ScrollView scroll = new ScrollView(this);
            mainLayout.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));

            page = new LinearLayout(this);
            page.setOrientation(LinearLayout.VERTICAL);
            page.setPadding(p12, p12, p12, p12);
            scroll.addView(page);

            LinearLayout bottomNav = new LinearLayout(this);
            bottomNav.setOrientation(LinearLayout.HORIZONTAL);
            bottomNav.setBackgroundColor(SURFACE_WHITE);
            bottomNav.setPadding(0, dp(6), 0, dp(6));

            View divider = new View(this);
            divider.setBackgroundColor(BORDER_COLOR);
            mainLayout.addView(divider, new LinearLayout.LayoutParams(-1, dp(1)));
            mainLayout.addView(bottomNav);

            renderBottomTab(bottomNav, "Home", "🏠", "home".equals(activeTab), this::home);
            renderBottomTab(bottomNav, "Sale", "🛒", "sale".equals(activeTab), this::sale);
            renderBottomTab(bottomNav, "Stock", "📦", "stock".equals(activeTab), this::stock);
            renderBottomTab(bottomNav, "Settings", "⚙️", "settings".equals(activeTab), this::settingsScreen);
        }

        // Left Sliding Navigation Drawer Overlay
        setupDrawerOverlay();
    }

    private void renderRailTab(LinearLayout container, String label, boolean active, Runnable onClick) {
        TextView btn = new TextView(this);
        btn.setText(label);
        btn.setTextSize(14);
        btn.setTypeface(null, active ? Typeface.BOLD : Typeface.NORMAL);
        btn.setTextColor(active ? Color.WHITE : TEXT_PRIMARY);
        btn.setPadding(dp(12), dp(10), dp(12), dp(10));
        if (active) btn.setBackground(drawable(DEEP_BLUE, dp(8)));
        btn.setOnClickListener(v -> onClick.run());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.setMargins(0, 0, 0, dp(6));
        container.addView(btn, lp);
    }

    private void renderBottomTab(LinearLayout container, String label, String icon, boolean active, Runnable onClick) {
        LinearLayout tab = new LinearLayout(this);
        tab.setOrientation(LinearLayout.VERTICAL);
        tab.setGravity(Gravity.CENTER);
        tab.setPadding(0, dp(4), 0, dp(4));
        tab.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));
        tab.setOnClickListener(v -> onClick.run());

        TextView iconTv = new TextView(this);
        iconTv.setText(icon);
        iconTv.setTextSize(16);
        iconTv.setGravity(Gravity.CENTER);
        iconTv.setTextColor(active ? DEEP_BLUE : TEXT_MUTED);
        tab.addView(iconTv);

        TextView labelTv = new TextView(this);
        labelTv.setText(label);
        labelTv.setTextSize(11);
        labelTv.setGravity(Gravity.CENTER);
        labelTv.setTypeface(null, active ? Typeface.BOLD : Typeface.NORMAL);
        labelTv.setTextColor(active ? DEEP_BLUE : TEXT_MUTED);
        tab.addView(labelTv);

        container.addView(tab);
    }

    private void setupDrawerOverlay() {
        drawerOverlay = new FrameLayout(this);
        drawerOverlay.setVisibility(View.GONE);
        rootFrame.addView(drawerOverlay, new FrameLayout.LayoutParams(-1, -1));

        View backdrop = new View(this);
        backdrop.setBackgroundColor(0x80000000);
        backdrop.setOnClickListener(v -> closeDrawer());
        drawerOverlay.addView(backdrop, new FrameLayout.LayoutParams(-1, -1));

        int drawerWidth = (int) (getResources().getDisplayMetrics().widthPixels * 0.82);
        drawerContent = new LinearLayout(this);
        drawerContent.setOrientation(LinearLayout.VERTICAL);
        drawerContent.setBackgroundColor(SURFACE_WHITE);
        drawerContent.setClickable(true);
        FrameLayout.LayoutParams drawerParams = new FrameLayout.LayoutParams(drawerWidth, -1);
        drawerParams.gravity = Gravity.START | Gravity.LEFT;
        drawerOverlay.addView(drawerContent, drawerParams);
    }

    private void toggleDrawer() {
        if (drawerOverlay == null) return;
        if (drawerOverlay.getVisibility() == View.VISIBLE) {
            drawerOverlay.setVisibility(View.GONE);
        } else {
            drawerOverlay.setVisibility(View.VISIBLE);
            renderDrawerContent();
        }
    }

    private void closeDrawer() {
        if (drawerOverlay != null && drawerOverlay.getVisibility() == View.VISIBLE) {
            drawerOverlay.setVisibility(View.GONE);
        }
    }

    private void renderDrawerContent() {
        if (drawerContent == null) return;
        drawerContent.removeAllViews();

        // Drawer Header (Navy Blue)
        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setBackgroundColor(NAVY);
        int p16 = dp(16);
        header.setPadding(p16, dp(24), p16, p16);

        java.io.File logoFile = new java.io.File(getFilesDir(), "shop_logo.png");
        if (logoFile.exists()) {
            ImageView logoIv = new ImageView(this);
            logoIv.setImageURI(android.net.Uri.fromFile(logoFile));
            LinearLayout.LayoutParams lpImg = new LinearLayout.LayoutParams(dp(44), dp(44));
            lpImg.setMargins(0, 0, dp(12), 0);
            logoIv.setLayoutParams(lpImg);
            header.addView(logoIv);
        }

        LinearLayout textCol = new LinearLayout(this);
        textCol.setOrientation(LinearLayout.VERTICAL);
        textCol.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));

        TextView shopTv = new TextView(this);
        shopTv.setText(shop);
        shopTv.setTextSize(18);
        shopTv.setTypeface(Typeface.DEFAULT_BOLD);
        shopTv.setTextColor(Color.WHITE);
        textCol.addView(shopTv);

        TextView roleTv = new TextView(this);
        roleTv.setText("Branch: " + store.getSetting("branch_name", "Main Branch") + "  •  Role: " + (isOwner ? "Owner" : "Cashier"));
        roleTv.setTextSize(12);
        roleTv.setTextColor(0xff94a3b8);
        roleTv.setPadding(0, dp(2), 0, 0);
        textCol.addView(roleTv);

        header.addView(textCol);
        drawerContent.addView(header);

        // Search Edit Text inside Drawer
        EditText searchEdit = new EditText(this);
        searchEdit.setHint("Search menu items...");
        searchEdit.setSingleLine();
        searchEdit.setPadding(p16, dp(10), p16, dp(10));
        searchEdit.setBackground(drawable(0xfff1f5f9, dp(6)));
        LinearLayout.LayoutParams lpSearch = new LinearLayout.LayoutParams(-1, -2);
        lpSearch.setMargins(p16, p16, p16, dp(8));
        drawerContent.addView(searchEdit, lpSearch);

        // Grouped Scrollable Menu
        ScrollView scroll = new ScrollView(this);
        drawerContent.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));

        LinearLayout menuContainer = new LinearLayout(this);
        menuContainer.setOrientation(LinearLayout.VERTICAL);
        menuContainer.setPadding(p16, dp(8), p16, p16);
        scroll.addView(menuContainer);

        // Define Menu Groups
        List<MenuGroup> groups = new ArrayList<>();

        MenuGroup salesGroup = new MenuGroup("SALES & REGISTERS");
        salesGroup.add("New Sale", "🛒", this::sale);
        salesGroup.add("Held Carts & Drafts", "📋", this::showHeldDraftsDialog);
        salesGroup.add("Receipts & Sales History", "🧾", this::receipts);
        salesGroup.add("Shift Open / Close", "🕒", this::showShiftDialog);
        groups.add(salesGroup);

        MenuGroup stockGroup = new MenuGroup("INVENTORY & OPERATIONS");
        if (isOwner) {
            stockGroup.add("Stock & Catalog", "📦", this::stock);
            stockGroup.add("Suppliers & Purchases", "🚚", this::showSuppliersDialog);
            stockGroup.add("Inter-Branch Transfers", "🔄", this::showTransfersDialog);
            stockGroup.add("Blind Counts & Wastage", "📊", this::showWastageDialog);
        } else {
            stockGroup.add("View Stock", "📦", this::stock);
        }
        groups.add(stockGroup);

        MenuGroup financeGroup = new MenuGroup("FINANCE & HISAAB");
        financeGroup.add("Customer Udhaar & Collections", "👥", this::showUdhaarDialog);
        if (isOwner) {
            financeGroup.add("Hisaab & Profit Reports", "📈", this::accounts);
            financeGroup.add("Add Expense", "💸", this::showAddExpenseDialog);
            financeGroup.add("Add Service Income", "💰", this::showAddIncomeDialog);
        }
        groups.add(financeGroup);

        MenuGroup modulesGroup = new MenuGroup("BUSINESS MODULES");
        String activeMode = store.getSetting("business_mode", "TECH").toUpperCase();
        if (activeMode.contains("MEDICAL") || activeMode.contains("PHARMACY")) {
            modulesGroup.add("Pharmacy Batches & Expiry", "💊", () -> toast("Pharmacy Batches & Expiry Active"));
        } else if (activeMode.contains("BAKERY")) {
            modulesGroup.add("Bakery Recipes & Yield", "🧁", () -> toast("Bakery Recipes & Yield Active"));
        } else if (activeMode.contains("RESTAURANT") || activeMode.contains("CAFE")) {
            modulesGroup.add("Restaurant KOTs & Tables", "🍽️", () -> toast("Restaurant KOTs & Tables Active"));
        } else if (activeMode.contains("GARMENT") || activeMode.contains("FASHION")) {
            modulesGroup.add("Garments Size & Color Matrix", "👕", () -> toast("Garments Size & Color Matrix Active"));
        } else if (activeMode.contains("TECH") || activeMode.contains("MOBILE")) {
            modulesGroup.add("Tech IMEI & Warranty Tracker", "📱", () -> toast("Tech IMEI & Warranty Tracker Active"));
        } else {
            modulesGroup.add("General Store Weighed Stock", "⚖️", () -> toast("General Store Weighed Stock Active"));
        }
        groups.add(modulesGroup);

        MenuGroup systemGroup = new MenuGroup("SYSTEM & SETTINGS");
        systemGroup.add("Sync Center & Status", "☁️", this::showSyncDialog);
        systemGroup.add("Printer Settings", "🖨️", this::printerSettings);
        systemGroup.add("Shop Name", "🏷️", this::shopName);
        systemGroup.add(isOwner ? "Logout Owner" : "Login Owner PIN", "🔑", this::toggleRole);
        groups.add(systemGroup);

        Runnable renderList = () -> {
            menuContainer.removeAllViews();
            String query = searchEdit.getText().toString().trim().toLowerCase();

            for (MenuGroup group : groups) {
                LinearLayout groupLayout = new LinearLayout(this);
                groupLayout.setOrientation(LinearLayout.VERTICAL);

                boolean hasMatches = false;
                for (MenuItem item : group.items) {
                    if (query.isEmpty() || item.label.toLowerCase().contains(query)) {
                        hasMatches = true;

                        LinearLayout row = new LinearLayout(this);
                        row.setOrientation(LinearLayout.HORIZONTAL);
                        row.setGravity(Gravity.CENTER_VERTICAL);
                        row.setPadding(dp(8), dp(10), dp(8), dp(10));
                        row.setBackground(drawable(0x00000000, dp(6)));
                        row.setOnClickListener(v -> {
                            closeDrawer();
                            item.action.run();
                        });

                        TextView iconTv = new TextView(this);
                        iconTv.setText(item.icon + "  ");
                        iconTv.setTextSize(16);
                        row.addView(iconTv);

                        TextView labelTv = new TextView(this);
                        labelTv.setText(item.label);
                        labelTv.setTextSize(14);
                        labelTv.setTextColor(TEXT_PRIMARY);
                        row.addView(labelTv);

                        groupLayout.addView(row);
                    }
                }

                if (hasMatches) {
                    TextView headerTv = new TextView(this);
                    headerTv.setText(group.title);
                    headerTv.setTextSize(11);
                    headerTv.setTypeface(Typeface.DEFAULT_BOLD);
                    headerTv.setTextColor(TEXT_MUTED);
                    headerTv.setPadding(dp(8), dp(12), dp(8), dp(4));
                    menuContainer.addView(headerTv);
                    menuContainer.addView(groupLayout);
                }
            }
        };

        searchEdit.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) { renderList.run(); }
            @Override public void afterTextChanged(Editable s) {}
        });

        renderList.run();
    }

    // --- Styling Primitives ---

    private int dp(int value) {
        return (int) (value * getResources().getDisplayMetrics().density);
    }

    private GradientDrawable drawable(int color, int radius) {
        GradientDrawable gd = new GradientDrawable();
        gd.setColor(color);
        gd.setCornerRadius(radius);
        return gd;
    }

    private GradientDrawable cardDrawable() {
        GradientDrawable gd = new GradientDrawable();
        gd.setColor(SURFACE_WHITE);
        gd.setCornerRadius(dp(10));
        gd.setStroke(dp(1), BORDER_COLOR);
        return gd;
    }

    private LinearLayout card() {
        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setBackground(cardDrawable());
        int pad = dp(14);
        container.setPadding(pad, pad, pad, pad);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.setMargins(0, 0, 0, dp(12));
        container.setLayoutParams(lp);
        page.addView(container);
        return container;
    }

    private Button primaryButton(LinearLayout target, String text, Runnable onClick) {
        Button btn = new Button(this);
        btn.setAllCaps(false);
        btn.setText(text);
        btn.setTextSize(15);
        btn.setTypeface(Typeface.DEFAULT_BOLD);
        btn.setTextColor(Color.WHITE);
        btn.setBackground(drawable(DEEP_BLUE, dp(8)));
        btn.setOnClickListener(v -> onClick.run());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, dp(48));
        lp.setMargins(0, dp(4), 0, dp(4));
        btn.setLayoutParams(lp);
        target.addView(btn);
        return btn;
    }

    private Button secondaryButton(LinearLayout target, String text, Runnable onClick) {
        Button btn = new Button(this);
        btn.setAllCaps(false);
        btn.setText(text);
        btn.setTextSize(14);
        btn.setTextColor(TEXT_PRIMARY);
        btn.setBackground(drawable(0xfff1f5f9, dp(8)));
        btn.setOnClickListener(v -> onClick.run());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, dp(44));
        lp.setMargins(0, dp(4), 0, dp(4));
        btn.setLayoutParams(lp);
        target.addView(btn);
        return btn;
    }

    private EditText field(LinearLayout parent, String hint, int inputType) {
        EditText edit = new EditText(this);
        edit.setHint(hint);
        edit.setInputType(inputType);
        edit.setSingleLine();
        edit.setPadding(dp(12), dp(12), dp(12), dp(12));
        edit.setBackground(drawable(SURFACE_WHITE, dp(6)));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.setMargins(0, dp(4), 0, dp(8));
        edit.setLayoutParams(lp);
        parent.addView(edit);
        return edit;
    }

    private void label(String text, int size) {
        TextView tv = new TextView(this);
        tv.setText(text);
        tv.setTextSize(size);
        tv.setTypeface(Typeface.DEFAULT_BOLD);
        tv.setTextColor(TEXT_PRIMARY);
        tv.setPadding(0, dp(4), 0, dp(8));
        page.addView(tv);
    }

    // --- Screen Views ---

    private void home() {
        screen(shop, "home");

        // Shop Header Card
        LinearLayout shopCard = card();
        LinearLayout headerRow = new LinearLayout(this);
        headerRow.setOrientation(LinearLayout.HORIZONTAL);
        headerRow.setGravity(Gravity.CENTER_VERTICAL);

        java.io.File logoFile = new java.io.File(getFilesDir(), "shop_logo.png");
        if (logoFile.exists()) {
            ImageView logoIv = new ImageView(this);
            logoIv.setImageURI(android.net.Uri.fromFile(logoFile));
            LinearLayout.LayoutParams lpImg = new LinearLayout.LayoutParams(dp(48), dp(48));
            lpImg.setMargins(0, 0, dp(12), 0);
            logoIv.setLayoutParams(lpImg);
            headerRow.addView(logoIv);
        }

        LinearLayout textCol = new LinearLayout(this);
        textCol.setOrientation(LinearLayout.VERTICAL);
        textCol.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));

        TextView titleTv = new TextView(this);
        titleTv.setText(shop);
        titleTv.setTextSize(20);
        titleTv.setTypeface(Typeface.DEFAULT_BOLD);
        titleTv.setTextColor(NAVY);
        textCol.addView(titleTv);

        TextView subTv = new TextView(this);
        subTv.setText(store.getSetting("branch_name", "Main Branch") + "  •  Offline POS Engine");
        subTv.setTextSize(13);
        subTv.setTextColor(TEXT_MUTED);
        subTv.setPadding(0, dp(2), 0, dp(4));
        textCol.addView(subTv);

        headerRow.addView(textCol);
        shopCard.addView(headerRow);

        // Status badges row
        LinearLayout badgesRow = new LinearLayout(this);
        badgesRow.setOrientation(LinearLayout.HORIZONTAL);

        TextView shiftBadge = new TextView(this);
        shiftBadge.setText("🟢 Shift Open");
        shiftBadge.setTextSize(11);
        shiftBadge.setTextColor(Color.WHITE);
        shiftBadge.setPadding(dp(8), dp(4), dp(8), dp(4));
        shiftBadge.setBackground(drawable(SUCCESS_GREEN, dp(12)));
        badgesRow.addView(shiftBadge);

        int pending = getPendingSyncCount();
        TextView syncBadge = new TextView(this);
        syncBadge.setText(pending > 0 ? "  🟣 Offline (" + pending + " Pending)  " : "  🟢 Cloud Synced  ");
        syncBadge.setTextSize(11);
        syncBadge.setTextColor(Color.WHITE);
        syncBadge.setPadding(dp(8), dp(4), dp(8), dp(4));
        syncBadge.setBackground(drawable(pending > 0 ? INFO_PURPLE : SUCCESS_GREEN, dp(12)));
        LinearLayout.LayoutParams lpSync = new LinearLayout.LayoutParams(-2, -2);
        lpSync.setMargins(dp(8), 0, 0, 0);
        badgesRow.addView(syncBadge, lpSync);

        shopCard.addView(badgesRow);

        // Quick Action Buttons Row
        LinearLayout actionRow = new LinearLayout(this);
        actionRow.setOrientation(LinearLayout.HORIZONTAL);
        actionRow.setLayoutParams(new LinearLayout.LayoutParams(-1, -2));

        Button saleBtn = new Button(this);
        saleBtn.setText("⚡ New Sale");
        saleBtn.setTextSize(15);
        saleBtn.setTypeface(Typeface.DEFAULT_BOLD);
        saleBtn.setTextColor(Color.WHITE);
        saleBtn.setBackground(drawable(DEEP_BLUE, dp(8)));
        saleBtn.setOnClickListener(v -> sale());
        LinearLayout.LayoutParams lpSale = new LinearLayout.LayoutParams(0, dp(52), 1);
        lpSale.setMargins(0, 0, dp(6), 0);
        actionRow.addView(saleBtn, lpSale);

        Button prodBtn = new Button(this);
        prodBtn.setText("📦 Add Product");
        prodBtn.setTextSize(15);
        prodBtn.setTypeface(Typeface.DEFAULT_BOLD);
        prodBtn.setTextColor(Color.WHITE);
        prodBtn.setBackground(drawable(NAVY, dp(8)));
        prodBtn.setOnClickListener(v -> productDialog(null));
        LinearLayout.LayoutParams lpProd = new LinearLayout.LayoutParams(0, dp(52), 1);
        lpProd.setMargins(dp(6), 0, 0, 0);
        actionRow.addView(prodBtn, lpProd);

        page.addView(actionRow);

        // Daily Business KPI Summary Cards
        LinearLayout kpiCard = card();
        TextView kpiTitle = new TextView(this);
        kpiTitle.setText("Today's Hisaab Summary");
        kpiTitle.setTextSize(14);
        kpiTitle.setTypeface(Typeface.DEFAULT_BOLD);
        kpiTitle.setTextColor(TEXT_PRIMARY);
        kpiCard.addView(kpiTitle);

        HisaabReport r = new HisaabReport();
        r.calculate(store);

        LinearLayout kpiRow = new LinearLayout(this);
        kpiRow.setOrientation(LinearLayout.HORIZONTAL);
        kpiRow.setPadding(0, dp(8), 0, 0);

        addKpiBox(kpiRow, "Gross Sales", Amounts.display(r.sales), DEEP_BLUE);
        if (isOwner) {
            addKpiBox(kpiRow, "Net Profit", Amounts.display(r.getNetProfit()), SUCCESS_GREEN);
        } else {
            addKpiBox(kpiRow, "Udhaar Due", Amounts.display(r.outstandingUdhaar), WARNING_AMBER);
        }

        kpiCard.addView(kpiRow);

        // Check if store catalog is empty
        int productCount = 0;
        try (Cursor c = store.searchProducts("", null, false)) {
            productCount = c.getCount();
        }

        if (productCount == 0) {
            LinearLayout emptyCard = card();
            emptyCard.setBackground(drawable(0xfffffbe2, dp(10)));

            TextView emptyTitle = new TextView(this);
            emptyTitle.setText("⚠️ Your shop catalog is empty!");
            emptyTitle.setTextSize(15);
            emptyTitle.setTypeface(Typeface.DEFAULT_BOLD);
            emptyTitle.setTextColor(0xffb45309);
            emptyCard.addView(emptyTitle);

            TextView emptyDesc = new TextView(this);
            emptyDesc.setText("Add your first product to start making sales and tracking inventory.");
            emptyDesc.setTextSize(13);
            emptyDesc.setTextColor(0xff92400e);
            emptyDesc.setPadding(0, dp(4), 0, dp(10));
            emptyCard.addView(emptyDesc);

            primaryButton(emptyCard, "+ Add First Product", () -> productDialog(null));
        }

        // Recent Receipts
        LinearLayout recCard = card();
        TextView recTitle = new TextView(this);
        recTitle.setText("Recent Sales History");
        recTitle.setTextSize(14);
        recTitle.setTypeface(Typeface.DEFAULT_BOLD);
        recTitle.setTextColor(TEXT_PRIMARY);
        recCard.addView(recTitle);

        try (Cursor row = getSalesCursor()) {
            int count = 0;
            while (row.moveToNext() && count < 4) {
                count++;
                long id = row.getLong(0);
                long total = row.getLong(1);
                long created = row.getLong(2);

                LinearLayout itemRow = new LinearLayout(this);
                itemRow.setOrientation(LinearLayout.HORIZONTAL);
                itemRow.setPadding(0, dp(8), 0, dp(8));

                TextView leftTv = new TextView(this);
                leftTv.setText("Sale #" + id + " • " + new Date(created).toString().substring(11, 16));
                leftTv.setTextSize(13);
                leftTv.setTextColor(TEXT_PRIMARY);
                leftTv.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));
                itemRow.addView(leftTv);

                TextView rightTv = new TextView(this);
                rightTv.setText(Amounts.display(total));
                rightTv.setTextSize(13);
                rightTv.setTypeface(Typeface.DEFAULT_BOLD);
                rightTv.setTextColor(DEEP_BLUE);
                itemRow.addView(rightTv);

                recCard.addView(itemRow);
            }
            if (count == 0) {
                TextView noSales = new TextView(this);
                noSales.setText("No sales recorded today yet.");
                noSales.setTextSize(13);
                noSales.setTextColor(TEXT_MUTED);
                noSales.setPadding(0, dp(8), 0, dp(8));
                recCard.addView(noSales);
            }
        }

        secondaryButton(recCard, "View All Receipts", this::receipts);
    }

    private void settingsScreen() {
        screen("Settings & Profile", "settings");

        // Profile & Role Card
        LinearLayout profileCard = card();
        TextView pTitle = new TextView(this);
        pTitle.setText("👤 User Profile & Active Role");
        pTitle.setTextSize(16);
        pTitle.setTypeface(Typeface.DEFAULT_BOLD);
        pTitle.setTextColor(NAVY);
        profileCard.addView(pTitle);

        TextView pSub = new TextView(this);
        pSub.setText("Currently signed in as: " + (isOwner ? "Owner (Full Manager Rights)" : "Cashier (Restricted Billing Rights)"));
        pSub.setTextSize(13);
        pSub.setTextColor(TEXT_MUTED);
        pSub.setPadding(0, dp(4), 0, dp(8));
        profileCard.addView(pSub);

        primaryButton(profileCard, isOwner ? "Logout Owner Mode" : "Login Owner PIN", this::toggleRole);

        // Shop Profile & Branding Card
        LinearLayout shopCard = card();
        TextView sTitle = new TextView(this);
        sTitle.setText("🏪 Shop Profile & Branding");
        sTitle.setTextSize(16);
        sTitle.setTypeface(Typeface.DEFAULT_BOLD);
        sTitle.setTextColor(NAVY);
        shopCard.addView(sTitle);

        String curAddress = store.getSetting("shop_address", "No address configured");
        TextView sSub = new TextView(this);
        sSub.setText("Shop Name: " + shop + "\nBranch: " + store.getSetting("branch_name", "Main Branch") + "\nAddress: " + curAddress);
        sSub.setTextSize(13);
        sSub.setTextColor(TEXT_PRIMARY);
        sSub.setPadding(0, dp(4), 0, dp(8));
        shopCard.addView(sSub);

        secondaryButton(shopCard, "Manage Shop Profile", this::showShopProfileDialog);

        // Receipt Setup Card
        LinearLayout receiptCard = card();
        TextView rTitle = new TextView(this);
        rTitle.setText("🧾 Receipt Setup & Layout Preview");
        rTitle.setTextSize(16);
        rTitle.setTypeface(Typeface.DEFAULT_BOLD);
        rTitle.setTextColor(NAVY);
        receiptCard.addView(rTitle);

        TextView rSub = new TextView(this);
        rSub.setText("Configure paper width, live receipt preview, header/footer toggles, and return terms.");
        rSub.setTextSize(13);
        rSub.setTextColor(TEXT_MUTED);
        rSub.setPadding(0, dp(4), 0, dp(8));
        receiptCard.addView(rSub);

        secondaryButton(receiptCard, "Receipt Setup & Preview", this::showReceiptSetupDialog);

        // Thermal Printer Card
        LinearLayout printerCard = card();
        TextView prTitle = new TextView(this);
        prTitle.setText("🖨️ Thermal Printer Configuration");
        prTitle.setTextSize(16);
        prTitle.setTypeface(Typeface.DEFAULT_BOLD);
        prTitle.setTextColor(NAVY);
        printerCard.addView(prTitle);

        String activeProfile = getPreferences(MODE_PRIVATE).getString("printer_profile", "58mm");
        TextView prSub = new TextView(this);
        prSub.setText("Active Paper Profile: " + activeProfile + " (" + ("80mm".equalsIgnoreCase(activeProfile) ? "48 Columns" : "32 Columns") + ")");
        prSub.setTextSize(13);
        prSub.setTextColor(TEXT_PRIMARY);
        prSub.setPadding(0, dp(4), 0, dp(8));
        printerCard.addView(prSub);

        secondaryButton(printerCard, "Bluetooth Printer Setup", this::printerSettings);

        // Branch Setup Card
        LinearLayout branchCard = card();
        TextView bTitle = new TextView(this);
        bTitle.setText("🏢 Branch Configuration");
        bTitle.setTextSize(16);
        bTitle.setTypeface(Typeface.DEFAULT_BOLD);
        bTitle.setTextColor(NAVY);
        branchCard.addView(bTitle);

        TextView bSub = new TextView(this);
        bSub.setText("Active Branch: " + store.getSetting("branch_name", "Main Branch"));
        bSub.setTextSize(13);
        bSub.setTextColor(TEXT_PRIMARY);
        bSub.setPadding(0, dp(4), 0, dp(8));
        branchCard.addView(bSub);

        secondaryButton(branchCard, "Manage Branch & Overrides", this::showBranchSetupDialog);

        // Cloud & Sync Card
        LinearLayout syncCard = card();
        TextView syTitle = new TextView(this);
        syTitle.setText("☁️ Cloud Sync & Maintenance");
        syTitle.setTextSize(16);
        syTitle.setTypeface(Typeface.DEFAULT_BOLD);
        syTitle.setTextColor(NAVY);
        syncCard.addView(syTitle);

        int pending = getPendingSyncCount();
        TextView sySub = new TextView(this);
        sySub.setText("Pending Outbox Sync Events: " + pending);
        sySub.setTextSize(13);
        sySub.setTextColor(pending > 0 ? WARNING_AMBER : SUCCESS_GREEN);
        sySub.setPadding(0, dp(4), 0, dp(8));
        syncCard.addView(sySub);

        secondaryButton(syncCard, "Sync Center & Backup", this::showBackupRestoreDialog);

        // Business Mode Setup Card
        LinearLayout modeCard = card();
        TextView mTitle = new TextView(this);
        mTitle.setText("💼 Business Mode & Workflows");
        mTitle.setTextSize(16);
        mTitle.setTypeface(Typeface.DEFAULT_BOLD);
        mTitle.setTextColor(NAVY);
        modeCard.addView(mTitle);

        String activeMode = store.getSetting("business_mode", "TECH");
        String activeTypeName = store.getSetting("business_type_name", activeMode + " Store");
        String activeMods = store.getSetting("enabled_modules", activeMode);
        TextView mSub = new TextView(this);
        mSub.setText("Active Type: " + activeTypeName + "\nEnabled Modules: " + activeMods);
        mSub.setTextSize(13);
        mSub.setTextColor(TEXT_PRIMARY);
        mSub.setPadding(0, dp(4), 0, dp(8));
        modeCard.addView(mSub);

        primaryButton(modeCard, "Universal Business Setup (25 Categories × 175 Types)",
                () -> UniversalOnboardingDialogHelper.show(this, store, () -> {
                    toast("Business type & modules updated (all products preserved).");
                    settingsScreen();
                }));
        secondaryButton(modeCard, "Legacy Quick Mode Toggle", this::showBusinessModeSetupDialog);

        // WhatsApp Automation Card
        LinearLayout waCard = card();
        TextView waTitle = new TextView(this);
        waTitle.setText("💬 WhatsApp Automation & Reminders");
        waTitle.setTextSize(16);
        waTitle.setTypeface(Typeface.DEFAULT_BOLD);
        waTitle.setTextColor(NAVY);
        waCard.addView(waTitle);

        TextView waSub = new TextView(this);
        waSub.setText("SaaS Renewal Reminders • Customer Udhaar Reminders • Assisted Sales Inbox");
        waSub.setTextSize(13);
        waSub.setTextColor(TEXT_MUTED);
        waSub.setPadding(0, dp(4), 0, dp(8));
        waCard.addView(waSub);

        secondaryButton(waCard, "WhatsApp Settings & Sales Agent", this::showWhatsAppAutomationDialog);

        // Account Sign-Out Card
        LinearLayout accountCard = card();
        TextView accTitle = new TextView(this);
        accTitle.setText("👤 User Account & Workspace");
        accTitle.setTextSize(16);
        accTitle.setTypeface(Typeface.DEFAULT_BOLD);
        accTitle.setTextColor(NAVY);
        accountCard.addView(accTitle);

        TextView accSub = new TextView(this);
        accSub.setText("Signed in as: " + store.getSetting("user_email", "owner@dukaanzaar.pk"));
        accSub.setTextSize(13);
        accSub.setTextColor(TEXT_PRIMARY);
        accSub.setPadding(0, dp(4), 0, dp(8));
        accountCard.addView(accSub);

        secondaryButton(accountCard, "Sign Out Account", this::signOut);

        // About & Version Card
        LinearLayout aboutCard = card();
        TextView abTitle = new TextView(this);
        abTitle.setText("ℹ️ About DukaanZaar POS");
        abTitle.setTextSize(16);
        abTitle.setTypeface(Typeface.DEFAULT_BOLD);
        abTitle.setTextColor(NAVY);
        aboutCard.addView(abTitle);

        TextView abSub = new TextView(this);
        abSub.setText("App Version: v3.0.0-UI (Build 4)\nCommit ID: fd4891c\nBrand: Lodhi Developer (Umar Hayat)\nStatus: Verified Production Build");
        abSub.setTextSize(13);
        abSub.setTextColor(TEXT_PRIMARY);
        abSub.setPadding(0, dp(4), 0, dp(8));
        aboutCard.addView(abSub);

        secondaryButton(aboutCard, "View Version & Release Notes", this::showAboutDialog);
    }

    private void showAboutDialog() {
        new AlertDialog.Builder(this)
                .setTitle("DukaanZaar POS v3.0.0-UI")
                .setMessage("DukaanZaar Android POS\nBuild Version: 3.0.0-UI (Code 4)\nCommit: fd4891c\n\nDeveloped & Engineered by:\nLodhi Developer (Umar Hayat)\n\nSupported Business Modes:\n• Mobile Accessories & Electronics\n• General Store & Grocery\n• Pharmacy & Medical Store\n• Bakery & Mithai\n• Restaurant & Cafe\n• Garments & Apparel")
                .setPositiveButton("OK", null)
                .show();
    }

    private void signOut() {
        int pending = getPendingSyncCount();
        if (pending > 0) {
            new AlertDialog.Builder(this)
                    .setTitle("Sign Out Blocked — Unsynced Data")
                    .setMessage("You have " + pending + " unsynchronized transaction(s) waiting in the offline outbox.\n\nPlease connect to the internet and sync all transactions before signing out so no sales or stock updates are lost.")
                    .setPositiveButton("Sync Now", (d, w) -> {
                        triggerImmediateSync();
                        toast("Sync started. Try signing out after sync completes.");
                    })
                    .setNegativeButton("Close", null)
                    .show();
            return;
        }

        new AlertDialog.Builder(this)
                .setTitle("Confirm Sign Out")
                .setMessage("All local transactions are synchronized. Are you sure you want to sign out?")
                .setPositiveButton("Sign Out", (d, w) -> {
                    store.setSetting("user_logged_in", "false");
                    store.setSetting("auth_token", "");
                    store.setSetting("tenant_id", "");
                    clearActiveCartState();
                    toast("Signed out successfully.");
                    showLoginDialog();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void showLoginDialog() {
        screen("Dukaanzaar POS — Sign In", "login");

        LinearLayout cardLayout = card();
        TextView titleTv = new TextView(this);
        titleTv.setText("🔐 DukaanZaar Shop Sign In");
        titleTv.setTextSize(18);
        titleTv.setTypeface(Typeface.DEFAULT_BOLD);
        titleTv.setTextColor(NAVY);
        cardLayout.addView(titleTv);

        TextView subTv = new TextView(this);
        subTv.setText("Only Gmail accounts provisioned by DukaanZaar Super Admin in the SaaS Panel can sign in.");
        subTv.setTextSize(13);
        subTv.setTextColor(TEXT_MUTED);
        subTv.setPadding(0, dp(4), 0, dp(12));
        cardLayout.addView(subTv);

        EditText emailIn = field(cardLayout, "Provisioned Gmail / Email", 32);
        String savedEmail = store.getSetting("user_email", "");
        if (!savedEmail.isEmpty()) emailIn.setText(savedEmail);

        EditText passIn = field(cardLayout, "Password", 129);

        TextView statusTv = new TextView(this);
        statusTv.setTextSize(12);
        statusTv.setTextColor(ERROR_RED);
        statusTv.setPadding(0, dp(4), 0, dp(8));
        cardLayout.addView(statusTv);

        primaryButton(cardLayout, "Sign In to Provisioned Shop", () -> {
            String email = emailIn.getText().toString().trim().toLowerCase(Locale.ROOT);
            String pass = passIn.getText().toString();
            if (email.isEmpty() || pass.isEmpty()) {
                statusTv.setText("Email and password are required.");
                return;
            }
            statusTv.setTextColor(TEXT_MUTED);
            statusTv.setText("Verifying with DukaanZaar server...");
            authenticateProvisionedShop(email, pass, statusTv);
        });
    }

    private void authenticateProvisionedShop(String email, String password, TextView statusTv) {
        new Thread(() -> {
            try {
                // 1. Authenticate credentials with Firebase Identity Toolkit
                String fbKey = "AIzaSyCMK1wyrwUmxj8NWseplfYqsGHUXruO2-g";
                URL fbUrl = new URL("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + fbKey);
                HttpURLConnection fbConn = (HttpURLConnection) fbUrl.openConnection();
                fbConn.setRequestMethod("POST");
                fbConn.setRequestProperty("Content-Type", "application/json");
                fbConn.setConnectTimeout(15000);
                fbConn.setReadTimeout(15000);
                fbConn.setDoOutput(true);
                JSONObject fbPayload = new JSONObject();
                fbPayload.put("email", email);
                fbPayload.put("password", password);
                fbPayload.put("returnSecureToken", true);
                try (OutputStream os = fbConn.getOutputStream()) {
                    os.write(fbPayload.toString().getBytes(StandardCharsets.UTF_8));
                }
                int fbCode = fbConn.getResponseCode();
                String fbBody = readHttpBody(fbCode >= 400 ? fbConn.getErrorStream() : fbConn.getInputStream());
                if (fbCode != 200) {
                    runOnUiThread(() -> {
                        statusTv.setTextColor(ERROR_RED);
                        statusTv.setText("Invalid email or password.");
                    });
                    return;
                }
                JSONObject fbJson = new JSONObject(fbBody);
                String idToken = fbJson.optString("idToken", "");

                // 2. Verify this Gmail is provisioned by Super Admin in SaaS Panel
                URL verifyUrl = new URL("https://dukaanzaarr.vercel.app/api/auth/verify?role=merchant");
                HttpURLConnection vConn = (HttpURLConnection) verifyUrl.openConnection();
                vConn.setRequestMethod("GET");
                vConn.setRequestProperty("Authorization", "Bearer " + idToken);
                vConn.setConnectTimeout(15000);
                vConn.setReadTimeout(15000);
                int vCode = vConn.getResponseCode();
                String vBody = readHttpBody(vCode >= 400 ? vConn.getErrorStream() : vConn.getInputStream());
                if (vCode != 200) {
                    String errMsg = "Access Denied: Your Gmail is not provisioned by DukaanZaar Super Admin.";
                    try {
                        String srvErr = new JSONObject(vBody).optString("error", "");
                        if (!srvErr.isEmpty()) errMsg = srvErr;
                    } catch (Exception ignored) {}
                    String finalErr = errMsg;
                    runOnUiThread(() -> {
                        statusTv.setTextColor(ERROR_RED);
                        statusTv.setText(finalErr);
                    });
                    return;
                }

                JSONObject vJson = new JSONObject(vBody);
                String tenantId = vJson.optString("tenantId", "");
                String shopName = vJson.optString("shopName", "My Shop");
                String mode = vJson.optString("mode", "TECH");
                String catId = vJson.optString("businessCategoryId", "");
                String btId = vJson.optString("businessTypeId", "");
                String regVer = vJson.optString("registryVersion", "3.0.0");
                JSONArray addCatsArr = vJson.optJSONArray("additionalCategoryIds");
                JSONArray addTypesArr = vJson.optJSONArray("additionalBusinessTypeIds");
                JSONArray modsArr = vJson.optJSONArray("enabledModules");
                StringBuilder modsCsv = new StringBuilder();
                if (modsArr != null) {
                    for (int i = 0; i < modsArr.length(); i++) {
                        if (i > 0) modsCsv.append(",");
                        modsCsv.append(modsArr.optString(i));
                    }
                }

                store.setSetting("auth_token", idToken);
                store.setSetting("tenant_id", tenantId);
                store.setSetting("shop_display_name", shopName);
                store.setSetting("business_mode", mode);
                store.setSetting("registry_version", regVer);
                if (!catId.isEmpty()) store.setSetting("business_category_id", catId);
                if (!btId.isEmpty()) store.setSetting("business_type_id", btId);
                if (addCatsArr != null) store.setSetting("additional_category_ids", addCatsArr.toString());
                if (addTypesArr != null) store.setSetting("additional_business_type_ids", addTypesArr.toString());
                if (modsCsv.length() > 0) store.setSetting("enabled_modules", modsCsv.toString());
                store.setSetting("user_email", email);
                store.setSetting("user_role", vJson.optString("role", "OWNER"));
                store.setSetting("user_logged_in", "true");
                shop = shopName;

                runOnUiThread(() -> {
                    toast("Signed in to " + shopName);
                    home();
                });
            } catch (Exception ex) {
                runOnUiThread(() -> {
                    statusTv.setTextColor(ERROR_RED);
                    statusTv.setText("Connection error while verifying account: " + ex.getMessage());
                });
            }
        }).start();
    }

    private static String readHttpBody(InputStream is) {
        if (is == null) return "";
        try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) sb.append(line);
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }

    private void showCreateShopDialog() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        EditText shopIn = field(layout, "Shop Display Name", 1);
        EditText branchIn = field(layout, "Branch Name (e.g. Main Branch)", 1);

        TextView modeLabel = new TextView(this);
        modeLabel.setText("Select Business Mode:");
        modeLabel.setTypeface(Typeface.DEFAULT_BOLD);
        modeLabel.setTextColor(TEXT_PRIMARY);
        layout.addView(modeLabel);

        Spinner modeSpinner = new Spinner(this);
        String[] modes = new String[]{"TECH (Tech & Accessories)", "GENERAL (General Store)", "MEDICAL (Medical Store)", "GARMENTS (Garments & Shoes)", "BAKERY (Bakery & Mithai)", "RESTAURANT (Restaurant & Cafe)", "CUSTOM (Custom Business)"};
        ArrayAdapter<String> adapter = new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, modes);
        modeSpinner.setAdapter(adapter);
        layout.addView(modeSpinner);

        new AlertDialog.Builder(this)
                .setTitle("Create New Shop Workspace")
                .setView(layout)
                .setPositiveButton("Create Workspace", (d, w) -> {
                    String sName = shopIn.getText().toString().trim();
                    if (sName.isEmpty()) sName = "My Dukaan POS";
                    String bName = branchIn.getText().toString().trim();
                    if (bName.isEmpty()) bName = "Main Branch";

                    String selMode = "TECH";
                    int pos = modeSpinner.getSelectedItemPosition();
                    if (pos == 1) selMode = "GENERAL";
                    else if (pos == 2) selMode = "MEDICAL";
                    else if (pos == 3) selMode = "GARMENTS";
                    else if (pos == 4) selMode = "BAKERY";
                    else if (pos == 5) selMode = "RESTAURANT";
                    else if (pos == 6) selMode = "CUSTOM";

                    store.setSetting("shop_display_name", sName);
                    store.setSetting("branch_name", bName);
                    store.setSetting("business_mode", selMode);
                    shop = sName;
                    toast("Created " + sName + " (" + selMode + " Mode)");
                    home();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void showBusinessModeSetupDialog() {
        if (!isOwner) { promptOwnerPin(this::showBusinessModeSetupDialog); return; }

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        TextView label = new TextView(this);
        label.setText("Active Business Mode:");
        label.setTypeface(Typeface.DEFAULT_BOLD);
        label.setTextColor(TEXT_PRIMARY);
        layout.addView(label);

        RadioGroup rg = new RadioGroup(this);
        String curMode = store.getSetting("business_mode", "TECH");

        String[] modeKeys = new String[]{"TECH", "GENERAL", "MEDICAL", "GARMENTS", "BAKERY", "RESTAURANT", "CUSTOM"};
        String[] modeLabels = new String[]{"📱 Tech & Mobile Accessories", "🛒 General Store / Grocery", "💊 Medical Store", "👕 Garments & Shoes", "🧁 Bakery & Mithai", "🍽️ Restaurant & Cafe", "⚙️ Custom Business"};

        for (int i = 0; i < modeKeys.length; i++) {
            RadioButton rb = new RadioButton(this);
            rb.setText(modeLabels[i]);
            rb.setId(i + 100);
            if (modeKeys[i].equalsIgnoreCase(curMode)) rb.setChecked(true);
            rg.addView(rb);
        }
        layout.addView(rg);

        new AlertDialog.Builder(this)
                .setTitle("Business Mode Setup")
                .setView(layout)
                .setPositiveButton("Apply Mode", (d, w) -> {
                    int checkedId = rg.getCheckedRadioButtonId();
                    int idx = checkedId - 100;
                    if (idx >= 0 && idx < modeKeys.length) {
                        store.setSetting("business_mode", modeKeys[idx]);
                        toast("Business Mode set to " + modeLabels[idx]);
                        home();
                    }
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void showWhatsAppAutomationDialog() {
        if (!isOwner) { promptOwnerPin(this::showWhatsAppAutomationDialog); return; }

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        ScrollView scroll = new ScrollView(this);
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(content);

        CheckBox cbConsent = new CheckBox(this);
        cbConsent.setText("Enable WhatsApp Notifications & Automation");
        cbConsent.setChecked("true".equalsIgnoreCase(store.getSetting("whatsapp_opt_in", "true")));
        content.addView(cbConsent);

        TextView saasTitle = new TextView(this);
        saasTitle.setText("\n💳 SaaS Subscription Renewal Reminder:");
        saasTitle.setTypeface(Typeface.DEFAULT_BOLD);
        saasTitle.setTextColor(NAVY);
        content.addView(saasTitle);

        TextView saasSub = new TextView(this);
        saasSub.setText("Target: " + store.getSetting("owner_name", "Owner") + " (" + store.getSetting("contact_number", "0300-1234567") + ")\nNext Due Date: 1st of Next Month • Plan: SaaS Professional");
        saasSub.setTextSize(12);
        saasSub.setTextColor(TEXT_MUTED);
        content.addView(saasSub);

        secondaryButton(content, "Send Test Subscription Reminder (Mock)", () -> {
            String msg = "Dear " + store.getSetting("owner_name", "Owner") + ", your Dukaanzaar SaaS POS subscription for " + shop + " is due soon. Please process payment to ensure uninterrupted service.";
            store.logWhatsAppEvent("SAAS_REMINDER", store.getSetting("contact_number", "0300-1234567"), msg, "SENT");
            toast("SaaS renewal reminder sent successfully!");
        });

        TextView udhaarTitle = new TextView(this);
        udhaarTitle.setText("\n👥 Customer Udhaar Balance Reminders:");
        udhaarTitle.setTypeface(Typeface.DEFAULT_BOLD);
        udhaarTitle.setTextColor(NAVY);
        content.addView(udhaarTitle);

        secondaryButton(content, "Send Udhaar Payment Reminders", () -> {
            try (Cursor c = getCustomersCursor()) {
                int count = 0;
                while (c.moveToNext()) {
                    String cName = c.getString(1);
                    String phone = c.getString(2);
                    long balance = c.getLong(3);
                    if (balance > 0 && phone != null && !phone.trim().isEmpty()) {
                        count++;
                        String msg = "Dear " + cName + ", your outstanding Udhaar balance at " + shop + " is " + Amounts.display(balance) + ". Please settle your payment at your earliest convenience.";
                        store.logWhatsAppEvent("UDHAAR_REMINDER", phone, msg, "SENT");
                    }
                }
                toast("Processed WhatsApp reminders for " + count + " Udhaar customer(s).");
            }
        });

        TextView agentTitle = new TextView(this);
        agentTitle.setText("\n💬 WhatsApp Sales Agent / Roman Urdu Inbox:");
        agentTitle.setTypeface(Typeface.DEFAULT_BOLD);
        agentTitle.setTextColor(NAVY);
        content.addView(agentTitle);

        EditText queryIn = field(content, "e.g. Aadha kilo mithai aur do Type-C cable", 1);
        primaryButton(content, "Process Inquiry with Agent", () -> {
            String input = queryIn.getText().toString().trim();
            if (input.isEmpty()) { toast("Please enter a customer message."); return; }
            List<RomanUrduParser.ProposalLine> lines = RomanUrduParser.parse(input);
            if (lines.isEmpty()) {
                toast("No product matches found in customer message.");
            } else {
                StringBuilder sb = new StringBuilder("Agent Matched Proposals:\n");
                for (RomanUrduParser.ProposalLine line : lines) {
                    sb.append("• ").append(line.searchTerm).append(" x ").append(line.quantity).append(line.basis == 1000 ? "g" : "pcs").append("\n");
                }
                new AlertDialog.Builder(this)
                        .setTitle("Confirm Cart Insertion")
                        .setMessage(sb.toString() + "\nAdd matched products to active sale cart?")
                        .setPositiveButton("Add to Cart", (d, w) -> {
                            for (RomanUrduParser.ProposalLine line : lines) {
                                try (Cursor c = store.searchProducts(line.searchTerm, null, false)) {
                                    if (c.moveToFirst()) {
                                        long pId = c.getLong(0);
                                        int cur = cart.getOrDefault(pId, 0);
                                        cart.put(pId, cur + line.quantity);
                                    }
                                }
                            }
                            saveActiveCartState();
                            sale();
                            toast("Added proposed items to cart!");
                        })
                        .setNegativeButton("Cancel", null)
                        .show();
            }
        });

        secondaryButton(content, "📱 Pair Shop WhatsApp via QR Code", () -> {
            String shopId = store.getSetting("tenant_id", "SHOP-101");
            String portalUrl = "https://dukaanzaarr.vercel.app/merchant";
            new AlertDialog.Builder(this)
                    .setTitle("WhatsApp Session & QR Pairing")
                    .setMessage("Connect your Shop WhatsApp without Meta Account:\n\n1. Open Merchant Portal:\n" + portalUrl + "\n\n2. Go to Customer Udhaar -> Click 'Generate WhatsApp QR Code'.\n\n3. Scan QR Code using WhatsApp -> Linked Devices.\n\nTenant Session ID: " + shopId)
                    .setPositiveButton("Open Web Portal", (d, w) -> {
                        try {
                            MainActivity.this.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(portalUrl)));
                        } catch (Exception ignored) {}
                    })
                    .setNegativeButton("Close", null)
                    .show();
        });

        layout.addView(scroll, new LinearLayout.LayoutParams(-1, dp(380)));

        new AlertDialog.Builder(this)
                .setTitle("WhatsApp Automation & Sales Agent")
                .setView(layout)
                .setPositiveButton("Save Settings", (d, w) -> {
                    store.setSetting("whatsapp_opt_in", String.valueOf(cbConsent.isChecked()));
                    toast("WhatsApp automation settings saved.");
                })
                .setNegativeButton("Close", null)
                .show();
    }

    private void shareViaWhatsApp(String phone, String message) {
        String msg = message != null ? message : "";
        String clean = phone != null ? phone.replaceAll("[^0-9]", "") : "";
        if (clean.startsWith("0")) {
            clean = "92" + clean.substring(1);
        }
        String url = "https://wa.me/" + clean + (msg.isEmpty() ? "" : "?text=" + Uri.encode(msg));
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception e) {
            toast("Could not open WhatsApp: " + e.getMessage());
        }
    }

    private void showBranchSetupDialog() {
        if (!isOwner) { promptOwnerPin(this::showBranchSetupDialog); return; }

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        EditText branchIn = field(layout, "Branch Name (e.g. Main Branch)", 1);
        branchIn.setText(store.getSetting("branch_name", "Main Branch"));

        EditText addrOverride = field(layout, "Branch Address Override (Optional)", 1);
        addrOverride.setText(store.getSetting("branch_address", ""));

        new AlertDialog.Builder(this)
                .setTitle("Branch Configuration")
                .setView(layout)
                .setPositiveButton("Save Branch", (d, w) -> {
                    String bName = branchIn.getText().toString().trim();
                    if (bName.isEmpty()) bName = "Main Branch";
                    store.setSetting("branch_name", bName);
                    store.setSetting("branch_address", addrOverride.getText().toString().trim());
                    toast("Branch details updated.");
                    settingsScreen();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void showBackupRestoreDialog() {
        if (!isOwner) { promptOwnerPin(this::showBackupRestoreDialog); return; }

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        TextView tv = new TextView(this);
        tv.setText("Local Database Location:\n/data/data/pk.dukaanzaar.pos/databases/dukaanzaar.db\n\nPending Outbox Sync Events: " + getPendingSyncCount());
        tv.setTextSize(13);
        tv.setTextColor(TEXT_PRIMARY);
        layout.addView(tv);

        primaryButton(layout, "Trigger Sync & Cloud Backup", this::showSyncDialog);

        new AlertDialog.Builder(this)
                .setTitle("Backup & Sync")
                .setView(layout)
                .setPositiveButton("Close", null)
                .show();
    }

    private void showShopProfileDialog() {
        if (!isOwner) { promptOwnerPin(this::showShopProfileDialog); return; }

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        ScrollView scroll = new ScrollView(this);
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(content);

        // Logo section
        TextView logoLabel = new TextView(this);
        logoLabel.setText("Shop Brand Logo / Icon:");
        logoLabel.setTypeface(Typeface.DEFAULT_BOLD);
        logoLabel.setTextColor(TEXT_PRIMARY);
        content.addView(logoLabel);

        ImageView logoPreview = new ImageView(this);
        java.io.File logoFile = new java.io.File(getFilesDir(), "shop_logo.png");
        if (logoFile.exists()) {
            logoPreview.setImageURI(android.net.Uri.fromFile(logoFile));
        }
        LinearLayout.LayoutParams lpImg = new LinearLayout.LayoutParams(dp(56), dp(56));
        lpImg.setMargins(0, dp(4), 0, dp(8));
        logoPreview.setLayoutParams(lpImg);
        content.addView(logoPreview);

        LinearLayout logoBtnRow = new LinearLayout(this);
        logoBtnRow.setOrientation(LinearLayout.HORIZONTAL);
        Button pickLogoBtn = createSmallButton("Choose Logo", DEEP_BLUE, this::pickLogoFromGallery);
        Button removeLogoBtn = createSmallButton("Remove Logo", ERROR_RED, this::removeLogo);
        logoBtnRow.addView(pickLogoBtn);
        logoBtnRow.addView(removeLogoBtn);
        content.addView(logoBtnRow);

        EditText nameIn = field(content, "Shop Display Name", 1);
        nameIn.setText(store.getSetting("shop_display_name", shop));

        EditText ownerIn = field(content, "Owner Name", 1);
        ownerIn.setText(store.getSetting("owner_name", ""));

        EditText branchIn = field(content, "Branch Name", 1);
        branchIn.setText(store.getSetting("branch_name", "Main Branch"));

        EditText addrIn = field(content, "Shop Complete Address", 1);
        addrIn.setText(store.getSetting("shop_address", ""));

        EditText phoneIn = field(content, "Contact Number", 3);
        phoneIn.setText(store.getSetting("contact_number", ""));

        EditText waIn = field(content, "WhatsApp Number", 3);
        waIn.setText(store.getSetting("whatsapp_number", ""));

        EditText emailIn = field(content, "Email Address", 32);
        emailIn.setText(store.getSetting("shop_email", ""));

        EditText footerIn = field(content, "Receipt Footer Note", 1);
        footerIn.setText(store.getSetting("receipt_footer", "Thank you for shopping with us!"));

        EditText termsIn = field(content, "Return & Exchange Conditions", 1);
        termsIn.setText(store.getSetting("return_terms", ""));

        EditText warrantyIn = field(content, "Warranty Terms", 1);
        warrantyIn.setText(store.getSetting("warranty_terms", ""));

        layout.addView(scroll, new LinearLayout.LayoutParams(-1, dp(350)));

        new AlertDialog.Builder(this)
                .setTitle("Shop Profile & Branding Settings")
                .setView(layout)
                .setPositiveButton("Save Profile", (d, w) -> {
                    String dName = nameIn.getText().toString().trim();
                    if (dName.isEmpty()) { toast("Shop name is required."); return; }

                    store.setSetting("shop_display_name", dName);
                    store.setSetting("owner_name", ownerIn.getText().toString().trim());
                    store.setSetting("branch_name", branchIn.getText().toString().trim());
                    store.setSetting("shop_address", addrIn.getText().toString().trim());
                    store.setSetting("contact_number", phoneIn.getText().toString().trim());
                    store.setSetting("whatsapp_number", waIn.getText().toString().trim());
                    store.setSetting("shop_email", emailIn.getText().toString().trim());
                    store.setSetting("receipt_footer", footerIn.getText().toString().trim());
                    store.setSetting("return_terms", termsIn.getText().toString().trim());
                    store.setSetting("warranty_terms", warrantyIn.getText().toString().trim());

                    shop = dName;
                    getPreferences(MODE_PRIVATE).edit().putString("shop", shop).apply();
                    toast("Shop Profile updated successfully!");
                    home();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void pickLogoFromGallery() {
        Intent intent = new Intent(Intent.ACTION_PICK);
        intent.setType("image/*");
        startActivityForResult(intent, 2002);
    }

    private void removeLogo() {
        java.io.File logoFile = new java.io.File(getFilesDir(), "shop_logo.png");
        if (logoFile.exists()) logoFile.delete();
        store.setSetting("shop_logo_path", "");
        toast("Shop logo removed.");
        home();
    }

    private void showReceiptSetupDialog() {
        if (!isOwner) { promptOwnerPin(this::showReceiptSetupDialog); return; }

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        TextView paperLabel = new TextView(this);
        paperLabel.setText("Printer Paper Width Profile:");
        paperLabel.setTypeface(Typeface.DEFAULT_BOLD);
        paperLabel.setTextColor(TEXT_PRIMARY);
        layout.addView(paperLabel);

        RadioGroup profileRg = new RadioGroup(this);
        profileRg.setOrientation(RadioGroup.HORIZONTAL);
        RadioButton rb58 = new RadioButton(this);
        rb58.setText("58mm (32 Col)");
        RadioButton rb80 = new RadioButton(this);
        rb80.setText("80mm (48 Col)");
        String currentProf = getPreferences(MODE_PRIVATE).getString("printer_profile", "58mm");
        if ("80mm".equalsIgnoreCase(currentProf)) rb80.setChecked(true); else rb58.setChecked(true);
        profileRg.addView(rb58);
        profileRg.addView(rb80);
        layout.addView(profileRg);

        CheckBox cbLogo = new CheckBox(this);
        cbLogo.setText("Show Shop Logo on Receipt Header");
        cbLogo.setChecked("true".equalsIgnoreCase(store.getSetting("receipt_show_logo", "true")));
        layout.addView(cbLogo);

        CheckBox cbOwner = new CheckBox(this);
        cbOwner.setText("Show Owner Name on Receipt");
        cbOwner.setChecked("true".equalsIgnoreCase(store.getSetting("receipt_show_owner", "true")));
        layout.addView(cbOwner);

        CheckBox cbContact = new CheckBox(this);
        cbContact.setText("Show Contact Number on Receipt");
        cbContact.setChecked("true".equalsIgnoreCase(store.getSetting("receipt_show_contact", "true")));
        layout.addView(cbContact);

        CheckBox cbTerms = new CheckBox(this);
        cbTerms.setText("Show Return & Warranty Terms on Receipt");
        cbTerms.setChecked("true".equalsIgnoreCase(store.getSetting("receipt_show_terms", "true")));
        layout.addView(cbTerms);

        TextView previewTitle = new TextView(this);
        previewTitle.setText("\nLive Receipt Header & Footer Preview:");
        previewTitle.setTextSize(13);
        previewTitle.setTypeface(Typeface.DEFAULT_BOLD);
        layout.addView(previewTitle);

        TextView previewTv = new TextView(this);
        previewTv.setTextSize(11);
        previewTv.setTypeface(Typeface.MONOSPACE);
        previewTv.setPadding(dp(8), dp(8), dp(8), dp(8));
        previewTv.setBackground(drawable(0xfff1f5f9, dp(6)));
        layout.addView(previewTv);

        Runnable updatePreview = () -> {
            StringBuilder sb = new StringBuilder();
            if (cbLogo.isChecked()) sb.append("[ 🏷️ ").append(store.getSetting("shop_display_name", shop).toUpperCase()).append(" LOGO ]\n");
            sb.append(store.getSetting("shop_display_name", shop)).append("\n");
            sb.append("Branch: ").append(store.getSetting("branch_name", "Main Branch")).append("\n");
            String addr = store.getSetting("shop_address", "");
            if (!addr.isEmpty()) sb.append(addr).append("\n");
            if (cbContact.isChecked()) sb.append("Contact: ").append(store.getSetting("contact_number", "0300-1234567")).append("\n");
            if (cbOwner.isChecked()) sb.append("Owner: ").append(store.getSetting("owner_name", "Umar Hayat")).append("\n");
            sb.append("--------------------------------\n");
            sb.append("[Items & Totals]\n");
            sb.append("--------------------------------\n");
            if (cbTerms.isChecked()) {
                String rt = store.getSetting("return_terms", "7 Days Return Policy");
                if (!rt.isEmpty()) sb.append("Return: ").append(rt).append("\n");
            }
            sb.append(store.getSetting("receipt_footer", "Thank you for shopping!"));
            previewTv.setText(sb.toString());
        };

        cbLogo.setOnCheckedChangeListener((v, c) -> updatePreview.run());
        cbOwner.setOnCheckedChangeListener((v, c) -> updatePreview.run());
        cbContact.setOnCheckedChangeListener((v, c) -> updatePreview.run());
        cbTerms.setOnCheckedChangeListener((v, c) -> updatePreview.run());
        updatePreview.run();

        new AlertDialog.Builder(this)
                .setTitle("Receipt Configuration & Setup")
                .setView(layout)
                .setPositiveButton("Save Setup", (d, w) -> {
                    String selectedProf = rb80.isChecked() ? "80mm" : "58mm";
                    getPreferences(MODE_PRIVATE).edit().putString("printer_profile", selectedProf).apply();

                    store.setSetting("receipt_show_logo", String.valueOf(cbLogo.isChecked()));
                    store.setSetting("receipt_show_owner", String.valueOf(cbOwner.isChecked()));
                    store.setSetting("receipt_show_contact", String.valueOf(cbContact.isChecked()));
                    store.setSetting("receipt_show_terms", String.valueOf(cbTerms.isChecked()));
                    toast("Receipt setup saved.");
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void addKpiBox(LinearLayout container, String title, String val, int color) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(10), dp(10), dp(10), dp(10));
        box.setBackground(drawable(0xfff1f5f9, dp(8)));
        box.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));

        TextView titleTv = new TextView(this);
        titleTv.setText(title);
        titleTv.setTextSize(11);
        titleTv.setTextColor(TEXT_MUTED);
        box.addView(titleTv);

        TextView valTv = new TextView(this);
        valTv.setText(val);
        valTv.setTextSize(16);
        valTv.setTypeface(Typeface.DEFAULT_BOLD);
        valTv.setTextColor(color);
        valTv.setPadding(0, dp(2), 0, 0);
        box.addView(valTv);

        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, -2, 1);
        lp.setMargins(dp(4), 0, dp(4), 0);
        container.addView(box, lp);
    }

    private void sale() {
        screen("New Sale", "sale");

        // Compact Toolbar for Drafts, Proposals & Scan
        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setOrientation(LinearLayout.HORIZONTAL);
        toolbar.setPadding(0, 0, 0, dp(8));

        Button holdBtn = createSmallButton("Hold Cart", 0xffff8c00, this::holdCurrentCartDialog);
        Button draftsBtn = createSmallButton("Drafts", 0xff4682b4, this::showHeldDraftsDialog);
        Button voiceBtn = createSmallButton("Voice", 0xff2e8b57, this::showRomanUrduProposalDialog);
        Button photoBtn = createSmallButton("Photo Scan", 0xff8a2be2, this::showPhotoProposalDialog);

        toolbar.addView(holdBtn);
        toolbar.addView(draftsBtn);
        toolbar.addView(voiceBtn);
        toolbar.addView(photoBtn);
        page.addView(toolbar);

        // Search Bar next to Camera Scan
        LinearLayout searchRow = new LinearLayout(this);
        searchRow.setOrientation(LinearLayout.HORIZONTAL);
        searchRow.setGravity(Gravity.CENTER_VERTICAL);

        EditText searchEdit = new EditText(this);
        searchEdit.setHint("Search products...");
        searchEdit.setSingleLine();
        searchEdit.setText(searchQuery);
        searchEdit.setPadding(dp(12), dp(12), dp(12), dp(12));
        searchEdit.setBackground(drawable(SURFACE_WHITE, dp(6)));
        searchEdit.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));
        searchEdit.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {}
            @Override public void afterTextChanged(Editable s) {
                searchQuery = s.toString();
                renderProductList();
            }
        });
        searchRow.addView(searchEdit);

        Button scanBtn = new Button(this);
        scanBtn.setText("📷 Scan");
        scanBtn.setAllCaps(false);
        scanBtn.setTextColor(Color.WHITE);
        scanBtn.setBackground(drawable(NAVY, dp(6)));
        scanBtn.setOnClickListener(v -> scanBarcode());
        LinearLayout.LayoutParams lpScan = new LinearLayout.LayoutParams(-2, dp(44));
        lpScan.setMargins(dp(6), 0, 0, 0);
        searchRow.addView(scanBtn, lpScan);

        page.addView(searchRow);

        // Product Catalog Container
        productContainer = new LinearLayout(this);
        productContainer.setOrientation(LinearLayout.VERTICAL);
        productContainer.setPadding(0, dp(12), 0, dp(60)); // extra padding for bottom cart bar
        page.addView(productContainer);

        renderProductList();
    }

    private LinearLayout productContainer;

    private void renderProductList() {
        if (productContainer == null) return;
        productContainer.removeAllViews();

        long cartTotal = 0;
        int totalItemsInCart = 0;

        try (Cursor row = store.searchProducts(searchQuery, selectedCategoryId, false)) {
            int count = row.getCount();

            if (count == 0) {
                LinearLayout emptyCard = card();
                TextView emptyTv = new TextView(this);
                if (searchQuery != null && !searchQuery.trim().isEmpty()) {
                    emptyTv.setText("No products match '" + searchQuery + "'.");
                    emptyCard.addView(emptyTv);
                    secondaryButton(emptyCard, "Clear Search", () -> {
                        searchQuery = "";
                        sale();
                    });
                } else {
                    emptyTv.setText("Shop catalog is empty.");
                    emptyCard.addView(emptyTv);
                    primaryButton(emptyCard, "+ Add First Product", () -> productDialog(null));
                }
            }

            while (row.moveToNext()) {
                long id = row.getLong(0);
                String name = row.getString(1);
                String vName = row.getString(2);
                String sku = row.getString(3);
                long price = row.getLong(4);
                int available = row.getInt(6);
                int basis = row.getInt(7);
                int selected = cart.getOrDefault(id, 0);

                totalItemsInCart += selected;
                cartTotal += Amounts.line(price, selected, basis);

                LinearLayout prodCard = new LinearLayout(this);
                prodCard.setOrientation(LinearLayout.HORIZONTAL);
                prodCard.setGravity(Gravity.CENTER_VERTICAL);
                prodCard.setBackground(cardDrawable());
                int pad = dp(12);
                prodCard.setPadding(pad, pad, pad, pad);
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
                lp.setMargins(0, 0, 0, dp(8));
                prodCard.setLayoutParams(lp);

                LinearLayout leftCol = new LinearLayout(this);
                leftCol.setOrientation(LinearLayout.VERTICAL);
                leftCol.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));

                TextView nameTv = new TextView(this);
                nameTv.setText((vName != null && !vName.isEmpty()) ? name + " (" + vName + ")" : name);
                nameTv.setTextSize(15);
                nameTv.setTypeface(Typeface.DEFAULT_BOLD);
                nameTv.setTextColor(TEXT_PRIMARY);
                leftCol.addView(nameTv);

                TextView priceTv = new TextView(this);
                priceTv.setText(Amounts.display(price) + (basis == 1000 ? "/kg" : ""));
                priceTv.setTextSize(13);
                priceTv.setTextColor(DEEP_BLUE);
                leftCol.addView(priceTv);

                prodCard.addView(leftCol);

                // Stock Badge
                int badgeColor = available > 5 ? SUCCESS_GREEN : (available > 0 ? WARNING_AMBER : ERROR_RED);
                String badgeText = available > 0 ? "Stock: " + available : "Out of Stock";

                TextView badgeTv = new TextView(this);
                badgeTv.setText(badgeText);
                badgeTv.setTextSize(10);
                badgeTv.setTextColor(Color.WHITE);
                badgeTv.setPadding(dp(6), dp(2), dp(6), dp(2));
                badgeTv.setBackground(drawable(badgeColor, dp(10)));
                prodCard.addView(badgeTv);

                // Add Button
                Button addBtn = new Button(this);
                addBtn.setText(selected > 0 ? "Added (" + selected + ")" : "+ Add");
                addBtn.setAllCaps(false);
                addBtn.setTextSize(12);
                addBtn.setTextColor(Color.WHITE);
                addBtn.setBackground(drawable(selected > 0 ? NAVY : DEEP_BLUE, dp(6)));
                addBtn.setOnClickListener(v -> quantity(id, name, available, basis));
                LinearLayout.LayoutParams lpAdd = new LinearLayout.LayoutParams(-2, dp(38));
                lpAdd.setMargins(dp(8), 0, 0, 0);
                prodCard.addView(addBtn, lpAdd);

                productContainer.addView(prodCard);
            }
        }

        // Render Floating Cart Bar if cart has items
        renderFloatingCartBar(totalItemsInCart, cartTotal);
    }

    private void renderFloatingCartBar(int itemCount, long cartTotal) {
        if (rootFrame == null) return;

        View oldBar = rootFrame.findViewWithTag("cart_bar");
        if (oldBar != null) rootFrame.removeView(oldBar);

        if (itemCount <= 0) return;

        LinearLayout cartBar = new LinearLayout(this);
        cartBar.setTag("cart_bar");
        cartBar.setOrientation(LinearLayout.HORIZONTAL);
        cartBar.setGravity(Gravity.CENTER_VERTICAL);
        cartBar.setBackground(drawable(NAVY, dp(10)));
        int pad = dp(12);
        cartBar.setPadding(pad, pad, pad, pad);
        cartBar.setOnClickListener(v -> checkoutDialog(cartTotal));

        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(-1, dp(60));
        lp.gravity = Gravity.BOTTOM;
        lp.setMargins(dp(12), 0, dp(12), dp(62));
        cartBar.setLayoutParams(lp);

        TextView infoTv = new TextView(this);
        infoTv.setText("🛒 " + itemCount + " Items  •  Total: " + Amounts.display(cartTotal));
        infoTv.setTextSize(14);
        infoTv.setTypeface(Typeface.DEFAULT_BOLD);
        infoTv.setTextColor(Color.WHITE);
        infoTv.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));
        cartBar.addView(infoTv);

        TextView checkoutTv = new TextView(this);
        checkoutTv.setText("Checkout ➔");
        checkoutTv.setTextSize(14);
        checkoutTv.setTypeface(Typeface.DEFAULT_BOLD);
        checkoutTv.setTextColor(Color.WHITE);
        checkoutTv.setPadding(dp(12), dp(6), dp(12), dp(6));
        checkoutTv.setBackground(drawable(DEEP_BLUE, dp(6)));
        cartBar.addView(checkoutTv);

        rootFrame.addView(cartBar);
    }

    private Button createSmallButton(String label, int color, Runnable onClick) {
        Button btn = new Button(this);
        btn.setText(label);
        btn.setAllCaps(false);
        btn.setTextSize(11);
        btn.setTextColor(Color.WHITE);
        btn.setBackground(drawable(color, dp(6)));
        btn.setOnClickListener(v -> onClick.run());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, dp(36), 1);
        lp.setMargins(dp(2), 0, dp(2), 0);
        btn.setLayoutParams(lp);
        return btn;
    }

    private void stock() {
        screen("Stock & Catalog", "stock");

        LinearLayout topActions = new LinearLayout(this);
        topActions.setOrientation(LinearLayout.HORIZONTAL);

        if (isOwner) {
            Button addProdBtn = new Button(this);
            addProdBtn.setText("+ Add Product");
            addProdBtn.setAllCaps(false);
            addProdBtn.setTextColor(Color.WHITE);
            addProdBtn.setBackground(drawable(DEEP_BLUE, dp(8)));
            addProdBtn.setOnClickListener(v -> productDialog(null));
            LinearLayout.LayoutParams lp1 = new LinearLayout.LayoutParams(0, dp(44), 1);
            lp1.setMargins(0, 0, dp(4), 0);
            topActions.addView(addProdBtn, lp1);

            Button addCatBtn = new Button(this);
            addCatBtn.setText("+ Category");
            addCatBtn.setAllCaps(false);
            addCatBtn.setTextColor(TEXT_PRIMARY);
            addCatBtn.setBackground(drawable(0xfff1f5f9, dp(8)));
            addCatBtn.setOnClickListener(v -> categoryDialog());
            LinearLayout.LayoutParams lp2 = new LinearLayout.LayoutParams(0, dp(44), 1);
            lp2.setMargins(dp(4), 0, 0, 0);
            topActions.addView(addCatBtn, lp2);

            page.addView(topActions);
        }

        EditText searchEdit = field(page, "Search catalog...", 1);
        searchEdit.setText(searchQuery);
        searchEdit.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {}
            @Override public void afterTextChanged(Editable s) {
                searchQuery = s.toString();
            }
        });

        try (Cursor row = store.searchProducts(searchQuery, selectedCategoryId, false)) {
            if (row.getCount() == 0) label("No catalog items found.", 15);
            while (row.moveToNext()) {
                long id = row.getLong(0);
                String name = row.getString(1);
                String vName = row.getString(2);
                String sku = row.getString(3);
                long price = row.getLong(4);
                int quantity = row.getInt(6);
                String unit = row.getInt(7) == 1000 ? " g" : " pcs";

                LinearLayout itemCard = card();
                TextView nameTv = new TextView(this);
                nameTv.setText(name + (vName != null && !vName.isEmpty() ? " (" + vName + ")" : ""));
                nameTv.setTextSize(15);
                nameTv.setTypeface(Typeface.DEFAULT_BOLD);
                nameTv.setTextColor(TEXT_PRIMARY);
                itemCard.addView(nameTv);

                TextView infoTv = new TextView(this);
                infoTv.setText("SKU: " + (sku != null ? sku : "N/A") + "  •  Price: " + Amounts.display(price) + "  •  Stock: " + quantity + unit);
                infoTv.setTextSize(12);
                infoTv.setTextColor(TEXT_MUTED);
                infoTv.setPadding(0, dp(2), 0, dp(6));
                itemCard.addView(infoTv);

                if (isOwner) {
                    secondaryButton(itemCard, "Edit / Manage Product", () -> productOptions(id, name, unit));
                }
            }
        }
    }

    // --- Dialogs & Action Handlers ---

    private void showShiftDialog() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        TextView label = new TextView(this);
        label.setText("Shift Handover & Register Control\nOpening float & counted closing cash:");
        layout.addView(label);

        EditText floatInput = field(layout, "Opening Cash Float (Rs)", 8194);
        EditText countedInput = field(layout, "Counted Closing Cash (Rs)", 8194);

        new AlertDialog.Builder(this)
                .setTitle("Shift & Register Handover")
                .setView(layout)
                .setPositiveButton("Open Shift", (d, w) -> {
                    long fVal = Amounts.parse(floatInput.getText().toString());
                    store.openShift(fVal);
                    toast("Shift opened with float " + Amounts.display(fVal));
                    home();
                })
                .setNeutralButton("Close Shift", (d, w) -> {
                    long cVal = Amounts.parse(countedInput.getText().toString());
                    store.closeShift(1, cVal);
                    toast("Shift closed.");
                    home();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void showSuppliersDialog() {
        if (!isOwner) { promptOwnerPin(this::showSuppliersDialog); return; }
        toast("Suppliers & Purchase Orders active.");
    }

    private void showTransfersDialog() {
        if (!isOwner) { promptOwnerPin(this::showTransfersDialog); return; }
        toast("Inter-Branch Transfers active.");
    }

    private void showWastageDialog() {
        if (!isOwner) { promptOwnerPin(this::showWastageDialog); return; }
        toast("Blind Stock Counts & Wastage active.");
    }

    private void showUdhaarDialog() {
        screen("Customer Udhaar & Collections", "more");
        label("Customer Accounts & Credit Balances", 16);

        try (Cursor c = getCustomersCursor()) {
            if (c.getCount() == 0) label("No customer credit records.", 14);
            while (c.moveToNext()) {
                long custId = c.getLong(0);
                String name = c.getString(1);
                long balance = c.getLong(3);

                LinearLayout cCard = card();
                TextView nameTv = new TextView(this);
                nameTv.setText(name);
                nameTv.setTextSize(15);
                nameTv.setTypeface(Typeface.DEFAULT_BOLD);
                cCard.addView(nameTv);

                TextView balTv = new TextView(this);
                balTv.setText("Outstanding Udhaar: " + Amounts.display(balance));
                balTv.setTextSize(13);
                balTv.setTextColor(balance > 0 ? ERROR_RED : SUCCESS_GREEN);
                cCard.addView(balTv);

                primaryButton(cCard, "Collect Payment", () -> showCollectUdhaarDialog(custId, name));
            }
        }
    }

    private void showCollectUdhaarDialog(long custId, String name) {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        EditText amtInput = field(layout, "Collected Amount (Rs)", 8194);

        new AlertDialog.Builder(this)
                .setTitle("Collect Payment from " + name)
                .setView(layout)
                .setPositiveButton("Record Collection", (d, w) -> {
                    long amt = Amounts.parse(amtInput.getText().toString());
                    store.collectUdhaar(custId, amt, "Collection");
                    toast("Collected " + Amounts.display(amt) + " from " + name);
                    showUdhaarDialog();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void showSyncDialog() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        int pending = getPendingSyncCount();
        int conflicts = store.getConflictCount();
        String cursor = store.getSetting("sync_cursor", "(none)");
        String lastSyncStr = store.getSetting("last_sync_at", "");
        String lastErr = store.getSetting("last_sync_error", "");
        String envMode = store.getSetting("sync_env_mode", "DEV");
        String lastSyncFormatted = lastSyncStr.isEmpty() ? "Never" : new java.util.Date(Long.parseLong(lastSyncStr)).toString();

        TextView status = new TextView(this);
        status.setText("Cloud Sync Center (" + envMode + ")\nPending / Retry Events: " + pending +
                "\nSync Conflicts: " + conflicts +
                "\nSync Cursor: " + cursor +
                "\nLast Sync: " + lastSyncFormatted +
                (lastErr.isEmpty() ? "" : ("\nLast Error: " + lastErr)));
        status.setTextSize(14);
        status.setPadding(0, 0, 0, dp(10));
        layout.addView(status);

        Spinner envSpinner = new Spinner(this);
        ArrayAdapter<String> envAdapter = new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, new String[]{"DEV", "PRODUCTION"});
        envSpinner.setAdapter(envAdapter);
        envSpinner.setSelection("PRODUCTION".equalsIgnoreCase(envMode) ? 1 : 0);
        layout.addView(envSpinner);

        EditText urlIn = field(layout, "Production / Backend Sync Base URL", 16);
        urlIn.setText(SyncWorker.normalizeBaseSyncUrl(store.getSetting("backend_url",
                "PRODUCTION".equalsIgnoreCase(envMode) ? SyncWorker.DEFAULT_PROD_SYNC_BASE_URL : SyncWorker.DEFAULT_SYNC_BASE_URL)));

        EditText tenantIn = field(layout, "Tenant ID", 1);
        tenantIn.setText(store.getSetting("tenant_id", "T-001"));

        EditText branchIn = field(layout, "Branch ID (optional)", 1);
        branchIn.setText(store.getSetting("branch_id", ""));

        new AlertDialog.Builder(this)
                .setTitle("Sync Center & Production Config")
                .setView(layout)
                .setPositiveButton("Save & Sync Now", (d, w) -> {
                    if (isOwner) {
                        String chosenEnv = envSpinner.getSelectedItem().toString();
                        String normalizedUrl = SyncWorker.normalizeBaseSyncUrl(urlIn.getText().toString());
                        if (!SyncWorker.isTransportSecure(normalizedUrl, chosenEnv)) {
                            toast("HTTPS is required for PRODUCTION sync URLs.");
                            return;
                        }
                        store.setSetting("sync_env_mode", chosenEnv);
                        store.setSetting("backend_url", normalizedUrl);
                        String tId = tenantIn.getText().toString().trim();
                        if (!tId.isEmpty()) store.setSetting("tenant_id", tId);
                        store.setSetting("branch_id", branchIn.getText().toString().trim());
                    }
                    triggerImmediateSync();
                    toast("Sync requested.");
                })
                .setNegativeButton("Close", null)
                .show();
    }

    private void toggleRole() {
        if (isOwner) {
            isOwner = false;
            toast("Logged out. Cashier mode active.");
            home();
        } else {
            promptOwnerPin(null);
        }
    }

    private String hashPinPBKDF2(String pin) {
        try {
            byte[] salt = "dukaanzaar_pin_salt_2026".getBytes(StandardCharsets.UTF_8);
            SecretKeyFactory skf = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA1");
            PBEKeySpec spec = new PBEKeySpec(pin.toCharArray(), salt, 10000, 256);
            byte[] key = skf.generateSecret(spec).getEncoded();
            StringBuilder sb = new StringBuilder();
            for (byte b : key) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            return hashPinSHA256Fallback(pin);
        }
    }

    private String hashPinSHA256Fallback(String pin) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] bytes = md.digest(pin.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : bytes) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            return pin;
        }
    }

    private void promptOwnerPin(Runnable onAuthenticated) {
        long now = System.currentTimeMillis();
        if (now < lockoutEndTime) {
            long remainingSec = (lockoutEndTime - now) / 1000;
            toast("Too many invalid attempts. Try again in " + remainingSec + "s");
            return;
        }

        String savedPin = store.getSetting("owner_pin_hash", null);
        if (savedPin == null) {
            LinearLayout layout = new LinearLayout(this);
            layout.setOrientation(LinearLayout.VERTICAL);
            int p = dp(16);
            layout.setPadding(p, p, p, p);

            EditText pinInput = field(layout, "Create 4-digit Owner PIN", 18);

            new AlertDialog.Builder(this)
                    .setTitle("First-time Owner Setup")
                    .setMessage("Set an Owner PIN to restrict costs, Hisaab reports, and refunds.")
                    .setView(layout)
                    .setPositiveButton("Save PIN", (dialog, which) -> {
                        String pin = pinInput.getText().toString().trim();
                        if (pin.length() >= 4) {
                            String hash = hashPinPBKDF2(pin);
                            store.setSetting("owner_pin_hash", hash);
                            isOwner = true;
                            toast("Owner PIN saved!");
                            if (onAuthenticated != null) onAuthenticated.run();
                            else home();
                        } else {
                            toast("PIN must be at least 4 digits.");
                        }
                    })
                    .setNegativeButton("Cancel", null)
                    .show();
            return;
        }

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        EditText pinInput = field(layout, "Enter Owner PIN", 18);

        new AlertDialog.Builder(this)
                .setTitle("Owner Verification")
                .setView(layout)
                .setPositiveButton("Authenticate", (dialog, which) -> {
                    String pin = pinInput.getText().toString().trim();
                    String enteredHash = hashPinPBKDF2(pin);
                    String legacyHash = hashPinSHA256Fallback(pin);

                    if (enteredHash.equals(savedPin) || legacyHash.equals(savedPin)) {
                        if (legacyHash.equals(savedPin)) {
                            store.setSetting("owner_pin_hash", enteredHash);
                        }
                        invalidPinAttempts = 0;
                        isOwner = true;
                        toast("Authenticated as Owner.");
                        if (onAuthenticated != null) onAuthenticated.run();
                        else home();
                    } else {
                        invalidPinAttempts++;
                        if (invalidPinAttempts >= 5) {
                            lockoutEndTime = System.currentTimeMillis() + 60000;
                            toast("5 invalid attempts! Locked out for 1 minute.");
                        } else {
                            toast("Invalid PIN (" + (5 - invalidPinAttempts) + " attempts remaining)");
                        }
                    }
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void printerSettings() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        TextView label = new TextView(this);
        label.setText("Thermal Printer Profile:\nChoose paper width and Bluetooth device:");
        layout.addView(label);

        String activeProfile = getPreferences(MODE_PRIVATE).getString("printer_profile", "58mm");
        RadioButton r58 = new RadioButton(this); r58.setText("58 mm (32 Columns)"); r58.setChecked("58mm".equalsIgnoreCase(activeProfile));
        RadioButton r80 = new RadioButton(this); r80.setText("80 mm (48 Columns)"); r80.setChecked("80mm".equalsIgnoreCase(activeProfile));

        RadioGroup group = new RadioGroup(this);
        group.addView(r58); group.addView(r80);
        layout.addView(group);

        new AlertDialog.Builder(this)
                .setTitle("Printer Configuration")
                .setView(layout)
                .setPositiveButton("Select Device", (d, w) -> {
                    String selectedProf = r80.isChecked() ? "80mm" : "58mm";
                    getPreferences(MODE_PRIVATE).edit().putString("printer_profile", selectedProf).apply();
                    selectPrinter(selectedProf);
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void selectPrinter(String profile) {
        BluetoothManager bm = (BluetoothManager) getSystemService(Context.BLUETOOTH_SERVICE);
        BluetoothAdapter adapter = bm != null ? bm.getAdapter() : null;
        if (adapter == null || !adapter.isEnabled()) {
            toast("Bluetooth is disabled.");
            return;
        }

        if (checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT}, PERM_BT);
            return;
        }

        Set<BluetoothDevice> devices = adapter.getBondedDevices();
        if (devices.isEmpty()) {
            toast("No paired Bluetooth printers found.");
            return;
        }

        List<BluetoothDevice> devList = new ArrayList<>(devices);
        String[] names = new String[devList.size()];
        for (int i = 0; i < devList.size(); i++) {
            names[i] = devList.get(i).getName() + " (" + devList.get(i).getAddress() + ")";
        }

        new AlertDialog.Builder(this)
                .setTitle("Select Bluetooth Printer")
                .setItems(names, (dialog, which) -> {
                    BluetoothDevice chosen = devList.get(which);
                    toast("Printer selected: " + chosen.getName());
                    if (pendingReceipt != null) {
                        print(chosen, pendingReceipt);
                        pendingReceipt = null;
                    }
                })
                .show();
    }

    private void shopName() {
        if (!isOwner) { promptOwnerPin(this::shopName); return; }

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        EditText shopInput = field(layout, "Shop Name", 1);
        shopInput.setText(shop);

        new AlertDialog.Builder(this)
                .setTitle("Shop Settings")
                .setView(layout)
                .setPositiveButton("Save", (d, w) -> {
                    String newName = shopInput.getText().toString().trim();
                    if (!newName.isEmpty()) {
                        shop = newName;
                        getPreferences(MODE_PRIVATE).edit().putString("shop", shop).apply();
                        toast("Shop name updated.");
                        home();
                    }
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void categoryDialog() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        EditText nameInput = field(layout, "Category Name", 1);

        new AlertDialog.Builder(this)
                .setTitle("New Category")
                .setView(layout)
                .setPositiveButton("Create", (d, w) -> {
                    String name = nameInput.getText().toString().trim();
                    if (!name.isEmpty()) {
                        store.addCategory(name);
                        toast("Category '" + name + "' added.");
                        stock();
                    }
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private List<String> getProductSuggestions() {
        List<String> list = new ArrayList<>();

        // 1. Saved shop products from database
        try (Cursor c = store.getReadableDatabase().rawQuery("SELECT DISTINCT name FROM products WHERE is_archived=0 ORDER BY name", null)) {
            while (c.moveToNext()) {
                String n = c.getString(0);
                if (n != null && !n.trim().isEmpty() && !list.contains(n.trim())) {
                    list.add(n.trim());
                }
            }
        } catch (Exception ignored) {}

        // 2. Business mode offline product templates
        String mode = store.getSetting("business_mode", "TECH").toUpperCase();
        List<String> templates = new ArrayList<>();

        if (mode.contains("TECH") || mode.contains("MOBILE")) {
            Collections.addAll(templates,
                "Data Cable Fast Charge",
                "Data Cable Braided 2m",
                "Type-C Charging Cable",
                "Micro USB Data Cable",
                "Lightning iPhone Cable",
                "Fast Wall Charger 20W",
                "GaN Power Charger 65W",
                "Car Charger Dual Port",
                "Wireless Bluetooth Earbuds",
                "Handsfree Bass Earphones",
                "Bluetooth Speaker Portable",
                "Power Bank 10000mAh",
                "OTG Type-C Adapter",
                "Tempered Glass Protector",
                "Silicon Back Cover Case"
            );
        } else if (mode.contains("MEDICAL") || mode.contains("PHARMACY")) {
            Collections.addAll(templates,
                "Panadol Extra 500mg",
                "Brufen 400mg Tablets",
                "Disprin 300mg Soluble",
                "Rigix 10mg Anti-Allergy",
                "Flagyl 400mg Tablets",
                "Calpol Syrup 120ml",
                "Augmentin 625mg Tablets",
                "Gaviscon Liquid 120ml",
                "Surbex Z Multivitamin",
                "Polyfax Ointment 20g"
            );
        } else if (mode.contains("BAKERY")) {
            Collections.addAll(templates,
                "Chocolate Fudge Cake 1kg",
                "Badam Mithai Box 1kg",
                "Gulab Jamun Fresh 1kg",
                "Plain Rusk Pack 500g",
                "Fruit Cake Slice",
                "Assorted Bakery Biscuits"
            );
        } else if (mode.contains("RESTAURANT") || mode.contains("CAFE")) {
            Collections.addAll(templates,
                "Chicken Dum Biryani",
                "Chicken Karahi Special",
                "Mutton Seekh Kabab",
                "Garlic Naan Fresh",
                "Zinger Burger Special",
                "Cold Drink 1.5L Bottle"
            );
        } else if (mode.contains("GARMENT") || mode.contains("FASHION")) {
            Collections.addAll(templates,
                "Cotton Dress Shirt",
                "Slim Fit Denim Jeans",
                "Men Polo T-Shirt",
                "Leather Casual Shoes"
            );
        } else {
            Collections.addAll(templates,
                "Olpers Milk 1 Litre",
                "MilkPak Milk 1 Litre",
                "Tapal Danedar Tea 950g",
                "Lipton Yellow Label 500g",
                "Shan Chana Masala 50g",
                "Dalda Cooking Oil 1L",
                "Sufi Banaspati Ghee 1kg",
                "Surf Excel Washing Powder 1kg",
                "Lux Beauty Soap 140g",
                "National Ketchup 500g"
            );
        }

        for (String t : templates) {
            if (!list.contains(t)) list.add(t);
        }

        return list;
    }

    private void productDialog(Long productId) {
        if (!isOwner) { promptOwnerPin(() -> productDialog(productId)); return; }

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        AutoCompleteTextView nameIn = new AutoCompleteTextView(this);
        nameIn.setHint("✨ Product Name (e.g. da, cab, char)");
        nameIn.setThreshold(2);
        nameIn.setSingleLine();
        nameIn.setPadding(dp(12), dp(12), dp(12), dp(12));
        nameIn.setBackground(drawable(SURFACE_WHITE, dp(6)));
        LinearLayout.LayoutParams lpName = new LinearLayout.LayoutParams(-1, -2);
        lpName.setMargins(0, dp(4), 0, dp(8));
        nameIn.setLayoutParams(lpName);
        layout.addView(nameIn);

        final Map<String, UniversalCatalogueManager.TemplateSuggestion> hitLookup = new HashMap<>();
        List<String> allSuggestions = getProductSuggestions();
        ArrayAdapter<String> autoAdapter = new ArrayAdapter<String>(this, android.R.layout.simple_dropdown_item_1line, allSuggestions) {
            @Override
            public Filter getFilter() {
                return new Filter() {
                    @Override
                    protected FilterResults performFiltering(CharSequence constraint) {
                        FilterResults results = new FilterResults();
                        if (constraint == null || constraint.length() < 2) {
                            results.values = Collections.emptyList();
                            results.count = 0;
                            return results;
                        }
                        String query = constraint.toString().toLowerCase().trim();
                        String btId = store.getSetting("business_type_id", "");
                        String catCode = store.getSetting("business_category_id", "");
                        String modsCsv = store.getSetting("enabled_modules", "");
                        Set<String> modSet = modsCsv.isEmpty() ? Collections.emptySet() : new HashSet<>(Arrays.asList(modsCsv.split(",")));

                        List<UniversalCatalogueManager.TemplateSuggestion> dbHits =
                                UniversalCatalogueManager.searchAutocomplete(store, query, btId, catCode, modSet, 18);

                        List<String> matches = new ArrayList<>();
                        hitLookup.clear();
                        for (UniversalCatalogueManager.TemplateSuggestion ts : dbHits) {
                            String label = ts.displayLabel();
                            matches.add(label);
                            hitLookup.put(label, ts);
                        }
                        for (String item : allSuggestions) {
                            if (item.toLowerCase().contains(query) && !hitLookup.containsKey(item)) {
                                matches.add(item);
                            }
                        }
                        results.values = matches;
                        results.count = matches.size();
                        return results;
                    }

                    @Override
                    protected void publishResults(CharSequence constraint, FilterResults results) {
                        if (results != null && results.count > 0) {
                            clear();
                            addAll((List<String>) results.values);
                            notifyDataSetChanged();
                        } else {
                            notifyDataSetInvalidated();
                        }
                    }
                };
            }
        };
        nameIn.setAdapter(autoAdapter);

        TextView duplicateAlert = new TextView(this);
        duplicateAlert.setVisibility(View.GONE);
        duplicateAlert.setTextSize(12);
        duplicateAlert.setTypeface(Typeface.DEFAULT_BOLD);
        duplicateAlert.setTextColor(0xffb45309);
        duplicateAlert.setPadding(dp(8), dp(8), dp(8), dp(8));
        duplicateAlert.setBackground(drawable(0xfffffbe2, dp(6)));
        layout.addView(duplicateAlert);

        EditText variantIn = field(layout, "Variant (e.g. 1m, Type-C, 20W, 500g)", 1);

        String mode = store.getSetting("business_mode", "TECH").toUpperCase();
        boolean allowGrams = mode.contains("GENERAL") || mode.contains("BAKERY");

        LinearLayout variantChips = new LinearLayout(this);
        variantChips.setOrientation(LinearLayout.HORIZONTAL);
        variantChips.setPadding(0, 0, 0, dp(6));
        layout.addView(variantChips);

        Runnable updateDynamicVariantChips = () -> {
            variantChips.removeAllViews();
            String typedName = nameIn.getText().toString().trim().toLowerCase();
            List<String> dynamicChips = new ArrayList<>();

            if (!typedName.isEmpty()) {
                try (Cursor c = store.getReadableDatabase().rawQuery(
                        "SELECT DISTINCT variant_name FROM products WHERE name LIKE ? AND variant_name IS NOT NULL AND variant_name != ''",
                        new String[]{"%" + typedName + "%"})) {
                    while (c.moveToNext()) {
                        String v = c.getString(0);
                        if (v != null && !v.trim().isEmpty() && !dynamicChips.contains(v.trim())) {
                            dynamicChips.add(v.trim());
                        }
                    }
                } catch (Exception ignored) {}
            }

            if (typedName.contains("charger") || typedName.contains("adapter")) {
                Collections.addAll(dynamicChips, "20W PD", "33W Fast", "65W GaN", "Dual Port", "18W QC");
            } else if (typedName.contains("cable") || typedName.contains("lead")) {
                Collections.addAll(dynamicChips, "Type-C", "Micro USB", "iPhone", "1m", "2m");
            } else if (typedName.contains("earbud") || typedName.contains("handsfree") || typedName.contains("headphone") || typedName.contains("speaker")) {
                Collections.addAll(dynamicChips, "Wireless TWS", "Heavy Bass", "3.5mm Jack", "10W Portable");
            } else if (typedName.contains("glass") || typedName.contains("cover") || typedName.contains("protector")) {
                Collections.addAll(dynamicChips, "9D Curved", "Privacy Glass", "Matte Finish", "Silicon Soft");
            } else if (typedName.contains("book") || typedName.contains("register") || typedName.contains("pen")) {
                Collections.addAll(dynamicChips, "Hardcover", "Paperback", "A4 Size", "Pack of 10");
            } else if (typedName.contains("milk") || typedName.contains("oil") || typedName.contains("tea") || typedName.contains("ghee") || typedName.contains("rice") || typedName.contains("sugar")) {
                Collections.addAll(dynamicChips, "1 Litre", "1kg", "500g", "250g", "Family Pack");
            } else if (typedName.contains("tab") || typedName.contains("syrup") || typedName.contains("capsule")) {
                Collections.addAll(dynamicChips, "10 Tablets", "Syrup 120ml", "100mg", "Strip");
            } else {
                if (mode.contains("TECH") || mode.contains("MOBILE")) {
                    Collections.addAll(dynamicChips, "Standard", "Type-C", "20W", "Black", "White");
                } else if (mode.contains("MEDICAL")) {
                    Collections.addAll(dynamicChips, "10 Tablets", "Syrup 120ml", "Strip");
                } else if (mode.contains("GARMENT")) {
                    Collections.addAll(dynamicChips, "Small (S)", "Medium (M)", "Large (L)", "XL");
                } else {
                    Collections.addAll(dynamicChips, "1kg", "500g", "1L", "Pack");
                }
            }

            int chipCount = 0;
            for (String chipText : dynamicChips) {
                if (chipCount >= 5) break;
                chipCount++;
                Button chipBtn = createSmallButton(chipText, DEEP_BLUE, () -> {
                    String cur = variantIn.getText().toString().trim();
                    if (cur.isEmpty()) variantIn.setText(chipText);
                    else if (!cur.contains(chipText)) variantIn.setText(cur + " " + chipText);
                });
                variantChips.addView(chipBtn);
            }
        };

        updateDynamicVariantChips.run();

        EditText skuIn = field(layout, "SKU / Barcode / QR ID", 1);
        EditText priceIn = field(layout, "Sale Price (Rs)", 8194);
        EditText costIn = field(layout, "Cost Price (Rs)", 8194);
        EditText qtyIn = field(layout, "Initial Stock Quantity", 2);

        RadioButton pcsRadio = new RadioButton(this); pcsRadio.setText("Pieces (Pcs)"); pcsRadio.setChecked(true);
        RadioButton gramsRadio = new RadioButton(this); gramsRadio.setText("Weighed (Grams)");
        RadioGroup basisGroup = new RadioGroup(this);
        basisGroup.addView(pcsRadio); basisGroup.addView(gramsRadio);
        if (allowGrams) {
            layout.addView(basisGroup);
        }

        Runnable checkExisting = () -> {
            String typedName = nameIn.getText().toString().trim();
            if (typedName.length() >= 2 && productId == null) {
                try (Cursor c = store.searchProducts(typedName, null, false)) {
                    if (c != null && c.moveToFirst()) {
                        long existingId = c.getLong(0);
                        String exName = c.getString(1);
                        int exStock = c.getInt(6);
                        duplicateAlert.setText("⚠️ '" + exName + "' pehle se majood hai (Stock: " + exStock + ")!\nTap yahan karein stock add karne ke liye.");
                        duplicateAlert.setVisibility(View.VISIBLE);
                        duplicateAlert.setOnClickListener(v -> {
                            toast("Is product mein stock add kar rahe hain...");
                            restock(existingId, exName, allowGrams ? "g" : "pcs");
                        });
                        return;
                    }
                }
            }
            duplicateAlert.setVisibility(View.GONE);
        };

        nameIn.setOnItemClickListener((parent, view, position, id) -> {
            String selected = (String) parent.getItemAtPosition(position);
            if (selected != null) {
                UniversalCatalogueManager.TemplateSuggestion ts = hitLookup.get(selected);
                if (ts != null) {
                    nameIn.setText(ts.name, false);
                    if (ts.variantName != null && !ts.variantName.isEmpty()) variantIn.setText(ts.variantName);
                    if (ts.suggestedPricePaisa > 0) priceIn.setText(String.valueOf(ts.suggestedPricePaisa / 100.0));
                    if (ts.suggestedCostPaisa > 0) costIn.setText(String.valueOf(ts.suggestedCostPaisa / 100.0));
                }
                checkExisting.run();
                updateDynamicVariantChips.run();
            }
        });

        nameIn.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {
                checkExisting.run();
                updateDynamicVariantChips.run();
            }
            @Override public void afterTextChanged(Editable s) {}
        });

        if (productId != null) {
            try (Cursor c = store.searchProducts("", null, false)) {
                while (c.moveToNext()) {
                    if (c.getLong(0) == productId) {
                        nameIn.setText(c.getString(1));
                        variantIn.setText(c.getString(2));
                        skuIn.setText(c.getString(3));
                        priceIn.setText(String.valueOf(c.getLong(4) / 100.0));
                        costIn.setText(String.valueOf(c.getLong(5) / 100.0));
                        qtyIn.setText(String.valueOf(c.getInt(6)));
                        if (c.getInt(7) == 1000) gramsRadio.setChecked(true);
                        break;
                    }
                }
            }
        }

        new AlertDialog.Builder(this)
                .setTitle(productId == null ? "Add First Product" : "Edit Product")
                .setView(layout)
                .setPositiveButton("Save Product", (d, w) -> {
                    String name = nameIn.getText().toString().trim();
                    if (name.isEmpty()) { toast("Product name required."); return; }

                    long price = Amounts.parse(priceIn.getText().toString());
                    long cost = Amounts.parse(costIn.getText().toString());
                    int qty = 0;
                    try { qty = Integer.parseInt(qtyIn.getText().toString().trim()); } catch (Exception ignored) {}
                    int basis = (allowGrams && gramsRadio.isChecked()) ? 1000 : 1;

                    String sku = skuIn.getText().toString().trim();
                    if (sku.isEmpty()) {
                        sku = "SKU-" + (System.currentTimeMillis() % 10000000);
                    }

                    long savedId;
                    if (productId == null) {
                        savedId = store.addProduct(name, variantIn.getText().toString().trim(),
                                sku, selectedCategoryId, price, cost, qty, basis);
                    } else {
                        savedId = productId;
                        store.updateProduct(productId, name, variantIn.getText().toString().trim(),
                                sku, selectedCategoryId, price, cost, qty, basis);
                    }

                    store.getOrCreateProductQrCode(savedId);
                    toast("Product saved with unique SKU & QR Code!");
                    home();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void productOptions(long id, String name, String unit) {
        String[] options = new String[]{
            "Restock Quantity",
            "Edit Product Details",
            "📱 Generate & View Product QR",
            "🏷️ Print Product Label Sticker",
            "⚙️ Tech & Accessories Specs"
        };

        new AlertDialog.Builder(this)
                .setTitle("Manage " + name)
                .setItems(options, (d, w) -> {
                    if (w == 0) restock(id, name, unit);
                    else if (w == 1) productDialog(id);
                    else if (w == 2) showProductQrDialog(id, name);
                    else if (w == 3) showProductQrDialog(id, name);
                    else if (w == 4) showTechAttributesDialog(id, name);
                })
                .show();
    }

    private void showProductQrDialog(long productId, String name) {
        String qrCode = store.getOrCreateProductQrCode(productId);
        String resolvedSku = qrCode;
        long resolvedPrice = 0L;
        try (Cursor c = store.getProductByQrCodeOrBarcode(qrCode)) {
            if (c != null && c.moveToFirst()) {
                String sku = c.getString(3);
                if (sku != null && !sku.trim().isEmpty()) resolvedSku = sku.trim();
                resolvedPrice = c.getLong(4);
            }
        } catch (Exception ignored) {}

        final String finalSku = resolvedSku;
        final long finalPrice = resolvedPrice;

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER_HORIZONTAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        TextView titleTv = new TextView(this);
        titleTv.setText(name + " • Rs. " + (finalPrice / 100) + "\nSKU: " + finalSku);
        titleTv.setTypeface(Typeface.MONOSPACE);
        titleTv.setTextSize(13);
        titleTv.setGravity(Gravity.CENTER);
        titleTv.setTextColor(DEEP_BLUE);
        titleTv.setPadding(0, 0, 0, dp(10));
        layout.addView(titleTv);

        android.graphics.Bitmap qrBmp = IdentifierEngine.generateQrBitmap(qrCode, 340);
        if (qrBmp != null) {
            ImageView qrImg = new ImageView(this);
            qrImg.setImageBitmap(qrBmp);
            qrImg.setLayoutParams(new LinearLayout.LayoutParams(dp(170), dp(170)));
            layout.addView(qrImg);
        }

        android.graphics.Bitmap barBmp = IdentifierEngine.generateCode128Bitmap(finalSku, 420, 100);
        if (barBmp != null) {
            ImageView barImg = new ImageView(this);
            barImg.setImageBitmap(barBmp);
            LinearLayout.LayoutParams lpBar = new LinearLayout.LayoutParams(dp(220), dp(54));
            lpBar.setMargins(0, dp(8), 0, dp(6));
            layout.addView(barImg, lpBar);
        }

        TextView payloadTv = new TextView(this);
        payloadTv.setText("Permanent QR ID: " + qrCode);
        payloadTv.setTextSize(10);
        payloadTv.setTypeface(Typeface.MONOSPACE);
        payloadTv.setTextColor(TEXT_MUTED);
        layout.addView(payloadTv);

        new AlertDialog.Builder(this)
                .setTitle("QR & Barcode Sticker — " + name)
                .setView(layout)
                .setPositiveButton("Print Thermal Label", (d, w) -> {
                    String labelText = shop + "\n" + name + " | Rs. " + (finalPrice / 100) + "\nSKU: " + finalSku + "\nQR: " + qrCode;
                    pendingReceipt = labelText;
                    selectPrinter("58mm");
                })
                .setNeutralButton("Export Label PDF (10x)", (d, w) -> {
                    try {
                        List<LabelPrintManager.LabelItem> items = Collections.singletonList(
                                new LabelPrintManager.LabelItem(name, finalSku, qrCode, finalPrice, 10));
                        java.io.File pdf = LabelPrintManager.generateA4StickerSheetPdf(this, shop, items);
                        LabelPrintManager.shareLabelPdf(this, pdf);
                    } catch (Exception ex) {
                        toast("Label PDF error: " + ex.getMessage());
                    }
                })
                .setNegativeButton("Close", null)
                .show();
    }

    private void showTechAttributesDialog(long productId, String name) {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        ScrollView scroll = new ScrollView(this);
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(content);

        EditText connIn = field(content, "Connector Type (e.g. Type-C, Lightning, Micro USB)", 1);
        EditText wattIn = field(content, "Wattage (e.g. 20W, 65W PD, 100W)", 1);
        EditText lenIn = field(content, "Length / Cable Specs (e.g. 1m, 2m, Braided)", 1);
        EditText compIn = field(content, "Compatibility (e.g. iPhone 15, Samsung S24)", 1);
        EditText warrIn = field(content, "Warranty Period (e.g. 6 Months, 1 Year)", 1);
        EditText serialIn = field(content, "Serial Number / Tracked Stock ID (Optional)", 1);

        layout.addView(scroll, new LinearLayout.LayoutParams(-1, dp(320)));

        new AlertDialog.Builder(this)
                .setTitle("Tech & Accessories Specs — " + name)
                .setView(layout)
                .setPositiveButton("Save Specs", (d, w) -> {
                    store.updateTechAttributes(productId,
                            connIn.getText().toString(),
                            wattIn.getText().toString(),
                            lenIn.getText().toString(),
                            compIn.getText().toString(),
                            warrIn.getText().toString(),
                            serialIn.getText().toString());
                    toast("Tech specifications updated.");
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void restock(long id, String name, String unit) {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        EditText qtyIn = field(layout, "Add Stock Quantity (" + unit + ")", 2);

        new AlertDialog.Builder(this)
                .setTitle("Restock " + name)
                .setView(layout)
                .setPositiveButton("Add Stock", (d, w) -> {
                    try {
                        int addQty = Integer.parseInt(qtyIn.getText().toString().trim());
                        store.addProduct(name, "", "", null, 0, 0, addQty, 1);
                        toast("Added " + addQty + unit + " stock.");
                        stock();
                    } catch (Exception e) {
                        toast("Invalid quantity.");
                    }
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void scanBarcode() {
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.CAMERA}, PERM_CAM);
            return;
        }

        try {
            Intent intent = new Intent("com.google.zxing.client.android.SCAN");
            intent.putExtra("SCAN_MODE", "PRODUCT_MODE");
            startActivityForResult(intent, 1001);
        } catch (Exception e) {
            showBarcodeDialog();
        }
    }

    private void showBarcodeDialog() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        EditText barcodeIn = field(layout, "Scan / Enter Barcode String", 1);

        new AlertDialog.Builder(this)
                .setTitle("Barcode Reader Fallback")
                .setView(layout)
                .setPositiveButton("Lookup Code", (d, w) -> {
                    String code = barcodeIn.getText().toString().trim();
                    handleBarcodeResult(code);
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void holdCurrentCartDialog() {
        if (cart.isEmpty()) { toast("Cart is empty."); return; }

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        EditText nameIn = field(layout, "Hold Name / Note (e.g. Table 4)", 1);

        new AlertDialog.Builder(this)
                .setTitle("Hold Cart")
                .setView(layout)
                .setPositiveButton("Save Hold", (d, w) -> {
                    String note = nameIn.getText().toString().trim();
                    String checkoutId = String.valueOf(System.currentTimeMillis());
                    long draftId = store.saveDraft(null, note.isEmpty() ? "Held Cart" : note, checkoutId, cart);
                    clearActiveCartState();
                    toast("Cart held as draft #" + draftId);
                    sale();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void showRomanUrduProposalDialog() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        EditText input = field(layout, "✨ e.g. 'aaj ki sale kitni hai', 'stock kitna hai'", 1);

        LinearLayout quickChips = new LinearLayout(this);
        quickChips.setOrientation(LinearLayout.HORIZONTAL);
        Button c1 = createSmallButton("📊 Aaj ki Sale?", DEEP_BLUE, () -> { input.setText("aaj ki sale kitni hai"); });
        Button c2 = createSmallButton("📦 Stock Check", WARNING_AMBER, () -> { input.setText("stock kitna hai"); });
        Button c3 = createSmallButton("👥 Udhaar List", ERROR_RED, () -> { input.setText("udhaar kiska hai"); });
        quickChips.addView(c1); quickChips.addView(c2); quickChips.addView(c3);
        layout.addView(quickChips);

        secondaryButton(layout, "🎙️ Voice Input (Roman Urdu / Urdu / EN)", () -> {
            try {
                Intent speechIntent = new Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                speechIntent.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                        android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                speechIntent.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, "ur-PK");
                speechIntent.putExtra(android.speech.RecognizerIntent.EXTRA_PROMPT, "Speak item, expense, or query...");
                startActivityForResult(speechIntent, 3003);
            } catch (Exception e) {
                toast("Offline mode / speech engine unavailable — type command above.");
            }
        });

        new AlertDialog.Builder(this)
                .setTitle("AI Sales Assistant (Roman Urdu / Voice)")
                .setView(layout)
                .setPositiveButton("Analyze Command", (d, w) -> {
                    String text = input.getText().toString().trim();
                    if (!text.isEmpty()) processRomanUrduProposal(text);
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void showPhotoProposalDialog() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        EditText nameInput = field(layout, "Product Name or Keyword", 1);
        EditText priceInput = field(layout, "Optional Override Price (Rs)", 8194);
        EditText qtyInput = field(layout, "Quantity (default 1)", 2);
        secondaryButton(layout, "📷 Pick / Capture Product Photo", () -> {
            Intent pickIntent = new Intent(Intent.ACTION_GET_CONTENT);
            pickIntent.setType("image/*");
            startActivityForResult(Intent.createChooser(pickIntent, "Select Product Photo"), 3004);
        });

        new AlertDialog.Builder(this)
                .setTitle("Photo / Visual Candidate Match")
                .setView(layout)
                .setPositiveButton("Find Candidates", (d, w) -> {
                    String name = nameInput.getText().toString().trim();
                    String priceStr = priceInput.getText().toString().trim();
                    int qty = 1;
                    try {
                        String qs = qtyInput.getText().toString().trim();
                        if (!qs.isEmpty()) qty = Math.max(1, Integer.parseInt(qs));
                    } catch (Exception ignored) {}
                    if (name.isEmpty()) { toast("Enter a product keyword or pick a photo."); return; }

                    List<Long> candidateIds = new ArrayList<>();
                    List<String> candidateLabels = new ArrayList<>();
                    try (Cursor c = store.searchProducts(name, null, false)) {
                        while (c != null && c.moveToNext() && candidateIds.size() < 8) {
                            long pId = c.getLong(0);
                            String pName = c.getString(1);
                            String variant = c.getString(2);
                            long pPrice = c.getLong(4);
                            int stock = c.getInt(6);
                            candidateIds.add(pId);
                            candidateLabels.add(pName + (variant != null && !variant.isEmpty() ? " (" + variant + ")" : "")
                                    + " — " + Amounts.display(pPrice) + " [Stock: " + stock + "]");
                        }
                    }
                    if (candidateIds.isEmpty()) {
                        toast("No product found matching '" + name + "'");
                        return;
                    }
                    final int finalQty = qty;
                    new AlertDialog.Builder(this)
                            .setTitle("Select & Confirm Product (" + candidateIds.size() + " matches)")
                            .setItems(candidateLabels.toArray(new String[0]), (dlg, idx) -> {
                                long chosenId = candidateIds.get(idx);
                                cart.put(chosenId, cart.getOrDefault(chosenId, 0) + finalQty);
                                if (!priceStr.isEmpty()) activePriceSnapshots.put(chosenId, Amounts.parse(priceStr));
                                saveActiveCartState();
                                sale();
                                toast("Confirmed & added to cart.");
                            })
                            .setNegativeButton("Cancel", null)
                            .show();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void processRomanUrduProposal(String phrase) {
        RomanUrduParser.AssistantCommand cmd = RomanUrduParser.parseCommand(phrase);
        if (cmd.intent == RomanUrduParser.IntentType.STOCK_QUERY) {
            int totalItems = 0;
            int lowStock = 0;
            try (Cursor c = store.getReadableDatabase().rawQuery("SELECT qty FROM products WHERE is_archived=0", null)) {
                while (c.moveToNext()) {
                    totalItems++;
                    if (c.getInt(0) <= 5) lowStock++;
                }
            }
            new AlertDialog.Builder(this)
                    .setTitle("📦 Live Stock Summary")
                    .setMessage("Active Products: " + totalItems + "\nLow Stock (<=5): " + lowStock)
                    .setPositiveButton("Open Stock", (d, w) -> stock())
                    .setNegativeButton("Close", null)
                    .show();
            return;
        }
        if (cmd.intent == RomanUrduParser.IntentType.PROFIT_QUERY) {
            HisaabReport r = new HisaabReport();
            r.calculate(store);
            new AlertDialog.Builder(this)
                    .setTitle("📈 Hisaab & Profit Summary")
                    .setMessage("Net Sales: " + Amounts.display(r.getNetMerchandiseSales()) +
                            "\nGross Profit: " + Amounts.display(r.getGrossProfit()) +
                            "\nExpenses: " + Amounts.display(r.expenses) +
                            "\nNet Profit: " + Amounts.display(r.getNetProfit()))
                    .setPositiveButton("OK", null)
                    .show();
            return;
        }
        if (cmd.intent == RomanUrduParser.IntentType.EXPENSE) {
            new AlertDialog.Builder(this)
                    .setTitle("Confirm Expense Entry")
                    .setMessage("Record expense of " + Amounts.display(cmd.amountPaisa) + " (" + cmd.itemKeyword + ")?")
                    .setPositiveButton("Confirm Expense", (d, w) -> {
                        store.addExpense(cmd.amountPaisa, "AI Assistant", cmd.itemKeyword, isOwner ? "Owner" : "Cashier");
                        toast("Expense recorded: " + Amounts.display(cmd.amountPaisa));
                    })
                    .setNegativeButton("Cancel", null)
                    .show();
            return;
        }
        if (cmd.intent == RomanUrduParser.IntentType.UDHAAR) {
            new AlertDialog.Builder(this)
                    .setTitle("Confirm Udhaar Sale / Entry")
                    .setMessage("Customer: " + cmd.partyName + "\nAmount: " + Amounts.display(cmd.amountPaisa) +
                            "\n\nOpen Udhaar & Customers to confirm customer account?")
                    .setPositiveButton("OK", (d, w) -> showUdhaarDialog())
                    .setNegativeButton("Cancel", null)
                    .show();
            return;
        }

        List<RomanUrduParser.ProposalLine> proposals = cmd.items;
        if (proposals == null || proposals.isEmpty()) {
            toast("Could not extract items from phrase.");
            return;
        }

        StringBuilder summary = new StringBuilder();
        for (RomanUrduParser.ProposalLine line : proposals) {
            summary.append("• ").append(line.searchTerm).append(" x ").append(line.quantity).append("\n");
        }
        if (cmd.amountPaisa > 0) {
            summary.append("Proposed Amount: ").append(Amounts.display(cmd.amountPaisa)).append("\n");
        }

        new AlertDialog.Builder(this)
                .setTitle("Confirm Proposed Items")
                .setMessage("Generated from command:\n" + summary)
                .setPositiveButton("Apply to Cart", (d, w) -> {
                    int matched = 0;
                    for (RomanUrduParser.ProposalLine line : proposals) {
                        try (Cursor c = store.searchProducts(line.searchTerm, null, false)) {
                            if (c != null && c.moveToFirst()) {
                                long pid = c.getLong(0);
                                cart.put(pid, cart.getOrDefault(pid, 0) + line.quantity);
                                if (cmd.amountPaisa > 0 && proposals.size() == 1) {
                                    activePriceSnapshots.put(pid, cmd.amountPaisa);
                                }
                                matched++;
                            }
                        }
                    }
                    if (matched == 0) {
                        toast("No matching catalog items found. Please add manually.");
                        return;
                    }
                    saveActiveCartState();
                    sale();
                    toast("Proposal applied to cart (" + matched + " item(s)).");
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void showHeldDraftsDialog() {
        try (Cursor c = store.getDrafts()) {
            if (c.getCount() == 0) {
                toast("No held drafts found.");
                return;
            }

            List<Long> draftIds = new ArrayList<>();
            List<String> labels = new ArrayList<>();
            while (c.moveToNext()) {
                long id = c.getLong(0);
                String note = c.getString(1);
                long created = c.getLong(2);
                draftIds.add(id);
                labels.add("#" + id + " · " + note + " (" + new Date(created).toString().substring(11, 16) + ")");
            }

            new AlertDialog.Builder(this)
                    .setTitle("Resume Held Draft Cart")
                    .setItems(labels.toArray(new String[0]), (d, w) -> resumeDraft(draftIds.get(w)))
                    .show();
        }
    }

    private void resumeDraft(long draftId) {
        Store.DraftInfo info = store.loadDraft(draftId);
        if (info != null && info.items != null) {
            cart.clear();
            cart.putAll(info.items);
            activeDraftId = String.valueOf(draftId);
            saveActiveCartState();
            sale();
            toast("Resumed draft #" + draftId);
        }
    }

    private void checkoutDialog(long total) {
        if (cart.isEmpty()) { toast("Cart is empty!"); return; }

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        final long taxAmount = total * 17 / 100;
        final long totalWithTax = total + taxAmount;

        TextView totalTv = new TextView(this);
        totalTv.setText("Subtotal: " + Amounts.display(total));
        totalTv.setTextSize(16);
        totalTv.setTextColor(TEXT_MUTED);
        layout.addView(totalTv);

        CheckBox cbTax = new CheckBox(this);
        cbTax.setText("⭐ Include 17% Sales Tax (GST) [+ " + Amounts.display(taxAmount) + "]");
        layout.addView(cbTax);

        TextView payableTv = new TextView(this);
        payableTv.setText("Total Payable: " + Amounts.display(total));
        payableTv.setTextSize(20);
        payableTv.setTypeface(Typeface.DEFAULT_BOLD);
        payableTv.setTextColor(DEEP_BLUE);
        layout.addView(payableTv);

        TextView loyaltyTv = new TextView(this);
        loyaltyTv.setText("⭐ Customer will earn ~" + (total / 1000) + " Loyalty Reward Points on this sale.");
        loyaltyTv.setTextSize(12);
        loyaltyTv.setTextColor(INFO_PURPLE);
        loyaltyTv.setPadding(0, dp(2), 0, dp(6));
        layout.addView(loyaltyTv);

        cbTax.setOnCheckedChangeListener((v, checked) -> {
            long finalVal = checked ? totalWithTax : total;
            payableTv.setText("Total Payable: " + Amounts.display(finalVal));
        });

        TextView methodLabel = new TextView(this);
        methodLabel.setText("\nPayment Method:");
        methodLabel.setTypeface(Typeface.DEFAULT_BOLD);
        methodLabel.setTextColor(TEXT_PRIMARY);
        layout.addView(methodLabel);

        RadioGroup methodGroup = new RadioGroup(this);
        methodGroup.setOrientation(RadioGroup.HORIZONTAL);

        RadioButton rbCash = new RadioButton(this);
        rbCash.setText("💵 Cash");
        rbCash.setChecked(true);

        RadioButton rbUdhaar = new RadioButton(this);
        rbUdhaar.setText("👥 Udhaar");

        RadioButton rbWallet = new RadioButton(this);
        rbWallet.setText("📱 Wallet/Card");

        methodGroup.addView(rbCash);
        methodGroup.addView(rbUdhaar);
        methodGroup.addView(rbWallet);
        layout.addView(methodGroup);

        LinearLayout dynamicFields = new LinearLayout(this);
        dynamicFields.setOrientation(LinearLayout.VERTICAL);
        layout.addView(dynamicFields);

        EditText cashInput = field(dynamicFields, "Cash Tender (Rs)", 8194);
        cashInput.setText(String.valueOf(total / 100.0));

        TextView changeTv = new TextView(this);
        changeTv.setText("Change to return: Rs. 0.00");
        changeTv.setTextSize(13);
        changeTv.setTextColor(SUCCESS_GREEN);
        changeTv.setTypeface(Typeface.DEFAULT_BOLD);
        changeTv.setPadding(0, dp(2), 0, dp(8));
        dynamicFields.addView(changeTv);

        EditText customerInput = field(dynamicFields, "Customer Name (Required for Udhaar)", 1);
        customerInput.setVisibility(View.GONE);

        EditText phoneInput = field(dynamicFields, "Customer Phone (Optional)", 3);
        phoneInput.setVisibility(View.GONE);

        EditText refInput = field(dynamicFields, "Transaction Reference / Txn ID", 1);
        refInput.setVisibility(View.GONE);

        Runnable updateChange = () -> {
            try {
                long currentPayable = cbTax.isChecked() ? totalWithTax : total;
                long tendered = Amounts.parse(cashInput.getText().toString());
                if (tendered >= currentPayable) {
                    long change = tendered - currentPayable;
                    changeTv.setText("Change to return: " + Amounts.display(change));
                    changeTv.setTextColor(SUCCESS_GREEN);
                } else {
                    long needed = currentPayable - tendered;
                    changeTv.setText("Short cash: " + Amounts.display(needed));
                    changeTv.setTextColor(ERROR_RED);
                }
            } catch (Exception ignored) {
                changeTv.setText("Change to return: Rs. 0.00");
            }
        };

        cashInput.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) { updateChange.run(); }
            @Override public void afterTextChanged(Editable s) {}
        });

        cbTax.setOnCheckedChangeListener((v, checked) -> {
            long finalVal = checked ? totalWithTax : total;
            payableTv.setText("Total Payable: " + Amounts.display(finalVal));
            cashInput.setText(String.valueOf(finalVal / 100.0));
            updateChange.run();
        });

        methodGroup.setOnCheckedChangeListener((group, checkedId) -> {
            if (checkedId == rbCash.getId()) {
                cashInput.setVisibility(View.VISIBLE);
                changeTv.setVisibility(View.VISIBLE);
                customerInput.setVisibility(View.GONE);
                phoneInput.setVisibility(View.GONE);
                refInput.setVisibility(View.GONE);
            } else if (checkedId == rbUdhaar.getId()) {
                cashInput.setVisibility(View.GONE);
                changeTv.setVisibility(View.GONE);
                customerInput.setVisibility(View.VISIBLE);
                phoneInput.setVisibility(View.VISIBLE);
                refInput.setVisibility(View.GONE);
            } else if (checkedId == rbWallet.getId()) {
                cashInput.setVisibility(View.GONE);
                changeTv.setVisibility(View.GONE);
                customerInput.setVisibility(View.GONE);
                phoneInput.setVisibility(View.GONE);
                refInput.setVisibility(View.VISIBLE);
            }
        });

        updateChange.run();

        new AlertDialog.Builder(this)
                .setTitle("Confirm Checkout")
                .setView(layout)
                .setPositiveButton("Complete Sale", (d, w) -> {
                    final long finalPayable = cbTax.isChecked() ? totalWithTax : total;
                    List<Tender> tenders = new ArrayList<>();
                    if (rbCash.isChecked()) {
                        long cashTender = Amounts.parse(cashInput.getText().toString());
                        long cashRec = Math.max(cashTender, finalPayable);
                        tenders.add(Tender.cash(finalPayable, cashRec));
                    } else if (rbUdhaar.isChecked()) {
                        String custName = customerInput.getText().toString().trim();
                        String phone = phoneInput.getText().toString().trim();
                        if (custName.isEmpty()) { toast("Customer name is required for Udhaar sales."); return; }
                        tenders.add(Tender.udhaar(finalPayable, custName, phone));
                    } else if (rbWallet.isChecked()) {
                        String ref = refInput.getText().toString().trim();
                        tenders.add(Tender.easyPaisa(finalPayable, ref));
                    }

                    String checkoutAttemptId = String.valueOf(System.currentTimeMillis());
                    getPreferences(MODE_PRIVATE).edit().putString("active_checkout_id", checkoutAttemptId).apply();

                    try {
                        long draftIdToConsume = activeDraftId != null ? Long.parseLong(activeDraftId) : 0;
                        long saleId = store.save(shop, cart, checkoutAttemptId, tenders, draftIdToConsume > 0 ? draftIdToConsume : null);
                        getPreferences(MODE_PRIVATE).edit().remove("active_checkout_id").apply();
                        clearActiveCartState();
                        toast("Sale #" + saleId + " completed!");
                        receipt(saleId);
                    } catch (Exception e) {
                        toast("Error completing sale: " + e.getMessage());
                    }
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void quantity(long productId, String name, int available, int basis) {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        int current = cart.getOrDefault(productId, 0);
        EditText qtyIn = field(layout, "Quantity (" + (basis == 1000 ? "grams" : "pcs") + ")", 2);
        qtyIn.setText(String.valueOf(current > 0 ? current : 1));

        if (basis == 1000) {
            LinearLayout shortcuts = new LinearLayout(this);
            shortcuts.setOrientation(LinearLayout.HORIZONTAL);
            Button b250 = createSmallButton("250g", DEEP_BLUE, () -> qtyIn.setText("250"));
            Button b500 = createSmallButton("500g", DEEP_BLUE, () -> qtyIn.setText("500"));
            Button b1k = createSmallButton("1000g", DEEP_BLUE, () -> qtyIn.setText("1000"));
            shortcuts.addView(b250); shortcuts.addView(b500); shortcuts.addView(b1k);
            layout.addView(shortcuts);
        }

        new AlertDialog.Builder(this)
                .setTitle("Set Quantity for " + name)
                .setView(layout)
                .setPositiveButton("Update Cart", (d, w) -> {
                    try {
                        int q = Integer.parseInt(qtyIn.getText().toString().trim());
                        if (q > 0) cart.put(productId, q);
                        else cart.remove(productId);
                        saveActiveCartState();
                        sale();
                    } catch (Exception ignored) {}
                })
                .setNegativeButton("Remove", (d, w) -> {
                    cart.remove(productId);
                    saveActiveCartState();
                    sale();
                })
                .show();
    }

    private void receipts() {
        screen("Sales Receipts", "more");

        try (Cursor c = getSalesCursor()) {
            if (c.getCount() == 0) label("No receipts recorded.", 15);
            while (c.moveToNext()) {
                long id = c.getLong(0);
                long total = c.getLong(1);
                long created = c.getLong(2);

                LinearLayout rCard = card();
                TextView titleTv = new TextView(this);
                titleTv.setText("Sale #" + id + "  •  " + Amounts.display(total));
                titleTv.setTextSize(15);
                titleTv.setTypeface(Typeface.DEFAULT_BOLD);
                rCard.addView(titleTv);

                TextView dateTv = new TextView(this);
                dateTv.setText(new Date(created).toString());
                dateTv.setTextSize(12);
                dateTv.setTextColor(TEXT_MUTED);
                rCard.addView(dateTv);

                primaryButton(rCard, "View & Print Receipt", () -> receipt(id));
            }
        }
    }

    private void receipt(long saleId) {
        String text = getReceiptText(saleId);

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        TextView tv = new TextView(this);
        tv.setText(text);
        tv.setTypeface(Typeface.MONOSPACE);
        tv.setTextSize(12);
        tv.setTextColor(TEXT_PRIMARY);

        ScrollView sv = new ScrollView(this);
        sv.addView(tv);
        layout.addView(sv, new LinearLayout.LayoutParams(-1, dp(300)));

        new AlertDialog.Builder(this)
                .setTitle("Receipt #" + saleId)
                .setView(layout)
                .setPositiveButton("Print", (d, w) -> {
                    pendingReceipt = text;
                    selectPrinter("58mm");
                })
                .setNeutralButton("Share PDF", (d, w) -> ReceiptFormatter.shareReceipt(this, text, saleId))
                .setNegativeButton("Close", null)
                .show();
    }

    private void accounts() {
        if (!isOwner) { promptOwnerPin(this::accounts); return; }

        screen("Hisaab & Reports", "more");

        HisaabReport r = new HisaabReport();
        r.calculate(store);

        LinearLayout card1 = card();
        label("Today's Hisaab Breakdown", 16);

        addReportLine(card1, "Gross Merchandise Sales", Amounts.display(r.sales));
        addReportLine(card1, "Returns & Refunds", Amounts.display(r.refunds));
        addReportLine(card1, "Net Merchandise Sales", Amounts.display(r.getNetMerchandiseSales()));
        addReportLine(card1, "Cost of Goods Sold (COGS)", Amounts.display(r.getNetCost()));
        addReportLine(card1, "Gross Profit", Amounts.display(r.getGrossProfit()));
        addReportLine(card1, "Expenses", Amounts.display(r.expenses));
        addReportLine(card1, "Net Profit", Amounts.display(r.getNetProfit()));

        primaryButton(page, "+ Add Expense", this::showAddExpenseDialog);
        primaryButton(page, "+ Add Service Income", this::showAddIncomeDialog);
    }

    private void addReportLine(LinearLayout parent, String label, String val) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(0, dp(4), 0, dp(4));

        TextView lTv = new TextView(this);
        lTv.setText(label);
        lTv.setTextSize(13);
        lTv.setTextColor(TEXT_PRIMARY);
        lTv.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));
        row.addView(lTv);

        TextView vTv = new TextView(this);
        vTv.setText(val);
        vTv.setTextSize(13);
        vTv.setTypeface(Typeface.DEFAULT_BOLD);
        vTv.setTextColor(DEEP_BLUE);
        row.addView(vTv);

        parent.addView(row);
    }

    private void showAddExpenseDialog() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        EditText catIn = field(layout, "Expense Category (e.g. Rent, Tea)", 1);
        EditText amtIn = field(layout, "Amount (Rs)", 8194);

        new AlertDialog.Builder(this)
                .setTitle("Record Expense")
                .setView(layout)
                .setPositiveButton("Save Expense", (d, w) -> {
                    long amt = Amounts.parse(amtIn.getText().toString());
                    store.addExpense(amt, catIn.getText().toString().trim(), "Expense", "EXP-" + System.currentTimeMillis());
                    toast("Recorded expense " + Amounts.display(amt));
                    accounts();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void showAddIncomeDialog() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int p = dp(16);
        layout.setPadding(p, p, p, p);

        EditText catIn = field(layout, "Income Type (e.g. Commission)", 1);
        EditText amtIn = field(layout, "Amount (Rs)", 8194);

        new AlertDialog.Builder(this)
                .setTitle("Record Service Income")
                .setView(layout)
                .setPositiveButton("Save Income", (d, w) -> {
                    long amt = Amounts.parse(amtIn.getText().toString());
                    store.addServiceIncome(amt, catIn.getText().toString().trim(), "INC-" + System.currentTimeMillis());
                    toast("Recorded income " + Amounts.display(amt));
                    accounts();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void handleBarcodeResult(String code) {
        if (code == null || code.trim().isEmpty()) return;
        String clean = code.trim();
        if (!scanDebouncer.shouldAccept(clean, System.currentTimeMillis())) return;

        IdentifierEngine.ParsedScan parsed = IdentifierEngine.parseAndVerify(clean, store.getSetting("tenant_id", "LOCAL"));
        if (parsed.crossTenantBlocked) {
            toast(parsed.error);
            return;
        }
        try (Cursor c = store.getProductByQrCodeOrBarcode(clean)) {
            if (c != null && c.moveToFirst()) {
                long pid = c.getLong(0);
                String name = c.getString(1);
                cart.put(pid, cart.getOrDefault(pid, 0) + 1);
                saveActiveCartState();
                sale();
                toast("Scanned & added " + name);
                return;
            }
        }
        if (clean.startsWith("QR-BILL-") || clean.startsWith("http")) {
            toast("Scanned bill QR link: " + clean);
            return;
        }
        toast("Scanned code '" + clean + "' is unrecognized or unauthorized.");
    }

    private void print(BluetoothDevice device, String text) {
        if (checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT}, PERM_BT);
            return;
        }

        new Thread(() -> {
            try {
                UUID uuid = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
                BluetoothSocket socket = device.createRfcommSocketToServiceRecord(uuid);
                socket.connect();

                String profile = getPreferences(MODE_PRIVATE).getString("printer_profile", "58mm");
                byte[] payload = ReceiptFormatter.generateEscPos(text, profile);

                socket.getOutputStream().write(payload);
                socket.getOutputStream().flush();
                socket.close();

                runOnUiThread(() -> toast("Printed receipt successfully."));
            } catch (Exception e) {
                runOnUiThread(() -> toast("Print error: " + e.getMessage()));
            }
        }).start();
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            toast("Permission granted.");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == 1001 && resultCode == RESULT_OK && data != null) {
            String code = data.getStringExtra("SCAN_RESULT");
            handleBarcodeResult(code);
        } else if (requestCode == 2002 && resultCode == RESULT_OK && data != null && data.getData() != null) {
            try {
                android.net.Uri uri = data.getData();
                java.io.InputStream is = getContentResolver().openInputStream(uri);
                if (is != null) {
                    java.io.File logoFile = new java.io.File(getFilesDir(), "shop_logo.png");
                    java.io.FileOutputStream os = new java.io.FileOutputStream(logoFile);
                    byte[] buffer = new byte[4096];
                    int read;
                    while ((read = is.read(buffer)) != -1) {
                        os.write(buffer, 0, read);
                    }
                    os.flush();
                    os.close();
                    is.close();
                    store.setSetting("shop_logo_path", logoFile.getAbsolutePath());
                    toast("Shop brand logo updated successfully!");
                    home();
                }
            } catch (Exception e) {
                toast("Failed to save logo: " + e.getMessage());
            }
        } else if (requestCode == 3003 && resultCode == RESULT_OK && data != null) {
            ArrayList<String> spoken = data.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS);
            if (spoken != null && !spoken.isEmpty()) {
                processRomanUrduProposal(spoken.get(0));
            }
        } else if (requestCode == 3004 && resultCode == RESULT_OK && data != null && data.getData() != null) {
            toast("Photo attached. Enter keyword to review matching catalog candidates.");
            showPhotoProposalDialog();
        }
    }

    // --- Data Classes for Navigation Drawer ---

    private static class MenuGroup {
        String title;
        List<MenuItem> items = new ArrayList<>();

        MenuGroup(String title) {
            this.title = title;
        }

        void add(String label, String icon, Runnable action) {
            items.add(new MenuItem(label, icon, action));
        }
    }

    private static class MenuItem {
        String label;
        String icon;
        Runnable action;

        MenuItem(String label, String icon, Runnable action) {
            this.label = label;
            this.icon = icon;
            this.action = action;
        }
    }
}

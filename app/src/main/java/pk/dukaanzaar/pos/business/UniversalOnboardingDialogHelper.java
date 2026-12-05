package pk.dukaanzaar.pos.business;

import android.app.AlertDialog;
import android.content.Context;
import android.view.View;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import java.util.*;
import pk.dukaanzaar.pos.Store;
import pk.dukaanzaar.pos.catalogue.UniversalCatalogueManager;

/**
 * In-app Onboarding Wizard for 25 Main Business Categories x 175 Business Types + Multi-Modules.
 * Safe: changing business type or modules NEVER deletes existing products, sales, or Hisaab records.
 */
public final class UniversalOnboardingDialogHelper {

    private static final String[] ALL_MODULES = new String[]{
            "GROCERY", "TECHNOLOGY", "PHARMACY", "BAKERY", "RESTAURANT",
            "CLOTHING", "FRUIT_VEG", "JEWELLERY", "HARDWARE", "WHOLESALE",
            "DIGITAL_SERVICES", "REPAIR_SHOP", "SALON", "RENTAL", "CUSTOM_BUSINESS"
    };

    private UniversalOnboardingDialogHelper() {}

    public static void show(Context ctx, Store store, Runnable onSaved) {
        List<UniversalCatalogueManager.BusinessCategoryInfo> cats = UniversalCatalogueManager.loadCategories(ctx);
        if (cats.isEmpty()) return;

        ScrollView scroll = new ScrollView(ctx);
        LinearLayout root = new LinearLayout(ctx);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) (16 * ctx.getResources().getDisplayMetrics().density);
        root.setPadding(pad, pad, pad, pad);
        scroll.addView(root);

        TextView note = new TextView(ctx);
        note.setText("Switch Business Category, Business Type & extra modules safely without losing any products, sales, or Hisaab.");
        note.setTextSize(12);
        note.setPadding(0, 0, 0, pad / 2);
        root.addView(note);

        Spinner catSpin = new Spinner(ctx);
        List<String> catLabels = new ArrayList<>();
        String curCat = store.getSetting("business_category_id", "CAT-01");
        int catSel = 0;
        for (int i = 0; i < cats.size(); i++) {
            UniversalCatalogueManager.BusinessCategoryInfo c = cats.get(i);
            catLabels.add(c.icon + " " + c.code + " — " + c.name);
            if (c.code.equals(curCat)) catSel = i;
        }
        catSpin.setAdapter(new ArrayAdapter<>(ctx, android.R.layout.simple_spinner_dropdown_item, catLabels));
        catSpin.setSelection(catSel);
        root.addView(catSpin);

        Spinner typeSpin = new Spinner(ctx);
        root.addView(typeSpin);

        TextView modHdr = new TextView(ctx);
        modHdr.setText("\nEnabled Multi-Modules (e.g., EasyPaisa/JazzCash, Repair, Wholesale):");
        modHdr.setTextSize(12);
        root.addView(modHdr);

        String savedMods = store.getSetting("enabled_modules", "GROCERY");
        Set<String> activeModSet = new HashSet<>(Arrays.asList(savedMods.split(",")));
        Map<String, CheckBox> modBoxes = new LinkedHashMap<>();
        for (String m : ALL_MODULES) {
            CheckBox cb = new CheckBox(ctx);
            cb.setText(m);
            cb.setChecked(activeModSet.contains(m));
            modBoxes.put(m, cb);
            root.addView(cb);
        }

        final List<UniversalCatalogueManager.BusinessTypeInfo> currentTypes = new ArrayList<>();
        String curType = store.getSetting("business_type_id", "");

        catSpin.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int pos, long id) {
                currentTypes.clear();
                currentTypes.addAll(UniversalCatalogueManager.loadBusinessTypes(ctx, cats.get(pos).code));
                List<String> tNames = new ArrayList<>();
                int tSel = 0;
                for (int i = 0; i < currentTypes.size(); i++) {
                    tNames.add(currentTypes.get(i).name);
                    if (currentTypes.get(i).id.equals(curType)) tSel = i;
                }
                typeSpin.setAdapter(new ArrayAdapter<>(ctx, android.R.layout.simple_spinner_dropdown_item, tNames));
                if (!tNames.isEmpty()) typeSpin.setSelection(tSel);
            }
            @Override public void onNothingSelected(AdapterView<?> parent) {}
        });

        typeSpin.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int pos, long id) {
                if (pos >= 0 && pos < currentTypes.size()) {
                    UniversalCatalogueManager.BusinessTypeInfo bt = currentTypes.get(pos);
                    for (Map.Entry<String, CheckBox> e : modBoxes.entrySet()) {
                        if (bt.enabledModules.contains(e.getKey())) {
                            e.getValue().setChecked(true);
                        }
                    }
                }
            }
            @Override public void onNothingSelected(AdapterView<?> parent) {}
        });

        new AlertDialog.Builder(ctx)
                .setTitle("Universal Business Setup (25 × 175)")
                .setView(scroll)
                .setPositiveButton("Save & Keep All Data", (d, w) -> {
                    UniversalCatalogueManager.BusinessCategoryInfo chosenCat = cats.get(catSpin.getSelectedItemPosition());
                    store.setSetting("business_category_id", chosenCat.code);
                    int tIdx = typeSpin.getSelectedItemPosition();
                    if (tIdx >= 0 && tIdx < currentTypes.size()) {
                        UniversalCatalogueManager.BusinessTypeInfo bt = currentTypes.get(tIdx);
                        store.setSetting("business_type_id", bt.id);
                        store.setSetting("business_type_name", bt.name);
                        String legacyMode = bt.enabledModules.isEmpty() ? "GENERAL" : bt.enabledModules.get(0);
                        store.setSetting("business_mode", legacyMode);
                    }
                    StringBuilder modsCsv = new StringBuilder();
                    for (Map.Entry<String, CheckBox> e : modBoxes.entrySet()) {
                        if (e.getValue().isChecked()) {
                            if (modsCsv.length() > 0) modsCsv.append(',');
                            modsCsv.append(e.getKey());
                        }
                    }
                    store.setSetting("enabled_modules", modsCsv.toString());
                    if (onSaved != null) onSaved.run();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }
}

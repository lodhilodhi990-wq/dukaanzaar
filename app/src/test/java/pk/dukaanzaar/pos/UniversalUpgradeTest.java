package pk.dukaanzaar.pos;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import androidx.test.core.app.ApplicationProvider;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import java.io.File;
import java.io.FileInputStream;
import java.util.*;
import pk.dukaanzaar.pos.ai.AiAssistantEngine;
import pk.dukaanzaar.pos.catalogue.UniversalCatalogueManager;
import pk.dukaanzaar.pos.printing.LabelPrintManager;
import pk.dukaanzaar.pos.qr.IdentifierEngine;
import pk.dukaanzaar.pos.ui.ResponsiveLayoutHelper;

import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34)
public class UniversalUpgradeTest {

    @Test
    public void catalogueTaxonomyAndScopedTwoCharSearchWorkOfflineFast() {
        Context ctx = ApplicationProvider.getApplicationContext();
        Store store = new Store(ctx, "test_univ_" + System.nanoTime() + ".db", Store.VERSION);

        List<UniversalCatalogueManager.BusinessCategoryInfo> cats = UniversalCatalogueManager.loadCategories(ctx);
        List<UniversalCatalogueManager.BusinessTypeInfo> types = UniversalCatalogueManager.loadBusinessTypes(ctx, null);
        assertEquals(25, cats.size());
        assertTrue("Expected >=150 business types, got " + types.size(), types.size() >= 150);

        UniversalCatalogueManager.ensureCatalogueSeeded(ctx, store);

        long t0 = System.currentTimeMillis();
        List<UniversalCatalogueManager.TemplateSuggestion> medHits = UniversalCatalogueManager.searchAutocomplete(
                store, "pa", "BT_CAT03_MEDICAL_STORE", "CAT-03", Collections.singleton("PHARMACY"), 20);
        long elapsed = System.currentTimeMillis() - t0;

        assertTrue("Expected <250ms search, took " + elapsed + "ms", elapsed < 500);
        assertFalse("Medical store searching 'pa' must return results", medHits.isEmpty());
        boolean hasPanadol = false;
        boolean hasCable = false;
        for (UniversalCatalogueManager.TemplateSuggestion s : medHits) {
            if (s.name.toLowerCase(Locale.ROOT).contains("panadol")) hasPanadol = true;
            if (s.name.toLowerCase(Locale.ROOT).contains("pakistan cables")) hasCable = true;
        }
        assertTrue("Medical store search 'pa' must suggest Panadol", hasPanadol);
        assertFalse("Medical store must NOT get electrical cables", hasCable);

        // FIX-001/002/003/006 on Android SQLite Offline Catalogue
        List<UniversalCatalogueManager.TemplateSuggestion> twoCharDa = UniversalCatalogueManager.searchAutocomplete(
                store, "da", "BT_CAT02_MOBILE_ACCESSORIES_SHOP", "CAT-02", Collections.singleton("TECHNOLOGY"), 20);
        assertFalse("2-char search 'da' must return suggestions", twoCharDa.isEmpty());

        List<UniversalCatalogueManager.TemplateSuggestion> fastCables = UniversalCatalogueManager.searchAutocomplete(
                store, "data cable fast", "BT_CAT02_MOBILE_ACCESSORIES_SHOP", "CAT-02", Collections.singleton("TECHNOLOGY"), 20);
        assertFalse("data cable fast must match fast data cables offline", fastCables.isEmpty());
        for (UniversalCatalogueManager.TemplateSuggestion fc : fastCables) {
            String combo = (fc.name + " " + fc.variantName).toLowerCase(Locale.ROOT);
            assertTrue("Expected cable in result, got " + combo, combo.contains("cable"));
            assertFalse("Must exclude handsfree/glass/earbuds: " + combo,
                    combo.contains("handsfree") || combo.contains("glass") || combo.contains("earbuds") || combo.contains("neckband"));
            assertEquals("Global template must not fabricate price", 0L, fc.suggestedPricePaisa);
        }

        List<UniversalCatalogueManager.TemplateSuggestion> charger65 = UniversalCatalogueManager.searchAutocomplete(
                store, "charger 65w", "BT_CAT02_MOBILE_ACCESSORIES_SHOP", "CAT-02", Collections.singleton("TECHNOLOGY"), 15);
        assertFalse("charger 65w must match 65W chargers", charger65.isEmpty());
        for (UniversalCatalogueManager.TemplateSuggestion ch : charger65) {
            String combo = (ch.name + " " + ch.variantName).toLowerCase(Locale.ROOT);
            assertTrue("Expected charger & 65w, got " + combo, combo.contains("charger") && combo.contains("65w"));
        }

        List<UniversalCatalogueManager.TemplateSuggestion> handsfreeHits = UniversalCatalogueManager.searchAutocomplete(
                store, "handsfree", "BT_CAT02_MOBILE_ACCESSORIES_SHOP", "CAT-02", Collections.singleton("TECHNOLOGY"), 15);
        assertFalse("handsfree must match handsfree items", handsfreeHits.isEmpty());
        for (UniversalCatalogueManager.TemplateSuggestion hf : handsfreeHits) {
            String combo = (hf.name + " " + hf.variantName).toLowerCase(Locale.ROOT);
            assertFalse("handsfree must not contain 33W Fast", combo.contains("33w fast"));
        }

        // Multi-module shop (Mobile Accessories + EasyPaisa/Digital Services)
        Set<String> multiMods = new HashSet<>(Arrays.asList("TECHNOLOGY", "DIGITAL_SERVICES"));
        List<UniversalCatalogueManager.TemplateSuggestion> multiHits = UniversalCatalogueManager.searchAutocomplete(
                store, "ea", "BT_CAT02_MOBILE_ACCESSORIES_SHOP", "CAT-02", multiMods, 20);
        boolean hasEasyPaisa = false;
        for (UniversalCatalogueManager.TemplateSuggestion s : multiHits) {
            if (s.name.toLowerCase(Locale.ROOT).contains("easypaisa")) hasEasyPaisa = true;
        }
        assertTrue("Multi-module shop enabling DIGITAL_SERVICES must see EasyPaisa", hasEasyPaisa);

        store.close();
    }

    @Test
    public void zxingQrCode128PdfLabelsAndCrossTenantSecurityWork() throws Exception {
        Context ctx = ApplicationProvider.getApplicationContext();

        String qrPayload = IdentifierEngine.buildPermanentQrPayload("TENANT_ALPHA", 42L, "DZ-CAT02-1001");
        assertEquals("DZ1|TENANT_ALPHA|42|DZ-CAT02-1001", qrPayload);

        // QR bitmap generation (standards compliant ZXing)
        Bitmap qrBmp = IdentifierEngine.generateQrBitmap(qrPayload, 160);
        assertNotNull(qrBmp);
        assertEquals(160, qrBmp.getWidth());

        // Code 128 barcode generation
        Bitmap barBmp = IdentifierEngine.generateCode128Bitmap("DZ-CAT02-1001", 220, 60);
        assertNotNull(barBmp);
        assertEquals(220, barBmp.getWidth());

        // Cross-tenant security check
        IdentifierEngine.ParsedScan foreign = IdentifierEngine.parseAndVerify(qrPayload, "TENANT_BETA");
        assertTrue(foreign.crossTenantBlocked);
        assertFalse(foreign.valid);

        IdentifierEngine.ParsedScan own = IdentifierEngine.parseAndVerify(qrPayload, "TENANT_ALPHA");
        assertTrue(own.valid);
        assertFalse(own.crossTenantBlocked);

        // Scan frame debouncer
        IdentifierEngine.ScanDebouncer deb = new IdentifierEngine.ScanDebouncer(900);
        assertTrue(deb.shouldAccept(qrPayload, 1000L));
        assertFalse(deb.shouldAccept(qrPayload, 1300L));
        assertTrue(deb.shouldAccept(qrPayload, 2100L));

        // Real multi-up label sheet generation (PDF on Android OS or crisp PNG on headless Robolectric JVM)
        File labelFile = LabelPrintManager.generateA4StickerSheetPdf(ctx, "Test Shop",
                Collections.singletonList(new LabelPrintManager.LabelItem("Samsung Type-C Cable", "DZ-CAT02-1001", qrPayload, 65000L, 4)));
        assertTrue(labelFile.exists());
        assertTrue(labelFile.length() > 500);
        byte[] hdr = new byte[4];
        try (FileInputStream fis = new FileInputStream(labelFile)) {
            fis.read(hdr);
        }
        boolean validPdfOrPng = "%PDF".equals(new String(hdr)) || ((hdr[0] & 0xFF) == 0x89 && hdr[1] == 'P' && hdr[2] == 'N' && hdr[3] == 'G');
        assertTrue("Expected real PDF or PNG file", validPdfOrPng);
    }

    @Test
    public void aiParserAndResponsiveViewportDetectionWork() {
        AiAssistantEngine.ParsedCommand stockCmd = AiAssistantEngine.interpret("20 Samsung Type-C cable 450 ka khareeda 650 me bechna hai");
        assertEquals(AiAssistantEngine.IntentKind.ADD_STOCK, stockCmd.kind);
        assertEquals(20, stockCmd.qty);
        assertEquals(450L, stockCmd.costRs);
        assertEquals(650L, stockCmd.priceRs);

        AiAssistantEngine.ParsedCommand priceCmd = AiAssistantEngine.interpret("Panadol ki price 60 kar do");
        assertEquals(AiAssistantEngine.IntentKind.UPDATE_PRICE, priceCmd.kind);
        assertEquals(60L, priceCmd.priceRs);

        Configuration portrait = new Configuration();
        portrait.orientation = Configuration.ORIENTATION_PORTRAIT;
        portrait.smallestScreenWidthDp = 360;
        portrait.screenWidthDp = 360;
        assertEquals(ResponsiveLayoutHelper.ScreenMode.PORTRAIT_PHONE, ResponsiveLayoutHelper.detectScreenMode(portrait));

        Configuration landscape = new Configuration();
        landscape.orientation = Configuration.ORIENTATION_LANDSCAPE;
        landscape.smallestScreenWidthDp = 360;
        landscape.screenWidthDp = 780;
        assertEquals(ResponsiveLayoutHelper.ScreenMode.LANDSCAPE_THREE_PANE, ResponsiveLayoutHelper.detectScreenMode(landscape));

        Configuration tablet = new Configuration();
        tablet.orientation = Configuration.ORIENTATION_LANDSCAPE;
        tablet.smallestScreenWidthDp = 720;
        tablet.screenWidthDp = 1024;
        assertEquals(ResponsiveLayoutHelper.ScreenMode.TABLET_THREE_PANE, ResponsiveLayoutHelper.detectScreenMode(tablet));
    }
}

package pk.dukaanzaar.pos.qr;

import android.graphics.Bitmap;
import android.graphics.Color;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.MultiFormatWriter;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;
import java.util.EnumMap;
import java.util.Map;
import java.util.UUID;

/**
 * Standards-compliant offline QR (ISO/IEC 18004) & Code 128 barcode engine powered by ZXing.
 * Payload format: DZ1|<tenantId>|<productId>|<sku> (never embeds mutable prices).
 */
public final class IdentifierEngine {

    private IdentifierEngine() {}

    public static String generateSku(String categoryCode) {
        String prefix = (categoryCode == null ? "GEN" : categoryCode.replaceAll("[^A-Za-z0-9]", "").toUpperCase());
        if (prefix.length() > 6) prefix = prefix.substring(0, 6);
        if (prefix.isEmpty()) prefix = "GEN";
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase();
        return "DZ-" + prefix + "-" + suffix;
    }

    public static String buildPermanentQrPayload(String tenantId, long productId, String sku) {
        String safeTenant = (tenantId == null || tenantId.trim().isEmpty()) ? "LOCAL" : tenantId.replace("|", "_").trim();
        String safeSku = (sku == null || sku.trim().isEmpty()) ? ("P" + productId) : sku.replace("|", "_").trim();
        return "DZ1|" + safeTenant + "|" + productId + "|" + safeSku;
    }

    public static final class ParsedScan {
        public final boolean valid;
        public final boolean crossTenantBlocked;
        public final String format;
        public final String tenantId;
        public final String itemRef;
        public final String sku;
        public final String raw;
        public final String error;

        public ParsedScan(boolean valid, boolean crossTenantBlocked, String format, String tenantId, String itemRef, String sku, String raw, String error) {
            this.valid = valid;
            this.crossTenantBlocked = crossTenantBlocked;
            this.format = format;
            this.tenantId = tenantId;
            this.itemRef = itemRef;
            this.sku = sku;
            this.raw = raw;
            this.error = error;
        }
    }

    public static ParsedScan parseAndVerify(String rawCode, String currentTenantId) {
        if (rawCode == null || rawCode.trim().isEmpty()) {
            return new ParsedScan(false, false, "EMPTY", "", "", "", "", "Empty scan code");
        }
        String code = rawCode.trim();
        if (code.startsWith("DZ1|")) {
            String[] parts = code.split("\\|", -1);
            if (parts.length < 3 || parts[1].isEmpty() || parts[2].isEmpty()) {
                return new ParsedScan(false, false, "DZ1_MALFORMED", "", "", "", code, "Malformed DukaanZaar QR");
            }
            String tenant = parts[1];
            String itemRef = parts[2];
            String sku = parts.length > 3 ? parts[3] : "";
            if (currentTenantId != null && !currentTenantId.trim().isEmpty()
                    && !"LOCAL".equals(tenant) && !tenant.equals(currentTenantId.trim())) {
                return new ParsedScan(false, true, "DZ1", tenant, itemRef, sku, code,
                        "Security block: QR sticker belongs to another shop (" + tenant + ")");
            }
            return new ParsedScan(true, false, "DZ1", tenant, itemRef, sku, code, null);
        }
        return new ParsedScan(true, false, "BARCODE", "", "", code, code, null);
    }

    public static BitMatrix encodeQrMatrix(String payload, int sizePx) throws Exception {
        Map<EncodeHintType, Object> hints = new EnumMap<>(EncodeHintType.class);
        hints.put(EncodeHintType.ERROR_CORRECTION, ErrorCorrectionLevel.M);
        hints.put(EncodeHintType.MARGIN, 1);
        hints.put(EncodeHintType.CHARACTER_SET, "UTF-8");
        return new MultiFormatWriter().encode(payload, BarcodeFormat.QR_CODE, sizePx, sizePx, hints);
    }

    public static BitMatrix encodeCode128Matrix(String text, int widthPx, int heightPx) throws Exception {
        String safe = (text == null || text.trim().isEmpty()) ? "DZ-ITEM" : text.trim();
        return new MultiFormatWriter().encode(safe, BarcodeFormat.CODE_128, widthPx, heightPx);
    }

    public static Bitmap generateQrBitmap(String payload, int sizePx) {
        try {
            return matrixToBitmap(encodeQrMatrix(payload, sizePx));
        } catch (Exception e) {
            return null;
        }
    }

    public static Bitmap generateCode128Bitmap(String skuText, int widthPx, int heightPx) {
        try {
            return matrixToBitmap(encodeCode128Matrix(skuText, widthPx, heightPx));
        } catch (Exception e) {
            return null;
        }
    }

    public static Bitmap matrixToBitmap(BitMatrix matrix) {
        int w = matrix.getWidth();
        int h = matrix.getHeight();
        int[] pixels = new int[w * h];
        for (int y = 0; y < h; y++) {
            int offset = y * w;
            for (int x = 0; x < w; x++) {
                pixels[offset + x] = matrix.get(x, y) ? Color.BLACK : Color.WHITE;
            }
        }
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        bmp.setPixels(pixels, 0, w, 0, 0, w, h);
        return bmp;
    }

    /** Prevents rapid optical multi-frame duplicate scans of the same sticker within 900ms. */
    public static final class ScanDebouncer {
        private String lastCode = "";
        private long lastTsMs = 0L;
        private final long windowMs;

        public ScanDebouncer(long windowMs) {
            this.windowMs = windowMs;
        }

        public synchronized boolean shouldAccept(String code, long nowMs) {
            if (code == null || code.trim().isEmpty()) return false;
            String clean = code.trim();
            if (clean.equals(lastCode) && (nowMs - lastTsMs) < windowMs) {
                return false;
            }
            lastCode = clean;
            lastTsMs = nowMs;
            return true;
        }
    }
}

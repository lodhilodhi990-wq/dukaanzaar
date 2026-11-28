package pk.dukaanzaar.pos;

import android.content.Context;
import android.content.Intent;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.pdf.PdfDocument;
import android.net.Uri;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

public final class ReceiptFormatter {
    private ReceiptFormatter() {}

    public static String generateQrBillUrl(long saleId, String token, String baseUrl) {
        String domain = (baseUrl != null && !baseUrl.trim().isEmpty()) ? baseUrl.trim() : "http://10.0.2.2:3000";
        if (token == null || token.trim().isEmpty()) {
            return domain + "/bill/" + saleId + "?pending_sync=true";
        }
        return domain + "/bill/" + saleId + "?token=" + token;
    }

    public static int getColumns(String profile) {
        return "80mm".equalsIgnoreCase(profile) ? 48 : 32;
    }

    public static byte[] generateEscPos(String receiptText, String profile) {
        int cols = getColumns(profile);
        StringBuilder formatted = new StringBuilder();
        String[] lines = receiptText.split("\n");
        for (String line : lines) {
            if (line.length() <= cols) {
                formatted.append(line).append("\n");
            } else {
                formatted.append(line.substring(0, cols)).append("\n");
            }
        }
        formatted.append("\n\n\n");
        byte[] escInit = new byte[]{27, 64}; // ESC @
        byte[] textBytes = formatted.toString().getBytes(StandardCharsets.US_ASCII);
        byte[] escCut = new byte[]{29, 86, 66, 0}; // GS V B 0 (Paper cut)

        byte[] result = new byte[escInit.length + textBytes.length + escCut.length];
        System.arraycopy(escInit, 0, result, 0, escInit.length);
        System.arraycopy(textBytes, 0, result, escInit.length, textBytes.length);
        System.arraycopy(escCut, 0, result, escInit.length + textBytes.length, escCut.length);
        return result;
    }

    public static File generatePdf(Context context, String receiptText, long saleId) throws IOException {
        PdfDocument document = new PdfDocument();
        PdfDocument.PageInfo pageInfo = new PdfDocument.PageInfo.Builder(300, 600, 1).create();
        PdfDocument.Page page = document.startPage(pageInfo);

        Canvas canvas = page.getCanvas();
        Paint paint = new Paint();
        paint.setColor(Color.BLACK);
        paint.setTextSize(12);

        int y = 30;
        for (String line : receiptText.split("\n")) {
            canvas.drawText(line, 20, y, paint);
            y += 18;
            if (y > 570) break;
        }

        document.finishPage(page);

        File pdfDir = new File(context.getCacheDir(), "receipts");
        if (!pdfDir.exists()) pdfDir.mkdirs();
        File pdfFile = new File(pdfDir, "Receipt_" + saleId + ".pdf");
        try (FileOutputStream out = new FileOutputStream(pdfFile)) {
            document.writeTo(out);
        }
        document.close();
        return pdfFile;
    }

    public static void shareReceipt(Context context, String receiptText, long saleId) {
        try {
            File pdfFile = generatePdf(context, receiptText, saleId);
            Uri uri = FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", pdfFile);

            Intent shareIntent = new Intent(Intent.ACTION_SEND);
            shareIntent.setType("application/pdf");
            shareIntent.putExtra(Intent.EXTRA_STREAM, uri);
            shareIntent.putExtra(Intent.EXTRA_TEXT, receiptText);
            shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            context.startActivity(Intent.createChooser(shareIntent, "Share Receipt"));
        } catch (Exception e) {
            Intent textIntent = new Intent(Intent.ACTION_SEND);
            textIntent.setType("text/plain");
            textIntent.putExtra(Intent.EXTRA_TEXT, receiptText);
            context.startActivity(Intent.createChooser(textIntent, "Share Receipt Text"));
        }
    }
}

package pk.dukaanzaar.pos.ai;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Enhanced Offline Roman Urdu + English AI Assistant Parser for Android POS.
 * Parses Stock Add, Price Change, Label Printing, Digital Services, and Business Queries without needing external paid API keys.
 */
public final class AiAssistantEngine {

    public enum IntentKind {
        FINANCIAL_QUERY,
        DIGITAL_SERVICE,
        GENERATE_LABELS,
        UPDATE_PRICE,
        ADD_STOCK,
        SALE_ADD,
        UNKNOWN
    }

    public static final class ParsedCommand {
        public final IntentKind kind;
        public final String phrase;
        public final int qty;
        public final long costRs;
        public final long priceRs;
        public final String summary;

        public ParsedCommand(IntentKind kind, String phrase, int qty, long costRs, long priceRs, String summary) {
            this.kind = kind;
            this.phrase = phrase;
            this.qty = qty;
            this.costRs = costRs;
            this.priceRs = priceRs;
            this.summary = summary;
        }
    }

    private AiAssistantEngine() {}

    public static ParsedCommand interpret(String rawText) {
        if (rawText == null || rawText.trim().isEmpty()) {
            return new ParsedCommand(IntentKind.UNKNOWN, "", 0, 0, 0, "Empty command");
        }
        String lower = rawText.trim().toLowerCase(Locale.ROOT);

        if (lower.matches(".*\\b(aaj ki sale|today sale|munafa|profit|low stock|stock kam|udhaar|credit due)\\b.*")) {
            return new ParsedCommand(IntentKind.FINANCIAL_QUERY, rawText, 0, 0, 0, "Shop financial & stock report query");
        }
        if (lower.contains("easypaisa") || lower.contains("jazzcash") || lower.contains("easyload")) {
            long amt = extractFirstNumber(lower, 0);
            return new ParsedCommand(IntentKind.DIGITAL_SERVICE, rawText, 1, 0, amt, "Digital wallet transaction Rs. " + amt);
        }
        if (lower.matches(".*\\b(qr|label|sticker|barcode|nikalo|print)\\b.*")) {
            int qty = (int) Math.max(1, extractFirstNumber(lower, 10));
            String clean = stripKeywords(rawText);
            return new ParsedCommand(IntentKind.GENERATE_LABELS, clean, qty, 0, 0, "Print " + qty + " QR/Barcode stickers for " + clean);
        }
        if (lower.matches(".*\\b(price|rate|qeemat|kimat)\\b.*") && !lower.matches(".*\\b(khareed|add|stock|nayi)\\b.*")) {
            long price = extractNumberAfter(lower, "(?:price|rate|qeemat|to|kar\\s*do)", extractLastNumber(lower, 0));
            String clean = stripKeywords(rawText);
            return new ParsedCommand(IntentKind.UPDATE_PRICE, clean, 0, 0, price, "Update price of " + clean + " to Rs. " + price);
        }
        if (lower.matches(".*\\b(khareed|purchase|add|stock|entry|bechna)\\b.*")) {
            int qty = (int) Math.max(1, extractFirstNumber(lower, 1));
            long cost = extractNumberAfter(lower, "(?:khareeda|khareedi|cost|cp)", 0);
            long price = extractNumberAfter(lower, "(?:bechna|price|sell|sp|rate)", extractLastNumber(lower, 0));
            String clean = stripKeywords(rawText);
            return new ParsedCommand(IntentKind.ADD_STOCK, clean, qty, cost, price, "Stock +" + qty + " " + clean + " (Price Rs. " + price + ")");
        }

        int qty = (int) Math.max(1, extractFirstNumber(lower, 1));
        String clean = stripKeywords(rawText);
        return new ParsedCommand(IntentKind.SALE_ADD, clean, qty, 0, 0, "Cart sale candidate: " + qty + " x " + clean);
    }

    private static long extractFirstNumber(String text, long fallback) {
        Matcher m = Pattern.compile("(\\d+)").matcher(text);
        return m.find() ? Long.parseLong(m.group(1)) : fallback;
    }

    private static long extractLastNumber(String text, long fallback) {
        Matcher m = Pattern.compile("(\\d+)").matcher(text);
        long res = fallback;
        while (m.find()) res = Long.parseLong(m.group(1));
        return res;
    }

    private static long extractNumberAfter(String text, String keywordGroup, long fallback) {
        Matcher m2 = Pattern.compile("(\\d+)\\s*(?:ka|ki|ke|me|mein|rs\\.?|pkr)?\\s*" + keywordGroup).matcher(text);
        if (m2.find()) return Long.parseLong(m2.group(1));
        Matcher m = Pattern.compile(keywordGroup + "\\s*(?:rs\\.?|pkr|to)?\\s*(\\d+)").matcher(text);
        return m.find() ? Long.parseLong(m.group(1)) : fallback;
    }

    private static String stripKeywords(String raw) {
        return raw.replaceAll("(?i)\\b(add|khareeda|khareedi|stock|mein|me|ka|ki|ke|ko|karo|kar\\s*do|nikalo|print|labels?|stickers?|qr|barcodes?|price|rate|bechna|hai|pieces?|pcs|packs?|strips?)\\b", " ")
                .replaceAll("\\b\\d+\\b", " ")
                .replaceAll("\\s+", " ")
                .trim();
    }
}

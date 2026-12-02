package pk.dukaanzaar.pos;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class RomanUrduParser {

    public enum IntentType {
        SALE,
        PAYMENT,
        EXPENSE,
        UDHAAR,
        STOCK_QUERY,
        PROFIT_QUERY,
        UNKNOWN
    }

    public static class AssistantCommand {
        public final IntentType intent;
        public final String itemKeyword;
        public final int quantity;
        public final int basis;
        public final long amountPaisa;
        public final String partyName;
        public final String paymentMethod;
        public final boolean requiresConfirmation;
        public final List<ProposalLine> items;

        public AssistantCommand(IntentType intent, String itemKeyword, int quantity, int basis,
                                long amountPaisa, String partyName, String paymentMethod,
                                boolean requiresConfirmation, List<ProposalLine> items) {
            this.intent = intent;
            this.itemKeyword = itemKeyword;
            this.quantity = quantity;
            this.basis = basis;
            this.amountPaisa = amountPaisa;
            this.partyName = partyName;
            this.paymentMethod = paymentMethod;
            this.requiresConfirmation = requiresConfirmation;
            this.items = items;
        }
    }

    public static class ProposalLine {
        public String rawQuery;
        public int quantity;
        public int basis; // 1 or 1000
        public String searchTerm;

        public ProposalLine(String rawQuery, int quantity, int basis, String searchTerm) {
            this.rawQuery = rawQuery;
            this.quantity = quantity;
            this.basis = basis;
            this.searchTerm = searchTerm;
        }
    }

    public static AssistantCommand parseCommand(String text) {
        if (text == null || text.trim().isEmpty()) {
            return new AssistantCommand(IntentType.UNKNOWN, "", 0, 1, 0, "", "", false, new ArrayList<>());
        }
        String trimmed = text.trim();
        String lower = trimmed.toLowerCase();

        // 1. Queries (read-only, no financial mutation)
        if (lower.contains("stock") && (lower.contains("kitna") || lower.contains("batao") || lower.contains("check") || lower.contains("alert"))) {
            return new AssistantCommand(IntentType.STOCK_QUERY, "", 0, 1, 0, "", "", false, new ArrayList<>());
        }
        if (lower.contains("profit") || lower.contains("hisaab") || lower.contains("kamai")) {
            return new AssistantCommand(IntentType.PROFIT_QUERY, "", 0, 1, 0, "", "", false, new ArrayList<>());
        }

        // 2. Expense: "200 ka expense", "expense 500 bijli"
        Matcher expM1 = Pattern.compile("(?i)^(\\d+(?:\\.\\d+)?)\\s*(?:ka|ki)?\\s*expense(?:\\s+(.+))?$").matcher(trimmed);
        if (expM1.find()) {
            long amt = Amounts.parse(expM1.group(1));
            String note = expM1.group(2) != null ? expM1.group(2).trim() : "General Expense";
            return new AssistantCommand(IntentType.EXPENSE, note, 1, 1, amt, "", "CASH", true, new ArrayList<>());
        }
        Matcher expM2 = Pattern.compile("(?i)^expense\\s+(\\d+(?:\\.\\d+)?)(?:\\s+(.+))?$").matcher(trimmed);
        if (expM2.find()) {
            long amt = Amounts.parse(expM2.group(1));
            String note = expM2.group(2) != null ? expM2.group(2).trim() : "General Expense";
            return new AssistantCommand(IntentType.EXPENSE, note, 1, 1, amt, "", "CASH", true, new ArrayList<>());
        }

        // 3. Udhaar: "ali ko 500 udhaar"
        Matcher udhaarM = Pattern.compile("(?i)^(.+?)\\s+ko\\s+(\\d+(?:\\.\\d+)?)\\s*(?:ka|rupay)?\\s*udhaar$").matcher(trimmed);
        if (udhaarM.find()) {
            String customer = udhaarM.group(1).trim();
            long amt = Amounts.parse(udhaarM.group(2));
            return new AssistantCommand(IntentType.UDHAAR, "", 1, 1, amt, customer, "UDHAAR", true, new ArrayList<>());
        }

        // 4. Payment method entry: "1000 easypaisa", "500 jazzcash"
        Matcher payM = Pattern.compile("(?i)^(\\d+(?:\\.\\d+)?)\\s+(easypaisa|jazzcash|cash|bank)$").matcher(trimmed);
        if (payM.find()) {
            long amt = Amounts.parse(payM.group(1));
            String method = payM.group(2).toUpperCase();
            return new AssistantCommand(IntentType.PAYMENT, "", 1, 1, amt, "", method, true, new ArrayList<>());
        }

        // 5. Explicit sell command: "handfree sell 200", "type c cable 2 sell 300"
        Matcher sellM = Pattern.compile("(?i)^(.+?)\\s+sell\\s+(\\d+(?:\\.\\d+)?)$").matcher(trimmed);
        if (sellM.find()) {
            String itemPart = sellM.group(1).trim();
            long pricePaisa = Amounts.parse(sellM.group(2));
            int qty = 1;
            Matcher trailingQty = Pattern.compile("(?i)^(.+?)\\s+(\\d+)$").matcher(itemPart);
            if (trailingQty.find()) {
                itemPart = trailingQty.group(1).trim();
                qty = Math.max(1, Integer.parseInt(trailingQty.group(2)));
            }
            List<ProposalLine> items = parse(qty + " " + itemPart);
            return new AssistantCommand(IntentType.SALE, itemPart, qty, 1, pricePaisa, "", "CASH", true, items);
        }

        // 6. Default multi-item phrase parsing ("Aadha kilo mithai aur do Type-C cable")
        List<ProposalLine> lines = parse(trimmed);
        if (!lines.isEmpty()) {
            ProposalLine first = lines.get(0);
            return new AssistantCommand(IntentType.SALE, first.searchTerm, first.quantity, first.basis, 0, "", "CASH", true, lines);
        }
        return new AssistantCommand(IntentType.UNKNOWN, "", 0, 1, 0, "", "", false, new ArrayList<>());
    }

    public static List<ProposalLine> parse(String text) {
        List<ProposalLine> lines = new ArrayList<>();
        if (text == null || text.trim().isEmpty()) return lines;

        String[] parts = text.split("(?i)\\s+(aur|and|,|\\+)\\s+");
        for (String part : parts) {
            String p = part.trim();
            if (p.isEmpty()) continue;

            int qty = 1;
            int basis = 1;
            String searchTerm = p;

            String lower = p.toLowerCase();

            if (lower.contains("aadha kilo") || lower.contains("half kg") || lower.contains("0.5kg") || lower.contains("500g")) {
                qty = 500;
                basis = 1000;
                searchTerm = p.replaceAll("(?i)(aadha kilo|half kg|0\\.5kg|500g)", "").trim();
            } else if (lower.contains("pau kilo") || lower.contains("250g")) {
                qty = 250;
                basis = 1000;
                searchTerm = p.replaceAll("(?i)(pau kilo|250g)", "").trim();
            } else if (lower.contains("ek kilo") || lower.contains("1kg") || lower.contains("1 kg")) {
                qty = 1000;
                basis = 1000;
                searchTerm = p.replaceAll("(?i)(ek kilo|1kg|1 kg)", "").trim();
            } else if (lower.contains("do kilo") || lower.contains("2kg") || lower.contains("2 kg")) {
                qty = 2000;
                basis = 1000;
                searchTerm = p.replaceAll("(?i)(do kilo|2kg|2 kg)", "").trim();
            } else {
                Pattern numPattern = Pattern.compile("(?i)^(ek|do|teen|chaar|paanch|chhe|saat|aath|nau|das|\\d+)\\s+(.+)");
                Matcher m = numPattern.matcher(p);
                if (m.find()) {
                    String numStr = m.group(1).toLowerCase();
                    searchTerm = m.group(2).trim();
                    qty = parseWordNumber(numStr);
                    basis = 1;
                }
            }

            if (searchTerm.isEmpty()) searchTerm = p;
            lines.add(new ProposalLine(p, qty, basis, searchTerm));
        }

        return lines;
    }

    private static int parseWordNumber(String numStr) {
        switch (numStr) {
            case "ek": case "1": return 1;
            case "do": case "2": return 2;
            case "teen": case "3": return 3;
            case "chaar": case "4": return 4;
            case "paanch": case "5": return 5;
            case "chhe": case "6": return 6;
            case "saat": case "7": return 7;
            case "aath": case "8": return 8;
            case "nau": case "9": return 9;
            case "das": case "10": return 10;
            default:
                try {
                    return Integer.parseInt(numStr);
                } catch (Exception e) {
                    return 1;
                }
        }
    }
}

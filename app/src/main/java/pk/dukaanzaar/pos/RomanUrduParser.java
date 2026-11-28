package pk.dukaanzaar.pos;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class RomanUrduParser {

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

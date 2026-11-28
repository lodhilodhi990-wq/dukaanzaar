package pk.dukaanzaar.pos;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class Amounts {
    private Amounts() {}

    public static long parse(String value) {
        if (value == null || value.trim().isEmpty()) return 0;
        return new BigDecimal(value.trim()).setScale(2, RoundingMode.HALF_UP)
                .multiply(BigDecimal.valueOf(100)).longValueExact();
    }

    public static String display(long paisa) {
        return "Rs. " + BigDecimal.valueOf(paisa, 2).toPlainString();
    }

    public static long line(long rate, int quantity, int basis) {
        if (basis == 1) {
            return Math.multiplyExact(rate, quantity);
        } else if (basis == 1000) {
            // pro-rata for grams
            BigDecimal r = BigDecimal.valueOf(rate);
            BigDecimal q = BigDecimal.valueOf(quantity);
            return r.multiply(q).divide(BigDecimal.valueOf(1000), 0, RoundingMode.HALF_UP).longValueExact();
        }
        throw new IllegalArgumentException("Unsupported basis: " + basis);
    }
}

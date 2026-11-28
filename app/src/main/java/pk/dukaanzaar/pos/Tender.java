package pk.dukaanzaar.pos;

public final class Tender {
    public enum Method { CASH, EASYPAISA, JAZZCASH, UDHAAR }

    public final Method method;
    public final long amount;       // in paisa
    public final long cashReceived; // in paisa (for CASH)
    public final long changeGiven;  // in paisa (for CASH)
    public final String reference;
    public final String customerName;
    public final String customerPhone;

    public Tender(Method method, long amount, long cashReceived, String reference, String customerName, String customerPhone) {
        if (amount <= 0) throw new IllegalArgumentException("Payment amount must be greater than zero.");
        this.method = method;
        this.amount = amount;
        if (method == Method.CASH) {
            long received = cashReceived <= 0 ? amount : cashReceived;
            if (received < amount) {
                throw new IllegalArgumentException("Cash received (" + Amounts.display(received) + ") cannot be less than cash applied (" + Amounts.display(amount) + ").");
            }
            this.cashReceived = received;
            this.changeGiven = received - amount;
        } else {
            this.cashReceived = 0;
            this.changeGiven = 0;
        }
        if (method == Method.UDHAAR) {
            if (customerName == null || customerName.trim().isEmpty()) {
                throw new IllegalArgumentException("Customer reference is required for Udhaar sales.");
            }
            this.customerName = customerName.trim();
            this.customerPhone = customerPhone != null ? customerPhone.trim() : "";
        } else {
            this.customerName = "";
            this.customerPhone = "";
        }
        this.reference = reference != null ? reference.trim() : "";
    }

    public static Tender cash(long applied, long received) {
        return new Tender(Method.CASH, applied, received, null, null, null);
    }

    public static Tender easyPaisa(long amount, String ref) {
        return new Tender(Method.EASYPAISA, amount, 0, ref, null, null);
    }

    public static Tender jazzCash(long amount, String ref) {
        return new Tender(Method.JAZZCASH, amount, 0, ref, null, null);
    }

    public static Tender udhaar(long amount, String customerName, String customerPhone) {
        return new Tender(Method.UDHAAR, amount, 0, null, customerName, customerPhone);
    }
}

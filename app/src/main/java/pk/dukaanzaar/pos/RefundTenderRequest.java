package pk.dukaanzaar.pos;

public final class RefundTenderRequest {
    public final Tender.Method method;
    public final long amount; // in paisa

    public RefundTenderRequest(Tender.Method method, long amount) {
        if (method == null) throw new IllegalArgumentException("Refund tender method is required.");
        if (amount <= 0) throw new IllegalArgumentException("Refund amount must be greater than zero.");
        this.method = method;
        this.amount = amount;
    }
}

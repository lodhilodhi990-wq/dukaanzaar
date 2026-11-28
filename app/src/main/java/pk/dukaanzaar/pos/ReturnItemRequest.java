package pk.dukaanzaar.pos;

public final class ReturnItemRequest {
    public enum Disposition { RESELLABLE, DAMAGED }

    public final long saleItemId;
    public final int quantity;
    public final Disposition disposition;

    public ReturnItemRequest(long saleItemId, int quantity, Disposition disposition) {
        if (quantity <= 0) throw new IllegalArgumentException("Return quantity must be greater than zero.");
        if (disposition == null) throw new IllegalArgumentException("Item disposition is required.");
        this.saleItemId = saleItemId;
        this.quantity = quantity;
        this.disposition = disposition;
    }
}

package com.ecommerce.common.exception;

public class InsufficientStockException extends ConflictException {

    public InsufficientStockException(String sku, int requested, int available) {
        super(
                "INSUFFICIENT_STOCK",
                "Insufficient stock for SKU " + sku + ": requested " + requested + ", available " + available
        );
    }
}

package com.ecommerce.cart.dto;

import java.math.BigDecimal;
import java.util.List;

public record CartResponse(
        Long cartId,
        List<CartItemResponse> items,
        int totalItems,
        BigDecimal subtotal,
        BigDecimal estimatedTax,
        BigDecimal estimatedTotal
) {
    public record CartItemResponse(
            Long id,
            Long productId,
            String sku,
            String productName,
            String imageUrl,
            BigDecimal unitPrice,
            int quantity,
            BigDecimal lineTotal,
            int availableStock
    ) {
    }
}

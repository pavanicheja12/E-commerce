package com.ecommerce.inventory.dto;

import com.ecommerce.inventory.Inventory;

import java.time.Instant;

public record InventoryResponse(
        Long id,
        Long productId,
        String sku,
        String productName,
        int availableQty,
        int reservedQty,
        int lowStockThreshold,
        boolean lowStock,
        long version,
        Instant updatedAt
) {
    public static InventoryResponse from(Inventory inventory) {
        return new InventoryResponse(
                inventory.getId(),
                inventory.getProduct().getId(),
                inventory.getProduct().getSku(),
                inventory.getProduct().getName(),
                inventory.getAvailableQty(),
                inventory.getReservedQty(),
                inventory.getLowStockThreshold(),
                inventory.getAvailableQty() <= inventory.getLowStockThreshold(),
                inventory.getVersion(),
                inventory.getUpdatedAt()
        );
    }
}

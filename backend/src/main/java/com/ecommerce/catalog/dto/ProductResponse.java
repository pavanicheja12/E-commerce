package com.ecommerce.catalog.dto;

import com.ecommerce.catalog.Product;
import com.ecommerce.inventory.Inventory;

import java.math.BigDecimal;
import java.time.Instant;

public record ProductResponse(
        Long id,
        Long categoryId,
        String categoryName,
        String categorySlug,
        String sku,
        String name,
        String slug,
        String description,
        BigDecimal price,
        String imageUrl,
        boolean active,
        int availableQty,
        int reservedQty,
        boolean inStock,
        Instant createdAt,
        Instant updatedAt
) {
    public static ProductResponse from(Product product, Inventory inventory) {
        int available = inventory != null ? inventory.getAvailableQty() : 0;
        int reserved = inventory != null ? inventory.getReservedQty() : 0;
        return new ProductResponse(
                product.getId(),
                product.getCategory().getId(),
                product.getCategory().getName(),
                product.getCategory().getSlug(),
                product.getSku(),
                product.getName(),
                product.getSlug(),
                product.getDescription(),
                product.getPrice(),
                product.getImageUrl(),
                product.isActive(),
                available,
                reserved,
                available > 0,
                product.getCreatedAt(),
                product.getUpdatedAt()
        );
    }
}

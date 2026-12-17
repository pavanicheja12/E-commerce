package com.ecommerce.catalog.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record ProductRequest(
        @NotNull(message = "categoryId is required")
        Long categoryId,

        @NotBlank(message = "sku is required")
        @Size(max = 64)
        String sku,

        @NotBlank(message = "name is required")
        @Size(max = 200)
        String name,

        @NotBlank(message = "slug is required")
        @Pattern(regexp = "^[a-z0-9]+(?:-[a-z0-9]+)*$", message = "slug must be lowercase alphanumeric with hyphens")
        @Size(max = 220)
        String slug,

        @Size(max = 5000)
        String description,

        @NotNull(message = "price is required")
        @DecimalMin(value = "0.00", message = "price must be non-negative")
        BigDecimal price,

        @Pattern(regexp = "^$|^https?://.*|^/src/assets/.*", message = "imageUrl must use http, https, or /src/assets/ path")
        @Size(max = 512)
        String imageUrl,

        @Min(value = 0, message = "initialStock cannot be negative")
        Integer initialStock,

        @Min(value = 0, message = "lowStockThreshold cannot be negative")
        Integer lowStockThreshold,

        Boolean active
) {
}

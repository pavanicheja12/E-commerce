package com.ecommerce.inventory.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record UpdateInventoryRequest(
        @NotNull(message = "availableQty is required")
        @Min(value = 0, message = "availableQty cannot be negative")
        Integer availableQty,

        @Min(value = 0, message = "lowStockThreshold cannot be negative")
        Integer lowStockThreshold
) {
}

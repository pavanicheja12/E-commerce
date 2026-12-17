package com.ecommerce.order.dto;

import com.ecommerce.order.OrderStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record UpdateOrderStatusRequest(
        @NotNull(message = "status is required")
        OrderStatus status,

        @Size(max = 500)
        String note
) {
}

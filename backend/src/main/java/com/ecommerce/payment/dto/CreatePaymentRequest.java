package com.ecommerce.payment.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreatePaymentRequest(
        @NotNull(message = "orderId is required")
        Long orderId,

        @Size(max = 128)
        String idempotencyKey
) {
}

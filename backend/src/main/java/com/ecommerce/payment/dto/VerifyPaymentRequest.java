package com.ecommerce.payment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record VerifyPaymentRequest(
        @NotBlank(message = "gatewayOrderId is required")
        @Size(max = 128)
        String gatewayOrderId,

        @NotBlank(message = "gatewayPaymentId is required")
        @Size(max = 128)
        String gatewayPaymentId,

        @NotBlank(message = "signature is required")
        @Size(max = 256)
        String signature
) {
}

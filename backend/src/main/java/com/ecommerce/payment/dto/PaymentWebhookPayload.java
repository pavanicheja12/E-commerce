package com.ecommerce.payment.dto;

import jakarta.validation.constraints.NotBlank;

public record PaymentWebhookPayload(
        @NotBlank(message = "eventId is required")
        String eventId,

        @NotBlank(message = "eventType is required")
        String eventType,

        @NotBlank(message = "gatewayOrderId is required")
        String gatewayOrderId,

        String gatewayPaymentId,

        String failureReason
) {
}

package com.ecommerce.user.dto;

import jakarta.validation.constraints.NotNull;

public record UpdateCustomerStatusRequest(
        @NotNull(message = "active is required")
        Boolean active
) {
}

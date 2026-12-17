package com.ecommerce.user.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateProfileRequest(
        @NotBlank(message = "fullName is required")
        @Size(max = 150)
        String fullName,

        @Size(max = 32)
        String phone
) {
}

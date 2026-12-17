package com.ecommerce.catalog.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CategoryRequest(
        Long parentId,

        @NotBlank(message = "name is required")
        @Size(max = 120)
        String name,

        @NotBlank(message = "slug is required")
        @Pattern(regexp = "^[a-z0-9]+(?:-[a-z0-9]+)*$", message = "slug must be lowercase alphanumeric with hyphens")
        @Size(max = 140)
        String slug,

        @Size(max = 2000)
        String description,

        Boolean active
) {
}

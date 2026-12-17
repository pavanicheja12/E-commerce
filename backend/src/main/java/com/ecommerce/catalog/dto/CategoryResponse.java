package com.ecommerce.catalog.dto;

import com.ecommerce.catalog.Category;

public record CategoryResponse(
        Long id,
        Long parentId,
        String name,
        String slug,
        String description,
        boolean active
) {
    public static CategoryResponse from(Category category) {
        return new CategoryResponse(
                category.getId(),
                category.getParent() != null ? category.getParent().getId() : null,
                category.getName(),
                category.getSlug(),
                category.getDescription(),
                category.isActive()
        );
    }
}

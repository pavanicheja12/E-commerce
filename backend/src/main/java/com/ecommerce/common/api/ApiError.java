package com.ecommerce.common.api;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiError(
        String code,
        String message,
        String path,
        List<FieldViolation> fieldErrors
) {
    public record FieldViolation(String field, String message) {
    }

    public static ApiError of(String code, String message, String path) {
        return new ApiError(code, message, path, null);
    }

    public static ApiError validation(String path, List<FieldViolation> violations) {
        return new ApiError("VALIDATION_ERROR", "Request validation failed", path, violations);
    }
}

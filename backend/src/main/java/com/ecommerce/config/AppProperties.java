package com.ecommerce.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.util.List;

@Validated
@ConfigurationProperties(prefix = "app")
public record AppProperties(
        @Valid JwtProperties jwt,
        @Valid CorsProperties cors,
        @Valid InventoryProperties inventory,
        @Valid PaymentProperties payment,
        String adminBootstrapToken
) {
    public record JwtProperties(
            String secret,
            @Min(60_000) long accessExpirationMs,
            @Min(300_000) long refreshExpirationMs
    ) {
    }

    public record CorsProperties(
            @NotEmpty List<String> allowedOrigins
    ) {
    }

    public record InventoryProperties(
            @Min(1) int reservationTtlMinutes,
            @Min(1) int defaultLowStockThreshold
    ) {
    }

    public record PaymentProperties(
            @NotBlank String provider,
            String keyId,
            String keySecret,
            String webhookSecret
    ) {
    }
}

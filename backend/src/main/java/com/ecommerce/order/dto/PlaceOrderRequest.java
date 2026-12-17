package com.ecommerce.order.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.LinkedHashMap;
import java.util.Map;

public record PlaceOrderRequest(
        @NotNull(message = "shippingAddress is required")
        @Valid
        ShippingAddress shippingAddress,

        @Size(min = 3, max = 3, message = "currency must be a 3-letter ISO code")
        String currency
) {
    public record ShippingAddress(
            @NotBlank(message = "recipientName is required")
            @Size(max = 120)
            String recipientName,

            @NotBlank(message = "line1 is required")
            @Size(max = 200)
            String line1,

            @Size(max = 200)
            String line2,

            @NotBlank(message = "city is required")
            @Size(max = 100)
            String city,

            @NotBlank(message = "state is required")
            @Size(max = 100)
            String state,

            @NotBlank(message = "postalCode is required")
            @Size(max = 20)
            String postalCode,

            @NotBlank(message = "country is required")
            @Size(max = 60)
            String country
    ) {
        public Map<String, Object> toMap() {
            Map<String, Object> map = new LinkedHashMap<>();
            map.put("recipientName", recipientName.trim());
            map.put("line1", line1.trim());
            if (line2 != null && !line2.isBlank()) {
                map.put("line2", line2.trim());
            }
            map.put("city", city.trim());
            map.put("state", state.trim());
            map.put("postalCode", postalCode.trim());
            map.put("country", country.trim());
            return map;
        }
    }
}

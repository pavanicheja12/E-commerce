package com.ecommerce.catalog;

import com.ecommerce.catalog.dto.ProductResponse;

import java.util.Optional;

public interface ProductCacheStore {
    Optional<ProductResponse> getProduct(Long id);
    void putProduct(ProductResponse product);
    void evictProduct(Long id);
}

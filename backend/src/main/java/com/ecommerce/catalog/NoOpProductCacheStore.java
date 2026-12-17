package com.ecommerce.catalog;

import com.ecommerce.catalog.dto.ProductResponse;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.stereotype.Component;

import java.util.Optional;

@Component
@ConditionalOnMissingBean(ProductCacheStore.class)
public class NoOpProductCacheStore implements ProductCacheStore {

    @Override
    public Optional<ProductResponse> getProduct(Long id) {
        return Optional.empty();
    }

    @Override
    public void putProduct(ProductResponse product) {
    }

    @Override
    public void evictProduct(Long id) {
    }
}

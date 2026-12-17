package com.ecommerce.catalog;

import com.ecommerce.catalog.dto.ProductResponse;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Optional;

@Component
@ConditionalOnBean(StringRedisTemplate.class)
public class RedisProductCacheStore implements ProductCacheStore {

    private static final Logger log = LoggerFactory.getLogger(RedisProductCacheStore.class);
    private static final String PREFIX = "catalog:product:";
    private static final Duration TTL = Duration.ofMinutes(5);

    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;

    public RedisProductCacheStore(StringRedisTemplate redisTemplate, ObjectMapper objectMapper) {
        this.redisTemplate = redisTemplate;
        this.objectMapper = objectMapper;
    }

    @Override
    public Optional<ProductResponse> getProduct(Long id) {
        try {
            String raw = redisTemplate.opsForValue().get(PREFIX + id);
            if (raw == null) {
                return Optional.empty();
            }
            return Optional.of(objectMapper.readValue(raw, ProductResponse.class));
        } catch (Exception ex) {
            log.warn("Redis read failed for productId={}: {}", id, ex.getMessage());
            return Optional.empty();
        }
    }

    @Override
    public void putProduct(ProductResponse product) {
        try {
            String json = objectMapper.writeValueAsString(product);
            redisTemplate.opsForValue().set(PREFIX + product.id(), json, TTL);
        } catch (JsonProcessingException ex) {
            log.warn("Failed to serialize productId={} for Redis cache", product.id());
        } catch (Exception ex) {
            log.warn("Redis write failed for productId={}: {}", product.id(), ex.getMessage());
        }
    }

    @Override
    public void evictProduct(Long id) {
        try {
            redisTemplate.delete(PREFIX + id);
        } catch (Exception ex) {
            log.warn("Redis evict failed for productId={}: {}", id, ex.getMessage());
        }
    }
}

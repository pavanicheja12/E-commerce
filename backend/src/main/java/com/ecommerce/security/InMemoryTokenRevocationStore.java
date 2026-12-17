package com.ecommerce.security;

import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Fallback in-memory revocation store active only when Redis is excluded (e.g. slice/DB-only test profiles).
 */
@Component
@ConditionalOnMissingBean(TokenRevocationStore.class)
public class InMemoryTokenRevocationStore implements TokenRevocationStore {

    private final Map<String, Instant> revokedUntil = new ConcurrentHashMap<>();

    @Override
    public void revoke(String jti, Duration ttl) {
        if (jti == null || ttl.isZero() || ttl.isNegative()) {
            return;
        }
        revokedUntil.put(jti, Instant.now().plus(ttl));
    }

    @Override
    public boolean isRevoked(String jti) {
        if (jti == null) {
            return false;
        }
        Instant expiry = revokedUntil.get(jti);
        if (expiry == null) {
            return false;
        }
        if (Instant.now().isAfter(expiry)) {
            revokedUntil.remove(jti);
            return false;
        }
        return true;
    }
}

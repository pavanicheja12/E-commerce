package com.ecommerce.security;

import com.ecommerce.config.AppProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {

    private AppProperties props(String secret) {
        return new AppProperties(
                new AppProperties.JwtProperties(secret, 900_000L, 604_800_000L),
                new AppProperties.CorsProperties(List.of("http://localhost:3000")),
                new AppProperties.InventoryProperties(15, 10),
                new AppProperties.PaymentProperties("RAZORPAY", "k", "s", "w"),
                null
        );
    }

    @Test
    void rejectsSecretShorterThan32Bytes() {
        assertThatThrownBy(() -> new JwtService(props("too-short")))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void generatesAndValidatesAccessAndRefreshTokens() {
        JwtService jwtService = new JwtService(props("0123456789abcdef0123456789abcdef"));
        UserPrincipal principal = new UserPrincipal(7L, "alice@example.com", "hash", "ROLE_CUSTOMER", true);

        String accessToken = jwtService.generateAccessToken(principal);
        Claims accessClaims = jwtService.parseAndValidate(accessToken);

        assertThat(jwtService.isAccessToken(accessClaims)).isTrue();
        assertThat(jwtService.isRefreshToken(accessClaims)).isFalse();
        assertThat(jwtService.extractUserId(accessClaims)).isEqualTo(7L);
        assertThat(jwtService.extractRole(accessClaims)).isEqualTo("ROLE_CUSTOMER");
        assertThat(accessClaims.getSubject()).isEqualTo("alice@example.com");
        assertThat(accessClaims.getId()).isNotBlank();

        String refreshToken = jwtService.generateRefreshToken(principal);
        Claims refreshClaims = jwtService.parseAndValidate(refreshToken);
        assertThat(jwtService.isRefreshToken(refreshClaims)).isTrue();
        assertThat(jwtService.isAccessToken(refreshClaims)).isFalse();
    }

    @Test
    void rejectsTamperedToken() {
        JwtService jwtService = new JwtService(props("0123456789abcdef0123456789abcdef"));
        UserPrincipal principal = new UserPrincipal(7L, "alice@example.com", "hash", "ROLE_CUSTOMER", true);

        String token = jwtService.generateAccessToken(principal);
        String tampered = token.substring(0, token.length() - 4) + "xxxx";

        assertThatThrownBy(() -> jwtService.parseAndValidate(tampered))
                .isInstanceOf(JwtException.class);
    }
}

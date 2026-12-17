package com.ecommerce.payment;

import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;

@Component
public class HmacSignatureVerifier {

    private static final String HMAC_SHA256 = "HmacSHA256";

    public String computeHexHmac(String payload, String secret) {
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("Payment HMAC secret is not configured");
        }
        try {
            Mac mac = Mac.getInstance(HMAC_SHA256);
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), HMAC_SHA256));
            byte[] digest = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Failed to compute HMAC-SHA256", ex);
        }
    }

    public boolean verifyHexHmac(String payload, String expectedHexSignature, String secret) {
        if (expectedHexSignature == null || expectedHexSignature.isBlank() || secret == null || secret.isBlank()) {
            return false;
        }
        String computed = computeHexHmac(payload, secret);
        return MessageDigest.isEqual(
                computed.toLowerCase().getBytes(StandardCharsets.UTF_8),
                expectedHexSignature.trim().toLowerCase().getBytes(StandardCharsets.UTF_8)
        );
    }

    public String sha256Hex(String payload) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Failed to hash payload", ex);
        }
    }
}

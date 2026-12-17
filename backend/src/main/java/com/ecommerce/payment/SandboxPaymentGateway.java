package com.ecommerce.payment;

import com.ecommerce.config.AppProperties;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Sandbox gateway adapter compatible with Razorpay / Stripe Test Mode order creation.
 * Never handles or persists raw card numbers, CVVs, or PAN data.
 */
@Component
public class SandboxPaymentGateway {

    private final AppProperties appProperties;
    private final HmacSignatureVerifier hmacVerifier;

    public SandboxPaymentGateway(AppProperties appProperties, HmacSignatureVerifier hmacVerifier) {
        this.appProperties = appProperties;
        this.hmacVerifier = hmacVerifier;
    }

    public String getProviderName() {
        return appProperties.payment().provider();
    }

    public String createGatewayOrder(String orderNumber, BigDecimal amount, String currency) {
        // Produces deterministic-format sandbox gateway order ID without transmitting raw card data
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 14);
        return "order_sbx_" + suffix;
    }

    public boolean verifyClientSignature(String gatewayOrderId, String gatewayPaymentId, String signature) {
        String payload = gatewayOrderId + "|" + gatewayPaymentId;
        return hmacVerifier.verifyHexHmac(payload, signature, appProperties.payment().keySecret());
    }

    public boolean verifyWebhookSignature(String rawPayload, String signatureHeader) {
        return hmacVerifier.verifyHexHmac(rawPayload, signatureHeader, appProperties.payment().webhookSecret());
    }
}

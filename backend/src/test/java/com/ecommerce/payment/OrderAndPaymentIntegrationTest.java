package com.ecommerce.payment;

import com.ecommerce.cart.CartService;
import com.ecommerce.cart.dto.AddCartItemRequest;
import com.ecommerce.catalog.CatalogService;
import com.ecommerce.catalog.dto.CategoryRequest;
import com.ecommerce.catalog.dto.CategoryResponse;
import com.ecommerce.catalog.dto.ProductRequest;
import com.ecommerce.catalog.dto.ProductResponse;
import com.ecommerce.inventory.Inventory;
import com.ecommerce.inventory.InventoryRepository;
import com.ecommerce.order.OrderService;
import com.ecommerce.order.OrderStatus;
import com.ecommerce.order.dto.OrderResponse;
import com.ecommerce.order.dto.PlaceOrderRequest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
@ActiveProfiles("integration")
class OrderAndPaymentIntegrationTest {

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private CatalogService catalogService;
    @Autowired
    private CartService cartService;
    @Autowired
    private OrderService orderService;
    @Autowired
    private InventoryRepository inventoryRepository;
    @Autowired
    private HmacSignatureVerifier hmacVerifier;

    @Test
    void fullCheckoutPaymentIdempotencyWebhookDeduplicationAndRefundFlow() throws Exception {
        // 1. Register customer
        MvcResult reg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "email": "paybuyer@example.com",
                                  "password": "SecurePassword123!",
                                  "fullName": "Pay Buyer"
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode regJson = objectMapper.readTree(reg.getResponse().getContentAsString());
        String token = regJson.path("data").path("accessToken").asText();
        long userId = regJson.path("data").path("user").path("id").asLong();

        // Authorization failure: customer cannot hit admin analytics
        mockMvc.perform(get("/api/admin/analytics/overview")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isForbidden());

        // 2. Seed product with 5 units
        CategoryResponse cat = catalogService.createCategory(
                new CategoryRequest(null, "Peripherals", "peripherals", null, true)
        );
        ProductResponse product = catalogService.createProduct(new ProductRequest(
                cat.id(), "SKU-PAY-100", "Ergonomic Desk Mat", "ergo-desk-mat",
                "Wool felt mat", new BigDecimal("50.00"), null, 5, 2, true
        ));

        // 3. Add 2 units to cart and place order
        cartService.addItem(userId, new AddCartItemRequest(product.id(), 2));
        OrderResponse order = orderService.placeOrder(userId, new PlaceOrderRequest(
                new PlaceOrderRequest.ShippingAddress("Pay Buyer", "10 Market St", null, "Seattle", "WA", "98101", "US"),
                "USD"
        ));
        assertThat(order.totalAmount()).isEqualByComparingTo("108.00"); // 100.00 + 8% tax
        assertThat(order.status()).isEqualTo(OrderStatus.PENDING_PAYMENT);

        Inventory afterReserve = inventoryRepository.findByProductId(product.id()).orElseThrow();
        assertThat(afterReserve.getAvailableQty()).isEqualTo(3);
        assertThat(afterReserve.getReservedQty()).isEqualTo(2);

        // 4. Create payment order twice with same Idempotency-Key -> same gatewayOrderId
        MvcResult pay1 = mockMvc.perform(post("/api/payments/create")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .header("Idempotency-Key", "idem-order-" + order.id())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"orderId\":" + order.id() + "}"))
                .andExpect(status().isCreated())
                .andReturn();
        String gatewayOrderId = objectMapper.readTree(pay1.getResponse().getContentAsString())
                .path("data").path("gatewayOrderId").asText();

        MvcResult pay2 = mockMvc.perform(post("/api/payments/create")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .header("Idempotency-Key", "idem-order-" + order.id())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"orderId\":" + order.id() + "}"))
                .andExpect(status().isCreated())
                .andReturn();
        String gatewayOrderId2 = objectMapper.readTree(pay2.getResponse().getContentAsString())
                .path("data").path("gatewayOrderId").asText();
        assertThat(gatewayOrderId2).isEqualTo(gatewayOrderId);

        // 5. Webhook with invalid HMAC rejected (401)
        String webhookPayload = """
                {
                  "eventId": "evt_sbx_001",
                  "eventType": "payment.captured",
                  "gatewayOrderId": "%s",
                  "gatewayPaymentId": "pay_sbx_999"
                }
                """.formatted(gatewayOrderId);

        mockMvc.perform(post("/api/payments/webhook")
                        .header("X-Webhook-Signature", "tampered_sig")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(webhookPayload))
                .andExpect(status().isUnauthorized());

        // 6. Valid webhook captured -> order PAID, reservation CONFIRMED
        String validSig = hmacVerifier.computeHexHmac(webhookPayload, "test_webhook_secret");
        mockMvc.perform(post("/api/payments/webhook")
                        .header("X-Webhook-Signature", validSig)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(webhookPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.duplicate").value(false));

        // Duplicate webhook ignored idempotently
        mockMvc.perform(post("/api/payments/webhook")
                        .header("X-Webhook-Signature", validSig)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(webhookPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.duplicate").value(true));

        Inventory afterPaid = inventoryRepository.findByProductId(product.id()).orElseThrow();
        assertThat(afterPaid.getAvailableQty()).isEqualTo(3);
        assertThat(afterPaid.getReservedQty()).isZero();

        // 7. Customer cancels paid order -> REFUNDED & restocked to 5
        mockMvc.perform(post("/api/orders/" + order.id() + "/cancel")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Changed mind\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("REFUNDED"));

        Inventory afterRefund = inventoryRepository.findByProductId(product.id()).orElseThrow();
        assertThat(afterRefund.getAvailableQty()).isEqualTo(5);
    }
}

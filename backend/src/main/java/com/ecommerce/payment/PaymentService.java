package com.ecommerce.payment;

import com.ecommerce.common.exception.ConflictException;
import com.ecommerce.common.exception.DomainException;
import com.ecommerce.common.exception.ResourceNotFoundException;
import com.ecommerce.inventory.InventoryService;
import com.ecommerce.inventory.ReservationStatus;
import com.ecommerce.order.ActorType;
import com.ecommerce.order.Order;
import com.ecommerce.order.OrderEvent;
import com.ecommerce.order.OrderEventRepository;
import com.ecommerce.order.OrderRepository;
import com.ecommerce.order.OrderStatus;
import com.ecommerce.order.OrderService;
import com.ecommerce.payment.dto.CreatePaymentRequest;
import com.ecommerce.payment.dto.PaymentResponse;
import com.ecommerce.payment.dto.PaymentWebhookPayload;
import com.ecommerce.payment.dto.VerifyPaymentRequest;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;
import java.util.UUID;

@Service
public class PaymentService {

    private final PaymentRepository paymentRepository;
    private final PaymentEventRepository paymentEventRepository;
    private final OrderRepository orderRepository;
    private final OrderEventRepository orderEventRepository;
    private final OrderService orderService;
    private final InventoryService inventoryService;
    private final SandboxPaymentGateway gateway;
    private final HmacSignatureVerifier hmacVerifier;
    private final ObjectMapper objectMapper;

    public PaymentService(
            PaymentRepository paymentRepository,
            PaymentEventRepository paymentEventRepository,
            OrderRepository orderRepository,
            OrderEventRepository orderEventRepository,
            OrderService orderService,
            InventoryService inventoryService,
            SandboxPaymentGateway gateway,
            HmacSignatureVerifier hmacVerifier,
            ObjectMapper objectMapper
    ) {
        this.paymentRepository = paymentRepository;
        this.paymentEventRepository = paymentEventRepository;
        this.orderRepository = orderRepository;
        this.orderEventRepository = orderEventRepository;
        this.orderService = orderService;
        this.inventoryService = inventoryService;
        this.gateway = gateway;
        this.hmacVerifier = hmacVerifier;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public PaymentResponse createPaymentOrder(Long userId, CreatePaymentRequest request, String headerIdempotencyKey) {
        String idempotencyKey = resolveIdempotencyKey(request.idempotencyKey(), headerIdempotencyKey);

        Optional<Payment> existingByKey = paymentRepository.findByIdempotencyKey(idempotencyKey);
        if (existingByKey.isPresent()) {
            Payment existing = existingByKey.get();
            if (!existing.getOrder().getUser().getId().equals(userId)) {
                throw new ConflictException("IDEMPOTENCY_KEY_CONFLICT", "Idempotency key belongs to another account");
            }
            return PaymentResponse.from(existing);
        }

        Order order = orderRepository.findByIdAndUserId(request.orderId(), userId)
                .orElseThrow(() -> new ResourceNotFoundException("Order", request.orderId()));

        if (order.getStatus() != OrderStatus.PENDING_PAYMENT) {
            throw new ConflictException(
                    "ORDER_NOT_PAYABLE",
                    "Order is in status " + order.getStatus() + " and cannot accept payment"
            );
        }

        Optional<Payment> existingForOrder = paymentRepository.findByOrderId(order.getId());
        if (existingForOrder.isPresent() && existingForOrder.get().getStatus() != PaymentStatus.FAILED) {
            return PaymentResponse.from(existingForOrder.get());
        }

        String gatewayOrderId = gateway.createGatewayOrder(order.getOrderNumber(), order.getTotalAmount(), order.getCurrency());
        Payment payment = paymentRepository.saveAndFlush(new Payment(
                order,
                gateway.getProviderName(),
                gatewayOrderId,
                idempotencyKey,
                order.getTotalAmount(),
                order.getCurrency()
        ));
        return PaymentResponse.from(payment);
    }

    @Transactional
    public PaymentResponse verifyPayment(Long userId, VerifyPaymentRequest request) {
        Payment payment = paymentRepository.findByGatewayOrderId(request.gatewayOrderId())
                .orElseThrow(() -> new ResourceNotFoundException("Payment", request.gatewayOrderId()));

        if (!payment.getOrder().getUser().getId().equals(userId)) {
            throw new ResourceNotFoundException("Payment", request.gatewayOrderId());
        }

        if (payment.getStatus() == PaymentStatus.CAPTURED) {
            return PaymentResponse.from(payment);
        }

        if (!gateway.verifyClientSignature(request.gatewayOrderId(), request.gatewayPaymentId(), request.signature())) {
            payment.setStatus(PaymentStatus.FAILED);
            payment.setFailureReason("Invalid gateway payment signature");
            paymentRepository.saveAndFlush(payment);
            throw new DomainException(HttpStatus.BAD_REQUEST, "INVALID_PAYMENT_SIGNATURE", "Payment signature verification failed");
        }

        payment.setGatewayPaymentId(request.gatewayPaymentId());
        payment.setStatus(PaymentStatus.CAPTURED);
        payment.setFailureReason(null);
        Payment saved = paymentRepository.saveAndFlush(payment);

        orderService.markOrderPaid(
                payment.getOrder().getId(),
                ActorType.CUSTOMER,
                userId,
                "Payment verified (" + request.gatewayPaymentId() + ")"
        );
        return PaymentResponse.from(saved);
    }

    @Transactional
    public boolean processWebhook(String rawPayload, String signatureHeader) {
        if (!gateway.verifyWebhookSignature(rawPayload, signatureHeader)) {
            throw new DomainException(HttpStatus.UNAUTHORIZED, "INVALID_WEBHOOK_SIGNATURE", "Webhook signature verification failed");
        }

        PaymentWebhookPayload payload;
        try {
            payload = objectMapper.readValue(rawPayload, PaymentWebhookPayload.class);
        } catch (Exception ex) {
            throw new DomainException(HttpStatus.BAD_REQUEST, "INVALID_WEBHOOK_PAYLOAD", "Malformed webhook payload");
        }

        if (paymentEventRepository.existsByProviderEventId(payload.eventId())) {
            return false;
        }

        Payment payment = paymentRepository.findByGatewayOrderId(payload.gatewayOrderId())
                .orElseThrow(() -> new ResourceNotFoundException("Payment", payload.gatewayOrderId()));

        try {
            paymentEventRepository.saveAndFlush(new PaymentEvent(
                    payment,
                    payload.eventId(),
                    payload.eventType(),
                    hmacVerifier.sha256Hex(rawPayload)
            ));
        } catch (DataIntegrityViolationException duplicateEx) {
            // Concurrent duplicate webhook event safely ignored
            return false;
        }

        switch (payload.eventType()) {
            case "payment.captured" -> {
                if (payment.getStatus() != PaymentStatus.CAPTURED) {
                    payment.setGatewayPaymentId(payload.gatewayPaymentId());
                    payment.setStatus(PaymentStatus.CAPTURED);
                    payment.setFailureReason(null);
                    paymentRepository.saveAndFlush(payment);
                    orderService.markOrderPaid(
                            payment.getOrder().getId(),
                            ActorType.PAYMENT_WEBHOOK,
                            null,
                            "Payment captured via webhook (" + payload.eventId() + ")"
                    );
                }
            }
            case "payment.failed" -> {
                if (payment.getStatus() == PaymentStatus.CREATED || payment.getStatus() == PaymentStatus.AUTHORIZED) {
                    payment.setStatus(PaymentStatus.FAILED);
                    payment.setFailureReason(payload.failureReason() != null ? payload.failureReason() : "Gateway payment failed");
                    paymentRepository.saveAndFlush(payment);

                    Order order = payment.getOrder();
                    if (order.getStatus() == OrderStatus.PENDING_PAYMENT) {
                        order.setStatus(OrderStatus.CANCELLED);
                        orderRepository.saveAndFlush(order);
                        inventoryService.releaseReservationsForOrder(order.getId(), ReservationStatus.RELEASED);
                        orderEventRepository.save(new OrderEvent(
                                order,
                                OrderStatus.PENDING_PAYMENT,
                                OrderStatus.CANCELLED,
                                ActorType.PAYMENT_WEBHOOK,
                                null,
                                "Payment failed via webhook (" + payload.eventId() + ")"
                        ));
                    }
                }
            }
            default -> {
                // Unhandled event types recorded in payment_events ledger without failing webhook delivery
            }
        }
        return true;
    }

    private String resolveIdempotencyKey(String bodyKey, String headerKey) {
        if (headerKey != null && !headerKey.isBlank()) {
            return headerKey.trim();
        }
        if (bodyKey != null && !bodyKey.isBlank()) {
            return bodyKey.trim();
        }
        return "idem-" + UUID.randomUUID();
    }
}

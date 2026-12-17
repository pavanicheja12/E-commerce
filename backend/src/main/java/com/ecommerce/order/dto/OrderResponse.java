package com.ecommerce.order.dto;

import com.ecommerce.order.ActorType;
import com.ecommerce.order.Order;
import com.ecommerce.order.OrderEvent;
import com.ecommerce.order.OrderItem;
import com.ecommerce.order.OrderStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public record OrderResponse(
        Long id,
        String orderNumber,
        Long customerId,
        String customerEmail,
        OrderStatus status,
        BigDecimal subtotalAmount,
        BigDecimal taxAmount,
        BigDecimal totalAmount,
        String currency,
        Map<String, Object> shippingAddress,
        List<OrderItemResponse> items,
        List<OrderEventResponse> events,
        Instant createdAt,
        Instant updatedAt
) {
    public record OrderItemResponse(
            Long id,
            Long productId,
            String sku,
            String productName,
            BigDecimal unitPrice,
            int quantity,
            BigDecimal lineTotal
    ) {
        public static OrderItemResponse from(OrderItem item) {
            return new OrderItemResponse(
                    item.getId(),
                    item.getProduct().getId(),
                    item.getSkuSnapshot(),
                    item.getProductNameSnapshot(),
                    item.getUnitPrice(),
                    item.getQuantity(),
                    item.getLineTotal()
            );
        }
    }

    public record OrderEventResponse(
            Long id,
            OrderStatus fromStatus,
            OrderStatus toStatus,
            ActorType actorType,
            Long actorId,
            String note,
            Instant createdAt
    ) {
        public static OrderEventResponse from(OrderEvent event) {
            return new OrderEventResponse(
                    event.getId(),
                    event.getFromStatus(),
                    event.getToStatus(),
                    event.getActorType(),
                    event.getActorId(),
                    event.getNote(),
                    event.getCreatedAt()
            );
        }
    }

    public static OrderResponse from(Order order, List<OrderItem> items, List<OrderEvent> events) {
        return new OrderResponse(
                order.getId(),
                order.getOrderNumber(),
                order.getUser().getId(),
                order.getUser().getEmail(),
                order.getStatus(),
                order.getSubtotalAmount(),
                order.getTaxAmount(),
                order.getTotalAmount(),
                order.getCurrency(),
                order.getShippingAddressJson(),
                items.stream().map(OrderItemResponse::from).toList(),
                events.stream().map(OrderEventResponse::from).toList(),
                order.getCreatedAt(),
                order.getUpdatedAt()
        );
    }
}

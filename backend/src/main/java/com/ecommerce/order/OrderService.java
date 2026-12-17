package com.ecommerce.order;

import com.ecommerce.cart.Cart;
import com.ecommerce.cart.CartItem;
import com.ecommerce.cart.CartItemRepository;
import com.ecommerce.cart.CartRepository;
import com.ecommerce.catalog.Product;
import com.ecommerce.common.exception.ConflictException;
import com.ecommerce.common.exception.ResourceNotFoundException;
import com.ecommerce.inventory.InventoryService;
import com.ecommerce.inventory.ReservationStatus;
import com.ecommerce.order.dto.OrderResponse;
import com.ecommerce.order.dto.PlaceOrderRequest;
import com.ecommerce.order.dto.UpdateOrderStatusRequest;
import com.ecommerce.payment.PaymentRepository;
import com.ecommerce.payment.PaymentStatus;
import com.ecommerce.user.User;
import com.ecommerce.user.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class OrderService {

    private static final BigDecimal TAX_RATE = new BigDecimal("0.08");
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.BASIC_ISO_DATE;

    private static final Map<OrderStatus, Set<OrderStatus>> ALLOWED_ADMIN_TRANSITIONS = Map.of(
            OrderStatus.PENDING_PAYMENT, Set.of(OrderStatus.CANCELLED),
            OrderStatus.PAID, Set.of(OrderStatus.PROCESSING, OrderStatus.CANCELLED, OrderStatus.REFUNDED),
            OrderStatus.PROCESSING, Set.of(OrderStatus.SHIPPED, OrderStatus.CANCELLED, OrderStatus.REFUNDED),
            OrderStatus.SHIPPED, Set.of(OrderStatus.DELIVERED),
            OrderStatus.DELIVERED, Set.of(OrderStatus.REFUNDED),
            OrderStatus.CANCELLED, Set.of(),
            OrderStatus.REFUNDED, Set.of()
    );

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final OrderEventRepository orderEventRepository;
    private final CartRepository cartRepository;
    private final CartItemRepository cartItemRepository;
    private final UserRepository userRepository;
    private final InventoryService inventoryService;
    private final PaymentRepository paymentRepository;

    public OrderService(
            OrderRepository orderRepository,
            OrderItemRepository orderItemRepository,
            OrderEventRepository orderEventRepository,
            CartRepository cartRepository,
            CartItemRepository cartItemRepository,
            UserRepository userRepository,
            InventoryService inventoryService,
            PaymentRepository paymentRepository
    ) {
        this.orderRepository = orderRepository;
        this.orderItemRepository = orderItemRepository;
        this.orderEventRepository = orderEventRepository;
        this.cartRepository = cartRepository;
        this.cartItemRepository = cartItemRepository;
        this.userRepository = userRepository;
        this.inventoryService = inventoryService;
        this.paymentRepository = paymentRepository;
    }

    @Transactional
    public OrderResponse placeOrder(Long userId, PlaceOrderRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", userId));

        Cart cart = cartRepository.findByUserId(userId)
                .orElseThrow(() -> new ConflictException("EMPTY_CART", "Shopping cart is empty"));

        List<CartItem> cartItems = cartItemRepository.findByCartIdOrderByIdAsc(cart.getId());
        if (cartItems.isEmpty()) {
            throw new ConflictException("EMPTY_CART", "Shopping cart is empty");
        }

        for (CartItem ci : cartItems) {
            Product product = ci.getProduct();
            if (product.getDeletedAt() != null || !product.isActive()) {
                throw new ConflictException("PRODUCT_UNAVAILABLE", "Product is no longer available: " + product.getSku());
            }
        }

        BigDecimal subtotal = cartItems.stream()
                .map(ci -> ci.getProduct().getPrice()
                        .multiply(BigDecimal.valueOf(ci.getQuantity()))
                        .setScale(2, RoundingMode.HALF_UP))
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal tax = subtotal.multiply(TAX_RATE).setScale(2, RoundingMode.HALF_UP);
        BigDecimal total = subtotal.add(tax).setScale(2, RoundingMode.HALF_UP);
        String currency = request.currency() != null && !request.currency().isBlank()
                ? request.currency().trim().toUpperCase(Locale.ROOT)
                : "USD";

        Order order = orderRepository.saveAndFlush(new Order(
                generateOrderNumber(),
                user,
                subtotal,
                tax,
                total,
                currency,
                request.shippingAddress().toMap()
        ));

        List<OrderItem> savedItems = cartItems.stream().map(ci -> {
            Product product = ci.getProduct();
            BigDecimal lineTotal = product.getPrice()
                    .multiply(BigDecimal.valueOf(ci.getQuantity()))
                    .setScale(2, RoundingMode.HALF_UP);
            return orderItemRepository.save(new OrderItem(
                    order,
                    product,
                    product.getSku(),
                    product.getName(),
                    product.getPrice(),
                    ci.getQuantity(),
                    lineTotal
            ));
        }).toList();

        List<InventoryService.ReservationLine> reservationLines = cartItems.stream()
                .map(ci -> new InventoryService.ReservationLine(ci.getProduct().getId(), ci.getQuantity()))
                .toList();
        inventoryService.reserveStockForOrder(order, reservationLines);

        OrderEvent initialEvent = orderEventRepository.save(new OrderEvent(
                order,
                null,
                OrderStatus.PENDING_PAYMENT,
                ActorType.CUSTOMER,
                userId,
                "Order placed and inventory reserved"
        ));

        cartItemRepository.deleteByCartId(cart.getId());
        return OrderResponse.from(order, savedItems, List.of(initialEvent));
    }

    @Transactional(readOnly = true)
    public Page<OrderResponse> listCustomerOrders(Long userId, Pageable pageable) {
        return orderRepository.findByUserIdOrderByCreatedAtDesc(userId, pageable)
                .map(this::toOrderResponse);
    }

    @Transactional(readOnly = true)
    public OrderResponse getCustomerOrder(Long userId, Long orderId) {
        Order order = orderRepository.findByIdAndUserId(orderId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Order", orderId));
        return toOrderResponse(order);
    }

    @Transactional
    public OrderResponse cancelCustomerOrder(Long userId, Long orderId, String reason) {
        Order order = orderRepository.findByIdAndUserId(orderId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Order", orderId));

        OrderStatus current = order.getStatus();
        if (current != OrderStatus.PENDING_PAYMENT && current != OrderStatus.PAID && current != OrderStatus.PROCESSING) {
            throw new ConflictException(
                    "ORDER_NOT_CANCELLABLE",
                    "Order in status " + current + " cannot be cancelled"
            );
        }

        String note = (reason != null && !reason.isBlank()) ? reason.trim() : "Cancelled by customer";
        return cancelAndRestoreStock(order, ActorType.CUSTOMER, userId, note);
    }

    @Transactional(readOnly = true)
    public Page<OrderResponse> listAdminOrders(OrderStatus status, Pageable pageable) {
        Page<Order> page = status != null
                ? orderRepository.findByStatusOrderByCreatedAtDesc(status, pageable)
                : orderRepository.findAllByOrderByCreatedAtDesc(pageable);
        return page.map(this::toOrderResponse);
    }

    @Transactional
    public OrderResponse updateOrderStatusAsAdmin(Long adminId, Long orderId, UpdateOrderStatusRequest request) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order", orderId));

        OrderStatus current = order.getStatus();
        OrderStatus target = request.status();
        Set<OrderStatus> allowed = ALLOWED_ADMIN_TRANSITIONS.getOrDefault(current, Set.of());
        if (!allowed.contains(target)) {
            throw new ConflictException(
                    "INVALID_ORDER_TRANSITION",
                    "Cannot transition order from " + current + " to " + target
            );
        }

        String note = request.note() != null && !request.note().isBlank()
                ? request.note().trim()
                : "Status updated by administrator";

        if (target == OrderStatus.CANCELLED || target == OrderStatus.REFUNDED) {
            return cancelAndRestoreStock(order, ActorType.ADMIN, adminId, note);
        }

        order.setStatus(target);
        Order saved = orderRepository.saveAndFlush(order);
        orderEventRepository.save(new OrderEvent(saved, current, target, ActorType.ADMIN, adminId, note));
        return toOrderResponse(saved);
    }

    @Transactional
    public void markOrderPaid(Long orderId, ActorType actorType, Long actorId, String note) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order", orderId));
        if (order.getStatus() == OrderStatus.PAID || order.getStatus() == OrderStatus.PROCESSING
                || order.getStatus() == OrderStatus.SHIPPED || order.getStatus() == OrderStatus.DELIVERED) {
            return;
        }
        if (order.getStatus() != OrderStatus.PENDING_PAYMENT) {
            throw new ConflictException("INVALID_ORDER_STATE", "Cannot mark order paid in status " + order.getStatus());
        }

        OrderStatus previous = order.getStatus();
        order.setStatus(OrderStatus.PAID);
        orderRepository.saveAndFlush(order);
        inventoryService.confirmReservationsForOrder(orderId);
        orderEventRepository.save(new OrderEvent(order, previous, OrderStatus.PAID, actorType, actorId, note));
    }

    @Transactional
    public void expireUnpaidOrder(Long orderId) {
        Order order = orderRepository.findById(orderId).orElse(null);
        if (order == null || order.getStatus() != OrderStatus.PENDING_PAYMENT) {
            return;
        }
        order.setStatus(OrderStatus.CANCELLED);
        orderRepository.saveAndFlush(order);
        inventoryService.releaseReservationsForOrder(orderId, ReservationStatus.EXPIRED);
        orderEventRepository.save(new OrderEvent(
                order,
                OrderStatus.PENDING_PAYMENT,
                OrderStatus.CANCELLED,
                ActorType.SYSTEM,
                null,
                "Payment reservation window expired"
        ));
    }

    private OrderResponse cancelAndRestoreStock(Order order, ActorType actorType, Long actorId, String note) {
        OrderStatus previous = order.getStatus();
        OrderStatus nextStatus;

        if (previous == OrderStatus.PENDING_PAYMENT) {
            inventoryService.releaseReservationsForOrder(order.getId(), ReservationStatus.RELEASED);
            nextStatus = OrderStatus.CANCELLED;
        } else {
            List<InventoryService.ReservationLine> lines = orderItemRepository.findByOrderId(order.getId()).stream()
                    .map(oi -> new InventoryService.ReservationLine(oi.getProduct().getId(), oi.getQuantity()))
                    .toList();
            inventoryService.restockConfirmedItems(lines);

            paymentRepository.findByOrderId(order.getId()).ifPresent(payment -> {
                if (payment.getStatus() == PaymentStatus.CAPTURED || payment.getStatus() == PaymentStatus.AUTHORIZED) {
                    payment.setStatus(PaymentStatus.REFUNDED);
                    paymentRepository.save(payment);
                }
            });
            nextStatus = OrderStatus.REFUNDED;
        }

        order.setStatus(nextStatus);
        Order saved = orderRepository.saveAndFlush(order);
        orderEventRepository.save(new OrderEvent(saved, previous, nextStatus, actorType, actorId, note));
        return toOrderResponse(saved);
    }

    private OrderResponse toOrderResponse(Order order) {
        List<OrderItem> items = orderItemRepository.findByOrderId(order.getId());
        List<OrderEvent> events = orderEventRepository.findByOrderIdOrderByCreatedAtAsc(order.getId());
        return OrderResponse.from(order, items, events);
    }

    private String generateOrderNumber() {
        String datePart = LocalDate.now(ZoneOffset.UTC).format(DATE_FMT);
        String randomPart = UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase(Locale.ROOT);
        return "ORD-" + datePart + "-" + randomPart;
    }
}

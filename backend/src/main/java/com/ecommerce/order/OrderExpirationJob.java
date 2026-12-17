package com.ecommerce.order;

import com.ecommerce.inventory.InventoryReservation;
import com.ecommerce.inventory.InventoryReservationRepository;
import com.ecommerce.inventory.ReservationStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Component
public class OrderExpirationJob {

    private static final Logger log = LoggerFactory.getLogger(OrderExpirationJob.class);

    private final InventoryReservationRepository reservationRepository;
    private final OrderService orderService;

    public OrderExpirationJob(InventoryReservationRepository reservationRepository, OrderService orderService) {
        this.reservationRepository = reservationRepository;
        this.orderService = orderService;
    }

    @Scheduled(fixedDelay = 60_000)
    public void releaseExpiredReservations() {
        List<InventoryReservation> expired = reservationRepository
                .findByStatusAndExpiresAtBefore(ReservationStatus.ACTIVE, Instant.now());
        if (expired.isEmpty()) {
            return;
        }
        Set<Long> orderIds = expired.stream()
                .map(r -> r.getOrder().getId())
                .collect(Collectors.toSet());
        for (Long orderId : orderIds) {
            try {
                orderService.expireUnpaidOrder(orderId);
            } catch (Exception ex) {
                log.warn("Failed to expire reservation for orderId={}: {}", orderId, ex.getMessage());
            }
        }
    }
}

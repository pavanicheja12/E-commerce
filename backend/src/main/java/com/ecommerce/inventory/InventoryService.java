package com.ecommerce.inventory;

import com.ecommerce.catalog.ProductCacheStore;
import com.ecommerce.common.exception.InsufficientStockException;
import com.ecommerce.common.exception.ResourceNotFoundException;
import com.ecommerce.config.AppProperties;
import com.ecommerce.inventory.dto.InventoryResponse;
import com.ecommerce.inventory.dto.UpdateInventoryRequest;
import com.ecommerce.order.Order;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;

@Service
public class InventoryService {

    public record ReservationLine(Long productId, int quantity) {
    }

    private final InventoryRepository inventoryRepository;
    private final InventoryReservationRepository reservationRepository;
    private final ProductCacheStore productCacheStore;
    private final AppProperties appProperties;

    public InventoryService(
            InventoryRepository inventoryRepository,
            InventoryReservationRepository reservationRepository,
            ProductCacheStore productCacheStore,
            AppProperties appProperties
    ) {
        this.inventoryRepository = inventoryRepository;
        this.reservationRepository = reservationRepository;
        this.productCacheStore = productCacheStore;
        this.appProperties = appProperties;
    }

    @Transactional(readOnly = true)
    public Page<InventoryResponse> listInventory(Pageable pageable) {
        return inventoryRepository.findAll(pageable).map(InventoryResponse::from);
    }

    @Transactional(readOnly = true)
    public List<InventoryResponse> listLowStockAlerts() {
        return inventoryRepository.findLowStockItems().stream()
                .map(InventoryResponse::from)
                .toList();
    }

    @Transactional
    public InventoryResponse updateStock(Long productId, UpdateInventoryRequest request) {
        Inventory inventory = inventoryRepository.findByProductId(productId)
                .orElseThrow(() -> new ResourceNotFoundException("Inventory", productId));
        inventory.setAvailableQty(request.availableQty());
        if (request.lowStockThreshold() != null) {
            inventory.setLowStockThreshold(request.lowStockThreshold());
        }
        Inventory saved = inventoryRepository.saveAndFlush(inventory);
        productCacheStore.evictProduct(productId);
        return InventoryResponse.from(saved);
    }

    /**
     * Reserves stock atomically using deterministic lock ordering (sorted by productId)
     * and PostgreSQL pessimistic row locks (SELECT ... FOR UPDATE) to prevent overselling
     * and eliminate lock-order deadlocks across concurrent multi-item checkouts.
     */
    @Transactional
    public void reserveStockForOrder(Order order, List<ReservationLine> lines) {
        List<ReservationLine> orderedLines = lines.stream()
                .sorted(Comparator.comparing(ReservationLine::productId))
                .toList();
        Instant expiresAt = Instant.now().plus(appProperties.inventory().reservationTtlMinutes(), ChronoUnit.MINUTES);

        for (ReservationLine line : orderedLines) {
            Inventory inventory = inventoryRepository.findByProductIdForUpdate(line.productId())
                    .orElseThrow(() -> new ResourceNotFoundException("Inventory", line.productId()));

            if (inventory.getAvailableQty() < line.quantity()) {
                throw new InsufficientStockException(
                        inventory.getProduct().getSku(),
                        line.quantity(),
                        inventory.getAvailableQty()
                );
            }

            inventory.setAvailableQty(inventory.getAvailableQty() - line.quantity());
            inventory.setReservedQty(inventory.getReservedQty() + line.quantity());
            inventoryRepository.save(inventory);

            reservationRepository.save(new InventoryReservation(
                    order,
                    inventory.getProduct(),
                    line.quantity(),
                    expiresAt
            ));
            productCacheStore.evictProduct(line.productId());
        }
    }

    /**
     * Finalizes reserved stock once payment is captured (deducts from reservedQty).
     */
    @Transactional
    public void confirmReservationsForOrder(Long orderId) {
        List<InventoryReservation> reservations = reservationRepository
                .findByOrderIdAndStatus(orderId, ReservationStatus.ACTIVE)
                .stream()
                .sorted(Comparator.comparing(r -> r.getProduct().getId()))
                .toList();

        for (InventoryReservation reservation : reservations) {
            Inventory inventory = inventoryRepository.findByProductIdForUpdate(reservation.getProduct().getId())
                    .orElseThrow(() -> new ResourceNotFoundException("Inventory", reservation.getProduct().getId()));
            inventory.setReservedQty(Math.max(0, inventory.getReservedQty() - reservation.getQuantity()));
            inventoryRepository.save(inventory);

            reservation.setStatus(ReservationStatus.CONFIRMED);
            reservationRepository.save(reservation);
            productCacheStore.evictProduct(reservation.getProduct().getId());
        }
    }

    /**
     * Releases active reservations back to available stock (order cancellation or expiration).
     */
    @Transactional
    public void releaseReservationsForOrder(Long orderId, ReservationStatus targetStatus) {
        List<InventoryReservation> reservations = reservationRepository
                .findByOrderIdAndStatus(orderId, ReservationStatus.ACTIVE)
                .stream()
                .sorted(Comparator.comparing(r -> r.getProduct().getId()))
                .toList();

        for (InventoryReservation reservation : reservations) {
            Inventory inventory = inventoryRepository.findByProductIdForUpdate(reservation.getProduct().getId())
                    .orElseThrow(() -> new ResourceNotFoundException("Inventory", reservation.getProduct().getId()));
            inventory.setAvailableQty(inventory.getAvailableQty() + reservation.getQuantity());
            inventory.setReservedQty(Math.max(0, inventory.getReservedQty() - reservation.getQuantity()));
            inventoryRepository.save(inventory);

            reservation.setStatus(targetStatus);
            reservationRepository.save(reservation);
            productCacheStore.evictProduct(reservation.getProduct().getId());
        }
    }

    /**
     * Restores stock when a paid order is cancelled/refunded after reservation confirmation.
     */
    @Transactional
    public void restockConfirmedItems(List<ReservationLine> lines) {
        List<ReservationLine> orderedLines = lines.stream()
                .sorted(Comparator.comparing(ReservationLine::productId))
                .toList();
        for (ReservationLine line : orderedLines) {
            Inventory inventory = inventoryRepository.findByProductIdForUpdate(line.productId())
                    .orElseThrow(() -> new ResourceNotFoundException("Inventory", line.productId()));
            inventory.setAvailableQty(inventory.getAvailableQty() + line.quantity());
            inventoryRepository.save(inventory);
            productCacheStore.evictProduct(line.productId());
        }
    }
}

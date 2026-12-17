package com.ecommerce.admin;

import com.ecommerce.admin.dto.AdminOverviewResponse;
import com.ecommerce.admin.dto.SalesAnalyticsResponse;
import com.ecommerce.order.OrderStatus;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class AdminAnalyticsService {

    private static final List<String> REVENUE_STATUSES = List.of(
            OrderStatus.PAID.name(),
            OrderStatus.PROCESSING.name(),
            OrderStatus.SHIPPED.name(),
            OrderStatus.DELIVERED.name()
    );

    @PersistenceContext
    private EntityManager entityManager;

    @Transactional(readOnly = true)
    public AdminOverviewResponse getOverview() {
        BigDecimal totalRevenue = (BigDecimal) entityManager.createNativeQuery(
                        "SELECT COALESCE(SUM(total_amount), 0) FROM orders WHERE status IN (:statuses)")
                .setParameter("statuses", REVENUE_STATUSES)
                .getSingleResult();

        long totalOrders = ((Number) entityManager.createNativeQuery(
                        "SELECT COUNT(*) FROM orders")
                .getSingleResult()).longValue();

        long pendingOrders = ((Number) entityManager.createNativeQuery(
                        "SELECT COUNT(*) FROM orders WHERE status = :status")
                .setParameter("status", OrderStatus.PENDING_PAYMENT.name())
                .getSingleResult()).longValue();

        long paidOrders = ((Number) entityManager.createNativeQuery(
                        "SELECT COUNT(*) FROM orders WHERE status IN (:statuses)")
                .setParameter("statuses", REVENUE_STATUSES)
                .getSingleResult()).longValue();

        long totalCustomers = ((Number) entityManager.createNativeQuery(
                        "SELECT COUNT(*) FROM users u JOIN roles r ON u.role_id = r.id WHERE r.name = 'ROLE_CUSTOMER'")
                .getSingleResult()).longValue();

        long activeProducts = ((Number) entityManager.createNativeQuery(
                        "SELECT COUNT(*) FROM products WHERE active = TRUE AND deleted_at IS NULL")
                .getSingleResult()).longValue();

        long lowStockCount = ((Number) entityManager.createNativeQuery(
                        "SELECT COUNT(*) FROM inventory WHERE available_qty <= low_stock_threshold")
                .getSingleResult()).longValue();

        return new AdminOverviewResponse(
                totalRevenue.setScale(2, RoundingMode.HALF_UP),
                totalOrders,
                pendingOrders,
                paidOrders,
                totalCustomers,
                activeProducts,
                lowStockCount
        );
    }

    @Transactional(readOnly = true)
    @SuppressWarnings("unchecked")
    public SalesAnalyticsResponse getSalesAnalytics(int days) {
        int clampedDays = Math.max(1, Math.min(days, 365));
        Instant cutoff = Instant.now().minus(clampedDays, ChronoUnit.DAYS);

        List<Object[]> dailyRows = entityManager.createNativeQuery(
                        "SELECT TO_CHAR(DATE_TRUNC('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day, " +
                        "COALESCE(SUM(total_amount), 0) AS revenue, COUNT(*) AS cnt " +
                        "FROM orders " +
                        "WHERE status IN (:statuses) AND created_at >= :cutoff " +
                        "GROUP BY DATE_TRUNC('day', created_at AT TIME ZONE 'UTC') " +
                        "ORDER BY DATE_TRUNC('day', created_at AT TIME ZONE 'UTC') ASC")
                .setParameter("statuses", REVENUE_STATUSES)
                .setParameter("cutoff", cutoff)
                .getResultList();

        List<SalesAnalyticsResponse.DailySalesPoint> dailyPoints = dailyRows.stream()
                .map(row -> new SalesAnalyticsResponse.DailySalesPoint(
                        (String) row[0],
                        ((BigDecimal) row[1]).setScale(2, RoundingMode.HALF_UP),
                        ((Number) row[2]).longValue()
                ))
                .toList();

        BigDecimal windowRevenue = dailyPoints.stream()
                .map(SalesAnalyticsResponse.DailySalesPoint::revenue)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        long windowOrderCount = dailyPoints.stream()
                .mapToLong(SalesAnalyticsResponse.DailySalesPoint::orderCount)
                .sum();
        BigDecimal avgOrderValue = windowOrderCount > 0
                ? windowRevenue.divide(BigDecimal.valueOf(windowOrderCount), 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        List<Object[]> topRows = entityManager.createNativeQuery(
                        "SELECT oi.product_id, oi.sku_snapshot, oi.product_name_snapshot, " +
                        "COALESCE(SUM(oi.quantity), 0) AS units_sold, COALESCE(SUM(oi.line_total), 0) AS rev " +
                        "FROM order_items oi " +
                        "JOIN orders o ON oi.order_id = o.id " +
                        "WHERE o.status IN (:statuses) AND o.created_at >= :cutoff " +
                        "GROUP BY oi.product_id, oi.sku_snapshot, oi.product_name_snapshot " +
                        "ORDER BY rev DESC " +
                        "LIMIT 10")
                .setParameter("statuses", REVENUE_STATUSES)
                .setParameter("cutoff", cutoff)
                .getResultList();

        List<SalesAnalyticsResponse.TopProductMetric> topProducts = topRows.stream()
                .map(row -> new SalesAnalyticsResponse.TopProductMetric(
                        ((Number) row[0]).longValue(),
                        (String) row[1],
                        (String) row[2],
                        ((Number) row[3]).longValue(),
                        ((BigDecimal) row[4]).setScale(2, RoundingMode.HALF_UP)
                ))
                .toList();

        List<Object[]> statusRows = entityManager.createNativeQuery(
                        "SELECT status, COUNT(*) FROM orders GROUP BY status ORDER BY status")
                .getResultList();
        Map<String, Long> ordersByStatus = new LinkedHashMap<>();
        for (Object[] row : statusRows) {
            ordersByStatus.put((String) row[0], ((Number) row[1]).longValue());
        }

        return new SalesAnalyticsResponse(
                clampedDays,
                windowRevenue,
                windowOrderCount,
                avgOrderValue,
                dailyPoints,
                topProducts,
                ordersByStatus
        );
    }
}

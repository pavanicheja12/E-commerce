package com.ecommerce.admin.dto;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

public record SalesAnalyticsResponse(
        int windowDays,
        BigDecimal windowRevenue,
        long windowOrderCount,
        BigDecimal averageOrderValue,
        List<DailySalesPoint> dailySales,
        List<TopProductMetric> topProducts,
        Map<String, Long> ordersByStatus
) {
    public record DailySalesPoint(
            String date,
            BigDecimal revenue,
            long orderCount
    ) {
    }

    public record TopProductMetric(
            Long productId,
            String sku,
            String productName,
            long unitsSold,
            BigDecimal revenue
    ) {
    }
}

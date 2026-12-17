package com.ecommerce.admin.dto;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

public record AdminOverviewResponse(
        BigDecimal totalRevenue,
        long totalOrders,
        long pendingOrders,
        long paidOrFulfilledOrders,
        long totalCustomers,
        long activeProducts,
        long lowStockItemsCount
) {
}

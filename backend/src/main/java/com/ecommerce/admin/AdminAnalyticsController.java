package com.ecommerce.admin;

import com.ecommerce.admin.dto.AdminOverviewResponse;
import com.ecommerce.admin.dto.SalesAnalyticsResponse;
import com.ecommerce.common.api.ApiResponse;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/analytics")
@PreAuthorize("hasRole('ADMIN')")
public class AdminAnalyticsController {

    private final AdminAnalyticsService analyticsService;

    public AdminAnalyticsController(AdminAnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/overview")
    public ApiResponse<AdminOverviewResponse> overview() {
        return ApiResponse.ok(analyticsService.getOverview());
    }

    @GetMapping("/sales")
    public ApiResponse<SalesAnalyticsResponse> sales(@RequestParam(defaultValue = "30") int days) {
        return ApiResponse.ok(analyticsService.getSalesAnalytics(days));
    }
}

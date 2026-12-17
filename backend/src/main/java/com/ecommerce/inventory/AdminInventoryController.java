package com.ecommerce.inventory;

import com.ecommerce.common.api.ApiResponse;
import com.ecommerce.inventory.dto.InventoryResponse;
import com.ecommerce.inventory.dto.UpdateInventoryRequest;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/admin/inventory")
@PreAuthorize("hasRole('ADMIN')")
public class AdminInventoryController {

    private final InventoryService inventoryService;

    public AdminInventoryController(InventoryService inventoryService) {
        this.inventoryService = inventoryService;
    }

    @GetMapping
    public ApiResponse<Page<InventoryResponse>> listInventory(@PageableDefault(size = 20) Pageable pageable) {
        return ApiResponse.ok(inventoryService.listInventory(pageable));
    }

    @GetMapping("/low-stock")
    public ApiResponse<List<InventoryResponse>> lowStockAlerts() {
        return ApiResponse.ok(inventoryService.listLowStockAlerts());
    }

    @PutMapping("/{productId}")
    public ApiResponse<InventoryResponse> updateStock(
            @PathVariable Long productId,
            @Valid @RequestBody UpdateInventoryRequest request
    ) {
        return ApiResponse.ok(inventoryService.updateStock(productId, request));
    }
}

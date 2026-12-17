package com.ecommerce.user;

import com.ecommerce.common.api.ApiResponse;
import com.ecommerce.common.exception.ConflictException;
import com.ecommerce.common.exception.ResourceNotFoundException;
import com.ecommerce.security.UserPrincipal;
import com.ecommerce.user.dto.UpdateCustomerStatusRequest;
import com.ecommerce.user.dto.UserResponse;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/customers")
@PreAuthorize("hasRole('ADMIN')")
public class AdminCustomerController {

    private final UserRepository userRepository;

    public AdminCustomerController(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public ApiResponse<Page<UserResponse>> listCustomers(@PageableDefault(size = 20) Pageable pageable) {
        Page<UserResponse> page = userRepository
                .findByRoleNameOrderByCreatedAtDesc(RoleName.ROLE_CUSTOMER, pageable)
                .map(UserResponse::from);
        return ApiResponse.ok(page);
    }

    @PatchMapping("/{id}/status")
    @Transactional
    public ApiResponse<UserResponse> updateCustomerStatus(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal adminPrincipal,
            @Valid @RequestBody UpdateCustomerStatusRequest request
    ) {
        if (id.equals(adminPrincipal.getId())) {
            throw new ConflictException("SELF_DEACTIVATION_FORBIDDEN", "Administrators cannot change their own active status");
        }
        User user = userRepository.findById(id)
                .filter(u -> u.getRole().getName() == RoleName.ROLE_CUSTOMER)
                .orElseThrow(() -> new ResourceNotFoundException("Customer", id));
        user.setActive(request.active());
        return ApiResponse.ok(UserResponse.from(userRepository.saveAndFlush(user)));
    }
}

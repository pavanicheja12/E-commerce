package com.ecommerce.cart;

import com.ecommerce.cart.dto.AddCartItemRequest;
import com.ecommerce.cart.dto.CartResponse;
import com.ecommerce.catalog.Category;
import com.ecommerce.catalog.Product;
import com.ecommerce.catalog.ProductRepository;
import com.ecommerce.common.exception.InsufficientStockException;
import com.ecommerce.inventory.Inventory;
import com.ecommerce.inventory.InventoryRepository;
import com.ecommerce.user.Role;
import com.ecommerce.user.RoleName;
import com.ecommerce.user.User;
import com.ecommerce.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CartServiceTest {

    @Mock
    private CartRepository cartRepository;
    @Mock
    private CartItemRepository cartItemRepository;
    @Mock
    private ProductRepository productRepository;
    @Mock
    private InventoryRepository inventoryRepository;
    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private CartService cartService;

    @Test
    void calculatesCartTotalsAndTaxAccurately() {
        User user = new User(new Role(RoleName.ROLE_CUSTOMER), "c@example.com", "hash", "Customer", null);
        ReflectionTestUtils.setField(user, "id", 1L);
        Cart cart = new Cart(user);
        ReflectionTestUtils.setField(cart, "id", 10L);

        Category cat = new Category(null, "Gear", "gear", null);
        Product product = new Product(cat, "SKU-1", "Mechanical Keyboard", "mech-kb", null, new BigDecimal("125.00"), null);
        ReflectionTestUtils.setField(product, "id", 100L);
        Inventory inv = new Inventory(product, 12, 3);
        CartItem item = new CartItem(cart, product, 2, new BigDecimal("125.00"));
        ReflectionTestUtils.setField(item, "id", 50L);

        when(cartRepository.findByUserId(1L)).thenReturn(Optional.of(cart));
        when(productRepository.findByIdAndDeletedAtIsNull(100L)).thenReturn(Optional.of(product));
        when(inventoryRepository.findByProductId(100L)).thenReturn(Optional.of(inv));
        when(cartItemRepository.findByCartIdAndProductId(10L, 100L)).thenReturn(Optional.empty());
        when(cartItemRepository.saveAndFlush(any(CartItem.class))).thenReturn(item);
        when(cartItemRepository.findByCartIdOrderByIdAsc(10L)).thenReturn(List.of(item));
        when(inventoryRepository.findByProductIdIn(List.of(100L))).thenReturn(List.of(inv));

        CartResponse response = cartService.addItem(1L, new AddCartItemRequest(100L, 2));

        assertThat(response.totalItems()).isEqualTo(2);
        assertThat(response.subtotal()).isEqualByComparingTo("250.00");
        assertThat(response.estimatedTax()).isEqualByComparingTo("20.00");
        assertThat(response.estimatedTotal()).isEqualByComparingTo("270.00");
    }

    @Test
    void rejectsAddingQuantityExceedingAvailableInventory() {
        User user = new User(new Role(RoleName.ROLE_CUSTOMER), "c@example.com", "hash", "Customer", null);
        ReflectionTestUtils.setField(user, "id", 1L);
        Cart cart = new Cart(user);
        ReflectionTestUtils.setField(cart, "id", 10L);

        Category cat = new Category(null, "Gear", "gear", null);
        Product product = new Product(cat, "SKU-LOW", "Limited Mouse", "limited-mouse", null, new BigDecimal("80.00"), null);
        ReflectionTestUtils.setField(product, "id", 101L);
        Inventory inv = new Inventory(product, 1, 2);

        when(cartRepository.findByUserId(1L)).thenReturn(Optional.of(cart));
        when(productRepository.findByIdAndDeletedAtIsNull(101L)).thenReturn(Optional.of(product));
        when(inventoryRepository.findByProductId(101L)).thenReturn(Optional.of(inv));
        when(cartItemRepository.findByCartIdAndProductId(10L, 101L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> cartService.addItem(1L, new AddCartItemRequest(101L, 3)))
                .isInstanceOf(InsufficientStockException.class);
    }
}

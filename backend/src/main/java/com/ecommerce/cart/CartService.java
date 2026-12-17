package com.ecommerce.cart;

import com.ecommerce.cart.dto.AddCartItemRequest;
import com.ecommerce.cart.dto.CartResponse;
import com.ecommerce.cart.dto.UpdateCartItemRequest;
import com.ecommerce.catalog.Product;
import com.ecommerce.catalog.ProductRepository;
import com.ecommerce.common.exception.ConflictException;
import com.ecommerce.common.exception.InsufficientStockException;
import com.ecommerce.common.exception.ResourceNotFoundException;
import com.ecommerce.inventory.Inventory;
import com.ecommerce.inventory.InventoryRepository;
import com.ecommerce.user.User;
import com.ecommerce.user.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class CartService {

    private static final BigDecimal TAX_RATE = new BigDecimal("0.08");

    private final CartRepository cartRepository;
    private final CartItemRepository cartItemRepository;
    private final ProductRepository productRepository;
    private final InventoryRepository inventoryRepository;
    private final UserRepository userRepository;

    public CartService(
            CartRepository cartRepository,
            CartItemRepository cartItemRepository,
            ProductRepository productRepository,
            InventoryRepository inventoryRepository,
            UserRepository userRepository
    ) {
        this.cartRepository = cartRepository;
        this.cartItemRepository = cartItemRepository;
        this.productRepository = productRepository;
        this.inventoryRepository = inventoryRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public CartResponse getOrCreateCart(Long userId) {
        Cart cart = resolveCart(userId);
        return buildCartResponse(cart);
    }

    @Transactional
    public CartResponse addItem(Long userId, AddCartItemRequest request) {
        Cart cart = resolveCart(userId);
        Product product = productRepository.findByIdAndDeletedAtIsNull(request.productId())
                .filter(Product::isActive)
                .orElseThrow(() -> new ResourceNotFoundException("Product", request.productId()));

        Inventory inventory = inventoryRepository.findByProductId(product.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Inventory", product.getId()));

        CartItem item = cartItemRepository.findByCartIdAndProductId(cart.getId(), product.getId())
                .orElse(null);

        int desiredQty = (item != null ? item.getQuantity() : 0) + request.quantity();
        if (desiredQty > 100) {
            throw new ConflictException("MAX_ITEM_QUANTITY_EXCEEDED", "Maximum 100 units allowed per item");
        }
        if (inventory.getAvailableQty() < desiredQty) {
            throw new InsufficientStockException(product.getSku(), desiredQty, inventory.getAvailableQty());
        }

        if (item == null) {
            item = new CartItem(cart, product, desiredQty, product.getPrice());
        } else {
            item.setQuantity(desiredQty);
            item.setUnitPriceSnapshot(product.getPrice());
        }
        cartItemRepository.saveAndFlush(item);
        return buildCartResponse(cart);
    }

    @Transactional
    public CartResponse updateItemQuantity(Long userId, Long itemId, UpdateCartItemRequest request) {
        CartItem item = cartItemRepository.findByIdAndCartUserId(itemId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("CartItem", itemId));

        Product product = item.getProduct();
        if (product.getDeletedAt() != null || !product.isActive()) {
            throw new ConflictException("PRODUCT_UNAVAILABLE", "Product is no longer available");
        }

        Inventory inventory = inventoryRepository.findByProductId(product.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Inventory", product.getId()));

        if (inventory.getAvailableQty() < request.quantity()) {
            throw new InsufficientStockException(product.getSku(), request.quantity(), inventory.getAvailableQty());
        }

        item.setQuantity(request.quantity());
        item.setUnitPriceSnapshot(product.getPrice());
        cartItemRepository.saveAndFlush(item);
        return buildCartResponse(item.getCart());
    }

    @Transactional
    public CartResponse removeItem(Long userId, Long itemId) {
        CartItem item = cartItemRepository.findByIdAndCartUserId(itemId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("CartItem", itemId));
        Cart cart = item.getCart();
        cartItemRepository.delete(item);
        cartItemRepository.flush();
        return buildCartResponse(cart);
    }

    @Transactional
    public void clearCart(Long userId) {
        cartRepository.findByUserId(userId)
                .ifPresent(cart -> cartItemRepository.deleteByCartId(cart.getId()));
    }

    private Cart resolveCart(Long userId) {
        return cartRepository.findByUserId(userId)
                .orElseGet(() -> {
                    User user = userRepository.findById(userId)
                            .orElseThrow(() -> new ResourceNotFoundException("User", userId));
                    return cartRepository.saveAndFlush(new Cart(user));
                });
    }

    private CartResponse buildCartResponse(Cart cart) {
        List<CartItem> items = cartItemRepository.findByCartIdOrderByIdAsc(cart.getId());
        List<Long> productIds = items.stream().map(i -> i.getProduct().getId()).toList();
        Map<Long, Inventory> inventoryMap = productIds.isEmpty()
                ? Map.of()
                : inventoryRepository.findByProductIdIn(productIds).stream()
                        .collect(Collectors.toMap(inv -> inv.getProduct().getId(), Function.identity()));

        List<CartResponse.CartItemResponse> itemDtos = items.stream().map(item -> {
            Product product = item.getProduct();
            BigDecimal currentPrice = product.getPrice();
            BigDecimal lineTotal = currentPrice
                    .multiply(BigDecimal.valueOf(item.getQuantity()))
                    .setScale(2, RoundingMode.HALF_UP);
            int available = inventoryMap.containsKey(product.getId())
                    ? inventoryMap.get(product.getId()).getAvailableQty()
                    : 0;
            return new CartResponse.CartItemResponse(
                    item.getId(),
                    product.getId(),
                    product.getSku(),
                    product.getName(),
                    product.getImageUrl(),
                    currentPrice,
                    item.getQuantity(),
                    lineTotal,
                    available
            );
        }).toList();

        BigDecimal subtotal = itemDtos.stream()
                .map(CartResponse.CartItemResponse::lineTotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal estimatedTax = subtotal.multiply(TAX_RATE).setScale(2, RoundingMode.HALF_UP);
        BigDecimal estimatedTotal = subtotal.add(estimatedTax).setScale(2, RoundingMode.HALF_UP);
        int totalItems = itemDtos.stream().mapToInt(CartResponse.CartItemResponse::quantity).sum();

        return new CartResponse(cart.getId(), itemDtos, totalItems, subtotal, estimatedTax, estimatedTotal);
    }
}

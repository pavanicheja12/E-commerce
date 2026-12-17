package com.ecommerce.order;

import com.ecommerce.cart.CartService;
import com.ecommerce.cart.dto.AddCartItemRequest;
import com.ecommerce.catalog.CatalogService;
import com.ecommerce.catalog.dto.CategoryRequest;
import com.ecommerce.catalog.dto.CategoryResponse;
import com.ecommerce.catalog.dto.ProductRequest;
import com.ecommerce.catalog.dto.ProductResponse;
import com.ecommerce.common.exception.InsufficientStockException;
import com.ecommerce.inventory.Inventory;
import com.ecommerce.inventory.InventoryRepository;
import com.ecommerce.order.dto.OrderResponse;
import com.ecommerce.order.dto.PlaceOrderRequest;
import com.ecommerce.user.Role;
import com.ecommerce.user.RoleName;
import com.ecommerce.user.RoleRepository;
import com.ecommerce.user.User;
import com.ecommerce.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Testcontainers
@ActiveProfiles("integration")
class ConcurrentCheckoutIntegrationTest {

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired
    private CatalogService catalogService;
    @Autowired
    private CartService cartService;
    @Autowired
    private OrderService orderService;
    @Autowired
    private InventoryRepository inventoryRepository;
    @Autowired
    private RoleRepository roleRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    @Test
    void preventsOversellingWhenMultipleCustomersBuyLastAvailableUnitSimultaneously() throws Exception {
        CategoryResponse cat = catalogService.createCategory(
                new CategoryRequest(null, "Limited Drops", "limited-drops", "Flash inventory", true)
        );
        ProductResponse lastUnitProduct = catalogService.createProduct(new ProductRequest(
                cat.id(), "SKU-LAST-001", "Collector Edition Monitor", "collector-edition-monitor",
                "Only 1 unit in stock", new BigDecimal("799.00"), null, 1, 1, true
        ));

        Role customerRole = roleRepository.findByName(RoleName.ROLE_CUSTOMER).orElseThrow();
        int threadCount = 5;
        List<User> buyers = new ArrayList<>();
        for (int i = 0; i < threadCount; i++) {
            User buyer = userRepository.saveAndFlush(new User(
                    customerRole,
                    "concurrent-buyer-" + i + "@example.com",
                    passwordEncoder.encode("Password123!"),
                    "Buyer " + i,
                    null
            ));
            cartService.addItem(buyer.getId(), new AddCartItemRequest(lastUnitProduct.id(), 1));
            buyers.add(buyer);
        }

        PlaceOrderRequest orderReq = new PlaceOrderRequest(
                new PlaceOrderRequest.ShippingAddress(
                        "Buyer", "100 Main St", null, "Austin", "TX", "78701", "US"
                ),
                "USD"
        );

        CountDownLatch readyLatch = new CountDownLatch(threadCount);
        CountDownLatch startGate = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(threadCount);

        List<Callable<Object>> tasks = buyers.stream().<Callable<Object>>map(buyer -> () -> {
            readyLatch.countDown();
            startGate.await(10, TimeUnit.SECONDS);
            try {
                return orderService.placeOrder(buyer.getId(), orderReq);
            } catch (InsufficientStockException ex) {
                return ex;
            }
        }).toList();

        List<Future<Object>> futures = new ArrayList<>();
        for (Callable<Object> task : tasks) {
            futures.add(pool.submit(task));
        }
        readyLatch.await(10, TimeUnit.SECONDS);
        startGate.countDown();

        int successes = 0;
        int stockConflicts = 0;
        for (Future<Object> f : futures) {
            Object outcome = f.get(15, TimeUnit.SECONDS);
            if (outcome instanceof OrderResponse) {
                successes++;
            } else if (outcome instanceof InsufficientStockException) {
                stockConflicts++;
            }
        }
        pool.shutdownNow();

        assertThat(successes).isEqualTo(1);
        assertThat(stockConflicts).isEqualTo(threadCount - 1);

        Inventory finalInventory = inventoryRepository.findByProductId(lastUnitProduct.id()).orElseThrow();
        assertThat(finalInventory.getAvailableQty()).isZero();
        assertThat(finalInventory.getReservedQty()).isEqualTo(1);
    }
}

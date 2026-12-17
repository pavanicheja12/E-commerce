package com.ecommerce.persistence;

import com.ecommerce.catalog.Category;
import com.ecommerce.catalog.CategoryRepository;
import com.ecommerce.catalog.Product;
import com.ecommerce.catalog.ProductRepository;
import com.ecommerce.inventory.Inventory;
import com.ecommerce.inventory.InventoryRepository;
import com.ecommerce.user.Role;
import com.ecommerce.user.RoleName;
import com.ecommerce.user.RoleRepository;
import com.ecommerce.user.User;
import com.ecommerce.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Testcontainers
@ActiveProfiles("integration")
class SchemaMigrationIntegrationTest {

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private InventoryRepository inventoryRepository;

    @Test
    void flywayCreatesAll13TablesAndSeedsRoles() {
        List<String> tables = jdbcTemplate.queryForList(
                "SELECT table_name FROM information_schema.tables " +
                "WHERE table_schema = 'public' AND table_name <> 'flyway_schema_history' " +
                "ORDER BY table_name",
                String.class
        );

        assertThat(tables).containsExactlyInAnyOrder(
                "roles",
                "users",
                "categories",
                "products",
                "inventory",
                "carts",
                "cart_items",
                "orders",
                "order_items",
                "order_events",
                "inventory_reservations",
                "payments",
                "payment_events"
        );

        assertThat(roleRepository.findByName(RoleName.ROLE_CUSTOMER)).isPresent();
        assertThat(roleRepository.findByName(RoleName.ROLE_ADMIN)).isPresent();
    }

    @Test
    void enforcesUniqueEmailAndNonNegativeInventoryCheckConstraints() {
        Role customerRole = roleRepository.findByName(RoleName.ROLE_CUSTOMER).orElseThrow();

        User firstUser = userRepository.saveAndFlush(
                new User(customerRole, "buyer@example.com", "$2a$10$hashplaceholdervalue", "Buyer One", "+15550001")
        );
        assertThat(firstUser.getId()).isNotNull();
        assertThat(firstUser.getCreatedAt()).isNotNull();

        assertThatThrownBy(() -> userRepository.saveAndFlush(
                new User(customerRole, "buyer@example.com", "$2a$10$hashplaceholdervalue", "Buyer Two", null)
        )).isInstanceOf(DataIntegrityViolationException.class);

        Category electronics = categoryRepository.saveAndFlush(
                new Category(null, "Electronics", "electronics", "Devices and accessories")
        );
        Product headphones = productRepository.saveAndFlush(
                new Product(electronics, "SKU-HD-100", "Studio Headphones", "studio-headphones", "Wired monitor", new BigDecimal("149.99"), null)
        );

        assertThatThrownBy(() -> inventoryRepository.saveAndFlush(
                new Inventory(headphones, -1, 5)
        )).isInstanceOf(DataIntegrityViolationException.class);
    }
}

package com.ecommerce.catalog;

import com.ecommerce.catalog.dto.CategoryRequest;
import com.ecommerce.catalog.dto.CategoryResponse;
import com.ecommerce.catalog.dto.ProductRequest;
import com.ecommerce.catalog.dto.ProductResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.test.context.ActiveProfiles;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Testcontainers
@ActiveProfiles("integration")
class CatalogIntegrationTest {

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired
    private CatalogService catalogService;

    @Test
    void createsFiltersSortsPaginatesAndSoftDeletesProducts() {
        CategoryResponse audio = catalogService.createCategory(
                new CategoryRequest(null, "Audio Hardware", "audio-hardware", "Studio monitors and DACs", true)
        );

        ProductResponse p1 = catalogService.createProduct(new ProductRequest(
                audio.id(), "SKU-DAC-01", "Reference USB DAC", "reference-usb-dac",
                "Balanced desktop DAC", new BigDecimal("299.00"), null, 15, 5, true
        ));
        ProductResponse p2 = catalogService.createProduct(new ProductRequest(
                audio.id(), "SKU-AMP-02", "Class-A Headphone Amp", "class-a-amp",
                "Discrete analog stage", new BigDecimal("499.00"), null, 8, 3, true
        ));

        Page<ProductResponse> filtered = catalogService.listProducts(
                "dac", audio.id(), null, new BigDecimal("200"), new BigDecimal("400"), true,
                PageRequest.of(0, 10, Sort.by(Sort.Direction.ASC, "price"))
        );

        assertThat(filtered.getTotalElements()).isEqualTo(1);
        assertThat(filtered.getContent().getFirst().sku()).isEqualTo("SKU-DAC-01");
        assertThat(filtered.getContent().getFirst().availableQty()).isEqualTo(15);

        catalogService.deleteProduct(p1.id());
        Page<ProductResponse> afterDelete = catalogService.listProducts(
                null, audio.id(), null, null, null, true, PageRequest.of(0, 10)
        );
        assertThat(afterDelete.getContent()).extracting(ProductResponse::id).containsExactly(p2.id());
    }
}

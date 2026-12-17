package com.ecommerce.catalog;

import com.ecommerce.catalog.dto.CategoryRequest;
import com.ecommerce.catalog.dto.CategoryResponse;
import com.ecommerce.catalog.dto.ProductRequest;
import com.ecommerce.catalog.dto.ProductResponse;
import com.ecommerce.common.exception.ConflictException;
import com.ecommerce.common.exception.ResourceNotFoundException;
import com.ecommerce.config.AppProperties;
import com.ecommerce.inventory.Inventory;
import com.ecommerce.inventory.InventoryRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class CatalogService {

    private final CategoryRepository categoryRepository;
    private final ProductRepository productRepository;
    private final InventoryRepository inventoryRepository;
    private final ProductCacheStore productCacheStore;
    private final AppProperties appProperties;

    public CatalogService(
            CategoryRepository categoryRepository,
            ProductRepository productRepository,
            InventoryRepository inventoryRepository,
            ProductCacheStore productCacheStore,
            AppProperties appProperties
    ) {
        this.categoryRepository = categoryRepository;
        this.productRepository = productRepository;
        this.inventoryRepository = inventoryRepository;
        this.productCacheStore = productCacheStore;
        this.appProperties = appProperties;
    }

    @Transactional(readOnly = true)
    public List<CategoryResponse> listActiveCategories() {
        return categoryRepository.findAllByActiveTrueOrderByNameAsc().stream()
                .map(CategoryResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<CategoryResponse> listAllCategories() {
        return categoryRepository.findAll().stream()
                .map(CategoryResponse::from)
                .toList();
    }

    @Transactional
    public CategoryResponse createCategory(CategoryRequest request) {
        if (categoryRepository.existsBySlug(request.slug())) {
            throw new ConflictException("CATEGORY_SLUG_EXISTS", "Category slug already exists: " + request.slug());
        }
        Category parent = request.parentId() != null
                ? categoryRepository.findById(request.parentId())
                        .orElseThrow(() -> new ResourceNotFoundException("Category", request.parentId()))
                : null;
        Category category = new Category(parent, request.name().trim(), request.slug().trim(), request.description());
        if (request.active() != null) {
            category.setActive(request.active());
        }
        return CategoryResponse.from(categoryRepository.saveAndFlush(category));
    }

    @Transactional
    public CategoryResponse updateCategory(Long id, CategoryRequest request) {
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Category", id));
        if (!category.getSlug().equals(request.slug()) && categoryRepository.existsBySlug(request.slug())) {
            throw new ConflictException("CATEGORY_SLUG_EXISTS", "Category slug already exists: " + request.slug());
        }
        Category parent = null;
        if (request.parentId() != null) {
            if (request.parentId().equals(id)) {
                throw new ConflictException("INVALID_PARENT_CATEGORY", "Category cannot be its own parent");
            }
            parent = categoryRepository.findById(request.parentId())
                    .orElseThrow(() -> new ResourceNotFoundException("Category", request.parentId()));
        }
        category.setParent(parent);
        category.setName(request.name().trim());
        category.setSlug(request.slug().trim());
        category.setDescription(request.description());
        if (request.active() != null) {
            category.setActive(request.active());
        }
        return CategoryResponse.from(categoryRepository.saveAndFlush(category));
    }

    @Transactional(readOnly = true)
    public Page<ProductResponse> listProducts(
            String query,
            Long categoryId,
            String categorySlug,
            BigDecimal minPrice,
            BigDecimal maxPrice,
            boolean activeOnly,
            Pageable pageable
    ) {
        Specification<Product> spec = ProductSpecification.withFilters(
                query, categoryId, categorySlug, minPrice, maxPrice, activeOnly ? Boolean.TRUE : null
        );
        Page<Product> page = productRepository.findAll(spec, pageable);
        List<Long> productIds = page.getContent().stream().map(Product::getId).toList();
        Map<Long, Inventory> inventoryMap = productIds.isEmpty()
                ? Map.of()
                : inventoryRepository.findByProductIdIn(productIds).stream()
                        .collect(Collectors.toMap(inv -> inv.getProduct().getId(), Function.identity()));

        return page.map(product -> ProductResponse.from(product, inventoryMap.get(product.getId())));
    }

    @Transactional(readOnly = true)
    public ProductResponse getProductById(Long id, boolean includeInactive) {
        if (!includeInactive) {
            var cached = productCacheStore.getProduct(id);
            if (cached.isPresent() && cached.get().active()) {
                return cached.get();
            }
        }
        Product product = productRepository.findByIdAndDeletedAtIsNull(id)
                .filter(p -> includeInactive || p.isActive())
                .orElseThrow(() -> new ResourceNotFoundException("Product", id));
        Inventory inventory = inventoryRepository.findByProductId(product.getId()).orElse(null);
        ProductResponse response = ProductResponse.from(product, inventory);
        if (product.isActive()) {
            productCacheStore.putProduct(response);
        }
        return response;
    }

    @Transactional
    public ProductResponse createProduct(ProductRequest request) {
        if (productRepository.existsBySku(request.sku().trim())) {
            throw new ConflictException("SKU_ALREADY_EXISTS", "Product SKU already exists: " + request.sku());
        }
        if (productRepository.existsBySlug(request.slug().trim())) {
            throw new ConflictException("SLUG_ALREADY_EXISTS", "Product slug already exists: " + request.slug());
        }
        Category category = categoryRepository.findById(request.categoryId())
                .orElseThrow(() -> new ResourceNotFoundException("Category", request.categoryId()));

        Product product = new Product(
                category,
                request.sku().trim(),
                request.name().trim(),
                request.slug().trim(),
                request.description(),
                request.price(),
                request.imageUrl() != null && !request.imageUrl().isBlank() ? request.imageUrl().trim() : null
        );
        if (request.active() != null) {
            product.setActive(request.active());
        }
        Product savedProduct = productRepository.saveAndFlush(product);

        int initialStock = request.initialStock() != null ? request.initialStock() : 0;
        int threshold = request.lowStockThreshold() != null
                ? request.lowStockThreshold()
                : appProperties.inventory().defaultLowStockThreshold();
        Inventory savedInventory = inventoryRepository.saveAndFlush(new Inventory(savedProduct, initialStock, threshold));

        ProductResponse response = ProductResponse.from(savedProduct, savedInventory);
        if (savedProduct.isActive()) {
            productCacheStore.putProduct(response);
        }
        return response;
    }

    @Transactional
    public ProductResponse updateProduct(Long id, ProductRequest request) {
        Product product = productRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new ResourceNotFoundException("Product", id));
        if (!product.getSlug().equals(request.slug().trim()) && productRepository.existsBySlug(request.slug().trim())) {
            throw new ConflictException("SLUG_ALREADY_EXISTS", "Product slug already exists: " + request.slug());
        }
        Category category = categoryRepository.findById(request.categoryId())
                .orElseThrow(() -> new ResourceNotFoundException("Category", request.categoryId()));

        product.setCategory(category);
        product.setName(request.name().trim());
        product.setSlug(request.slug().trim());
        product.setDescription(request.description());
        product.setPrice(request.price());
        product.setImageUrl(request.imageUrl() != null && !request.imageUrl().isBlank() ? request.imageUrl().trim() : null);
        if (request.active() != null) {
            product.setActive(request.active());
        }
        Product saved = productRepository.saveAndFlush(product);
        Inventory inventory = inventoryRepository.findByProductId(saved.getId()).orElse(null);

        productCacheStore.evictProduct(id);
        return ProductResponse.from(saved, inventory);
    }

    @Transactional
    public void deleteProduct(Long id) {
        Product product = productRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new ResourceNotFoundException("Product", id));
        product.setDeletedAt(Instant.now());
        product.setActive(false);
        productRepository.saveAndFlush(product);
        productCacheStore.evictProduct(id);
    }
}

-- V1__init_schema.sql
-- Core relational schema for ApexCommerce (13 tables)

-- 1. Roles
CREATE TABLE roles (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name        VARCHAR(32) NOT NULL UNIQUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Users
CREATE TABLE users (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    role_id       BIGINT       NOT NULL REFERENCES roles(id),
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name     VARCHAR(150) NOT NULL,
    phone         VARCHAR(32),
    active        BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_role_id ON users(role_id);

-- 3. Categories
CREATE TABLE categories (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    parent_id   BIGINT       REFERENCES categories(id) ON DELETE SET NULL,
    name        VARCHAR(120) NOT NULL,
    slug        VARCHAR(140) NOT NULL UNIQUE,
    description TEXT,
    active      BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_categories_parent ON categories(parent_id);

-- 4. Products
CREATE TABLE products (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_id BIGINT         NOT NULL REFERENCES categories(id),
    sku         VARCHAR(64)    NOT NULL UNIQUE,
    name        VARCHAR(200)   NOT NULL,
    slug        VARCHAR(220)   NOT NULL UNIQUE,
    description TEXT,
    price       NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
    image_url   VARCHAR(512),
    active      BOOLEAN        NOT NULL DEFAULT TRUE,
    deleted_at  TIMESTAMPTZ,
    created_at  TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_products_category_active ON products(category_id, active) WHERE deleted_at IS NULL;
CREATE INDEX idx_products_active_created ON products(active, created_at DESC) WHERE deleted_at IS NULL;

-- 5. Inventory
CREATE TABLE inventory (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id          BIGINT      NOT NULL UNIQUE REFERENCES products(id) ON DELETE CASCADE,
    available_qty       INTEGER     NOT NULL CHECK (available_qty >= 0),
    reserved_qty        INTEGER     NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
    low_stock_threshold INTEGER     NOT NULL DEFAULT 10 CHECK (low_stock_threshold >= 0),
    version             BIGINT      NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_inventory_low_stock ON inventory(available_qty) WHERE available_qty <= low_stock_threshold;

-- 6. Carts
CREATE TABLE carts (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id    BIGINT      NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Cart Items
CREATE TABLE cart_items (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cart_id             BIGINT         NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
    product_id          BIGINT         NOT NULL REFERENCES products(id),
    quantity            INTEGER        NOT NULL CHECK (quantity > 0),
    unit_price_snapshot NUMERIC(12, 2) NOT NULL CHECK (unit_price_snapshot >= 0),
    created_at          TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_cart_items_cart_product UNIQUE (cart_id, product_id)
);

CREATE INDEX idx_cart_items_product ON cart_items(product_id);

-- 8. Orders
CREATE TABLE orders (
    id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_number          VARCHAR(40)    NOT NULL UNIQUE,
    user_id               BIGINT         NOT NULL REFERENCES users(id),
    status                VARCHAR(32)    NOT NULL,
    subtotal_amount       NUMERIC(12, 2) NOT NULL CHECK (subtotal_amount >= 0),
    tax_amount            NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
    total_amount          NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
    currency              VARCHAR(3)     NOT NULL DEFAULT 'USD',
    shipping_address_json JSONB          NOT NULL,
    version               BIGINT         NOT NULL DEFAULT 0,
    created_at            TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_orders_user_created ON orders(user_id, created_at DESC);
CREATE INDEX idx_orders_status ON orders(status);

-- 9. Order Items
CREATE TABLE order_items (
    id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id              BIGINT         NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id            BIGINT         NOT NULL REFERENCES products(id),
    sku_snapshot          VARCHAR(64)    NOT NULL,
    product_name_snapshot VARCHAR(200)   NOT NULL,
    unit_price            NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    quantity              INTEGER        NOT NULL CHECK (quantity > 0),
    line_total            NUMERIC(12, 2) NOT NULL CHECK (line_total >= 0),
    created_at            TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_order_items_order ON order_items(order_id);

-- 10. Order Events (Audit timeline of status transitions)
CREATE TABLE order_events (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id    BIGINT      NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    from_status VARCHAR(32),
    to_status   VARCHAR(32) NOT NULL,
    actor_type  VARCHAR(24) NOT NULL,
    actor_id    BIGINT,
    note        VARCHAR(500),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_order_events_order_created ON order_events(order_id, created_at);

-- 11. Inventory Reservations
CREATE TABLE inventory_reservations (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id   BIGINT      NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id BIGINT      NOT NULL REFERENCES products(id),
    quantity   INTEGER     NOT NULL CHECK (quantity > 0),
    status     VARCHAR(24) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_res_order_status ON inventory_reservations(order_id, status);
CREATE INDEX idx_res_active_expires ON inventory_reservations(expires_at) WHERE status = 'ACTIVE';

-- 12. Payments
CREATE TABLE payments (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id           BIGINT         NOT NULL REFERENCES orders(id),
    provider           VARCHAR(32)    NOT NULL,
    gateway_order_id   VARCHAR(128)   UNIQUE,
    gateway_payment_id VARCHAR(128)   UNIQUE,
    idempotency_key    VARCHAR(128)   NOT NULL UNIQUE,
    amount             NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    currency           VARCHAR(3)     NOT NULL DEFAULT 'USD',
    status             VARCHAR(32)    NOT NULL,
    failure_reason     VARCHAR(500),
    created_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_payments_order ON payments(order_id);

-- 13. Payment Events (Idempotent webhook event ledger)
CREATE TABLE payment_events (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    payment_id        BIGINT       REFERENCES payments(id) ON DELETE SET NULL,
    provider_event_id VARCHAR(128) NOT NULL UNIQUE,
    event_type        VARCHAR(64)  NOT NULL,
    payload_hash      VARCHAR(64)  NOT NULL,
    processed_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_payment_events_payment ON payment_events(payment_id);

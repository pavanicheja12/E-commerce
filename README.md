# ApexCommerce — Production-Style E-Commerce Backend & Admin Console

A modular, transactional e-commerce backend built with **Java 21**, **Spring Boot 3.4**, **PostgreSQL 16**, **Redis 7**, **Flyway**, **JWT Security**, and **Testcontainers**, paired with a **React + TypeScript** admin dashboard.

---

## Architecture Overview

```
[ React + TypeScript Admin Dashboard (:3000) ]
                     │ REST (Authorization: Bearer <JWT>)
                     ▼
[ Spring Boot 3.4 API (:8080, Java 21) ]
  ├── SecurityConfig & JwtAuthenticationFilter (Stateless JWT + RBAC)
  ├── CatalogService (Search, Specifications, Pagination, Redis Cache)
  ├── InventoryService (SELECT ... FOR UPDATE Pessimistic Locks + Reservations)
  ├── CartService & OrderService (ACID Checkout, Order State Machine, Audit Events)
  └── PaymentService (Idempotency-Key, HMAC-SHA256 Verification, Deduplicated Webhooks)
         │                               │
         ▼                               ▼
[ PostgreSQL 16 ]                 [ Redis 7 ]
  - 13 normalized tables            - Product detail read-through cache
  - Flyway schema migrations        - JWT logout revocation blocklist (TTL)
```

---

## Database Schema (13 Tables)

Managed via Flyway (`backend/src/main/resources/db/migration/V1__init_schema.sql` & `V2__seed_roles.sql`):

- **Identity & RBAC**: `roles`, `users`
- **Catalog & Stock**: `categories`, `products`, `inventory`, `inventory_reservations`
- **Shopping Cart**: `carts`, `cart_items`
- **Orders & Audit**: `orders`, `order_items`, `order_events`
- **Payments & Webhooks**: `payments`, `payment_events`

Key safeguards: `CHECK (available_qty >= 0)`, `CHECK (reserved_qty >= 0)`, `CHECK (price >= 0)`, `UNIQUE` constraints on `users.email`, `products.sku`, `orders.order_number`, `payments.idempotency_key`, and `payment_events.provider_event_id`.

---

## REST API Reference

| Area | Method & Path | Access |
|---|---|---|
| Health | `GET /api/v1/health`, `GET /actuator/health` | Public |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/admin/bootstrap` | Public |
| Auth / Profile | `POST /api/auth/logout`, `GET /api/users/me`, `PUT /api/users/me` | Authenticated |
| Catalog | `GET /api/categories`, `GET /api/products`, `GET /api/products/{id}` | Public |
| Cart | `GET /api/cart`, `POST /api/cart/items`, `PUT /api/cart/items/{id}`, `DELETE /api/cart/items/{id}` | Authenticated |
| Orders | `POST /api/orders`, `GET /api/orders`, `GET /api/orders/{id}`, `POST /api/orders/{id}/cancel` | Authenticated |
| Payments | `POST /api/payments/create`, `POST /api/payments/verify` | Authenticated |
| Webhooks | `POST /api/payments/webhook` | HMAC Signature (`X-Webhook-Signature`) |
| Admin | `/api/admin/products/**`, `/api/admin/categories/**`, `/api/admin/inventory/**`, `/api/admin/orders/**`, `/api/admin/customers/**`, `/api/admin/analytics/**` | `ROLE_ADMIN` |

Import [`docs/postman_collection.json`](docs/postman_collection.json) into Postman for ready-to-run requests.

---

## Setup & Running Locally

### Option 1: Full Stack via Docker Compose

1. Create a `.env` file at the repository root (referencing `backend/.env.example`) with `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET` (at least 32 bytes), and `ADMIN_BOOTSTRAP_TOKEN`.
2. Start PostgreSQL, Redis, the Spring Boot API, and the Nginx React Admin Dashboard:
   ```bash
   docker compose up --build
   ```
3. Open the Admin Dashboard at `http://localhost:3000` (use **First-Time Setup** with your `ADMIN_BOOTSTRAP_TOKEN` to create the initial admin account).

### Option 2: Local Dev (Maven + Vite)

```bash
# 1. Start PostgreSQL 16 and Redis 7, export variables from backend/.env.example
cd backend && mvn spring-boot:run

# 2. In another terminal at repository root
npm install && npm run dev
```

---

## Running Tests

### Backend Unit & Testcontainers Integration Suite
Requires **Java 21**, **Maven 3.9+**, and **Docker** (for PostgreSQL 16 Testcontainers):
```bash
cd backend && mvn test
```
Covered test suites:
- `HealthControllerTest` & `GlobalExceptionHandlerTest` (WebMvc slice & error envelope contracts)
- `SchemaMigrationIntegrationTest` (Flyway migrations, Hibernate `ddl-auto: validate`, DB constraints)
- `JwtServiceTest` & `AuthIntegrationTest` (registration, login, refresh rotation, logout revocation, RBAC `403`, one-time admin bootstrap)
- `CatalogIntegrationTest` (product CRUD, search, price filtering, pagination, soft delete)
- `CartServiceTest` (line/subtotal/tax math, insufficient stock rejection)
- `ConcurrentCheckoutIntegrationTest` (simultaneous multi-thread purchase of the last available unit — asserts exactly 1 succeeds and 0 oversell)
- `OrderAndPaymentIntegrationTest` (order checkout, `Idempotency-Key` payment creation, HMAC webhook verification, duplicate webhook deduplication, cancellation/refund restocking)

### Frontend Type Check & Production Build
```bash
npm run lint
npm run build
```

---

## Key Engineering Decisions

- **Overselling & Deadlock Prevention**: `InventoryService.reserveStockForOrder` sorts line items by `productId` ascending before acquiring PostgreSQL `SELECT ... FOR UPDATE` row locks, preventing both negative stock and cross-order lock-order deadlocks.
- **Payment Idempotency & Webhook Security**: Payment creation honors unique `Idempotency-Key` constraints; client verification and webhooks enforce constant-time HMAC-SHA256 signature validation (`MessageDigest.isEqual`); duplicate gateway events are deduplicated via `payment_events.provider_event_id` unique constraint.
- **In-Memory Admin Tokens**: The React Admin Dashboard retains JWT tokens strictly in memory (never `localStorage`) and performs transparent token refresh on `401`.
- **Resilient Cache Abstraction**: `ProductCacheStore` and `TokenRevocationStore` use Redis in production and clean fallback beans when Redis is excluded in lightweight test slices.

---

## Known Limitations

- Payment integration targets sandbox order creation and HMAC signature/webhook verification (`SandboxPaymentGateway`) rather than live external HTTP calls to Razorpay/Stripe APIs.
- Redis caching and token revocation are verified via interface abstractions in DB-only integration tests; full Redis integration requires a live Redis container (included in `docker-compose.yml`).
- The React frontend focuses on the Admin Console; customer storefront flows are exposed via the REST API and Postman collection.

See [`docs/AWS_DEPLOYMENT.md`](docs/AWS_DEPLOYMENT.md) for production AWS deployment steps.

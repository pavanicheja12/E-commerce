import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';

type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAID'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';

interface CategoryRecord {
  id: number;
  parentId: number | null;
  name: string;
  slug: string;
  description: string | null;
  active: boolean;
}

interface ProductRecord {
  id: number;
  categoryId: number;
  sku: string;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  active: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface InventoryRecord {
  id: number;
  productId: number;
  availableQty: number;
  reservedQty: number;
  lowStockThreshold: number;
  version: number;
  updatedAt: string;
}

interface CustomerRecord {
  id: number;
  email: string;
  fullName: string;
  phone: string | null;
  role: string;
  active: boolean;
  createdAt: string;
}

interface OrderRecord {
  id: number;
  orderNumber: string;
  customerId: number;
  customerEmail: string;
  status: OrderStatus;
  subtotalAmount: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  shippingAddress: Record<string, string>;
  items: {
    id: number;
    productId: number;
    sku: string;
    productName: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }[];
  events: {
    id: number;
    fromStatus: OrderStatus | null;
    toStatus: OrderStatus;
    actorType: string;
    actorId: number | null;
    note: string | null;
    createdAt: string;
  }[];
  createdAt: string;
  updatedAt: string;
}

interface CartItemRecord {
  id: number;
  productId: number;
  quantity: number;
}

type PaymentStatus = 'CREATED' | 'AUTHORIZED' | 'CAPTURED' | 'FAILED' | 'REFUNDED';

interface PaymentRecord {
  id: number;
  orderId: number;
  orderNumber: string;
  provider: string;
  gatewayOrderId: string;
  gatewayPaymentId: string | null;
  idempotencyKey: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  method: string | null;
  failureReason: string | null;
  createdAt: string;
}

interface PaymentEventRecord {
  id: number;
  paymentId: number;
  providerEventId: string;
  eventType: string;
  payloadHash: string;
  createdAt: string;
}

interface StoreState {
  seq: number;
  categories: CategoryRecord[];
  products: ProductRecord[];
  inventory: InventoryRecord[];
  customers: CustomerRecord[];
  orders: OrderRecord[];
  cartItems: CartItemRecord[];
  payments: PaymentRecord[];
  paymentEvents: PaymentEventRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), '.preview-data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

function createInitialState(): StoreState {
  const now = Date.now();
  const daysAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();

  return {
    seq: 500,
    categories: [
      { id: 1, parentId: null, name: 'Audio Hardware', slug: 'audio-hardware', description: 'Studio monitors, DACs, and headphones', active: true },
      { id: 2, parentId: null, name: 'Input Devices', slug: 'input-devices', description: 'Mechanical keyboards and precision mice', active: true },
      { id: 3, parentId: null, name: 'Desk Accessories', slug: 'desk-accessories', description: 'Stands, mats, and cable management', active: true },
    ],
    products: [
      {
        id: 101,
        categoryId: 1,
        sku: 'SKU-DAC-001',
        name: 'Reference Balanced USB DAC',
        slug: 'reference-balanced-usb-dac',
        description: '32-bit desktop digital-to-analog converter with XLR output',
        price: 349.0,
        imageUrl: '/src/assets/images/product_usb_dac_1797492368606.jpg',
        active: true,
        deletedAt: null,
        createdAt: daysAgo(20),
        updatedAt: daysAgo(2),
      },
      {
        id: 102,
        categoryId: 1,
        sku: 'SKU-MON-002',
        name: 'Studio Planar Headphones',
        slug: 'studio-planar-headphones',
        description: 'Open-back planar magnetic reference headphones',
        price: 499.0,
        imageUrl: '/src/assets/images/product_planar_headphones_1797492367193.jpg',
        active: true,
        deletedAt: null,
        createdAt: daysAgo(18),
        updatedAt: daysAgo(3),
      },
      {
        id: 103,
        categoryId: 2,
        sku: 'SKU-KBD-003',
        name: 'CNC Aluminum Mechanical Keyboard',
        slug: 'cnc-aluminum-mechanical-keyboard',
        description: '75% hot-swappable gasket-mount keyboard',
        price: 219.0,
        imageUrl: '/src/assets/images/product_mechanical_keyboard_1797492368773.jpg',
        active: true,
        deletedAt: null,
        createdAt: daysAgo(14),
        updatedAt: daysAgo(1),
      },
      {
        id: 104,
        categoryId: 2,
        sku: 'SKU-MSE-004',
        name: 'Wireless Precision Mouse',
        slug: 'wireless-precision-mouse',
        description: 'Ultra-lightweight 4K polling ergonomic mouse',
        price: 129.0,
        imageUrl: '/src/assets/images/product_wireless_mouse_1797492368898.jpg',
        active: true,
        deletedAt: null,
        createdAt: daysAgo(10),
        updatedAt: daysAgo(1),
      },
      {
        id: 105,
        categoryId: 3,
        sku: 'SKU-MAT-005',
        name: 'Merino Wool Desk Mat',
        slug: 'merino-wool-desk-mat',
        description: 'Full-width acoustic desk pad with stitched edge',
        price: 68.0,
        imageUrl: '/src/assets/images/product_wool_desk_mat_1797492369090.jpg',
        active: true,
        deletedAt: null,
        createdAt: daysAgo(8),
        updatedAt: daysAgo(1),
      },
    ],
    inventory: [
      { id: 201, productId: 101, availableQty: 24, reservedQty: 1, lowStockThreshold: 8, version: 1, updatedAt: daysAgo(1) },
      { id: 202, productId: 102, availableQty: 4, reservedQty: 1, lowStockThreshold: 6, version: 2, updatedAt: daysAgo(1) },
      { id: 203, productId: 103, availableQty: 19, reservedQty: 0, lowStockThreshold: 5, version: 1, updatedAt: daysAgo(1) },
      { id: 204, productId: 104, availableQty: 3, reservedQty: 0, lowStockThreshold: 10, version: 3, updatedAt: daysAgo(1) },
      { id: 205, productId: 105, availableQty: 42, reservedQty: 0, lowStockThreshold: 10, version: 1, updatedAt: daysAgo(1) },
    ],
    customers: [
      { id: 301, email: 'claire.vance@example.com', fullName: 'Claire Vance', phone: '+1 206 555 0142', role: 'ROLE_CUSTOMER', active: true, createdAt: daysAgo(22) },
      { id: 302, email: 'marcus.chen@example.com', fullName: 'Marcus Chen', phone: '+1 415 555 0188', role: 'ROLE_CUSTOMER', active: true, createdAt: daysAgo(15) },
      { id: 303, email: 'elena.rodriguez@example.com', fullName: 'Elena Rodriguez', phone: '+1 512 555 0119', role: 'ROLE_CUSTOMER', active: true, createdAt: daysAgo(9) },
      { id: 304, email: 'devon.patel@example.com', fullName: 'Devon Patel', phone: '+1 646 555 0175', role: 'ROLE_CUSTOMER', active: false, createdAt: daysAgo(5) },
    ],
    orders: [
      {
        id: 401,
        orderNumber: 'ORD-20261210-7A91F2C0',
        customerId: 301,
        customerEmail: 'claire.vance@example.com',
        status: 'DELIVERED',
        subtotalAmount: 568.0,
        taxAmount: 45.44,
        totalAmount: 613.44,
        currency: 'USD',
        shippingAddress: { recipientName: 'Claire Vance', line1: '420 Terry Ave N', city: 'Seattle', state: 'WA', postalCode: '98109', country: 'US' },
        items: [
          { id: 1, productId: 101, sku: 'SKU-DAC-001', productName: 'Reference Balanced USB DAC', unitPrice: 349.0, quantity: 1, lineTotal: 349.0 },
          { id: 2, productId: 103, sku: 'SKU-KBD-003', productName: 'CNC Aluminum Mechanical Keyboard', unitPrice: 219.0, quantity: 1, lineTotal: 219.0 },
        ],
        events: [
          { id: 1, fromStatus: null, toStatus: 'PENDING_PAYMENT', actorType: 'CUSTOMER', actorId: 301, note: 'Order placed and inventory reserved', createdAt: daysAgo(6) },
          { id: 2, fromStatus: 'PENDING_PAYMENT', toStatus: 'PAID', actorType: 'PAYMENT_WEBHOOK', actorId: null, note: 'Payment captured via webhook', createdAt: daysAgo(6) },
          { id: 3, fromStatus: 'PAID', toStatus: 'SHIPPED', actorType: 'ADMIN', actorId: 1, note: 'Dispatched via courier', createdAt: daysAgo(5) },
          { id: 4, fromStatus: 'SHIPPED', toStatus: 'DELIVERED', actorType: 'ADMIN', actorId: 1, note: 'Delivered to recipient', createdAt: daysAgo(3) },
        ],
        createdAt: daysAgo(6),
        updatedAt: daysAgo(3),
      },
      {
        id: 402,
        orderNumber: 'ORD-20261213-3E48B11D',
        customerId: 302,
        customerEmail: 'marcus.chen@example.com',
        status: 'PROCESSING',
        subtotalAmount: 499.0,
        taxAmount: 39.92,
        totalAmount: 538.92,
        currency: 'USD',
        shippingAddress: { recipientName: 'Marcus Chen', line1: '885 Market St', city: 'San Francisco', state: 'CA', postalCode: '94103', country: 'US' },
        items: [
          { id: 3, productId: 102, sku: 'SKU-MON-002', productName: 'Studio Planar Headphones', unitPrice: 499.0, quantity: 1, lineTotal: 499.0 },
        ],
        events: [
          { id: 5, fromStatus: null, toStatus: 'PENDING_PAYMENT', actorType: 'CUSTOMER', actorId: 302, note: 'Order placed and inventory reserved', createdAt: daysAgo(3) },
          { id: 6, fromStatus: 'PENDING_PAYMENT', toStatus: 'PAID', actorType: 'CUSTOMER', actorId: 302, note: 'Payment verified', createdAt: daysAgo(3) },
          { id: 7, fromStatus: 'PAID', toStatus: 'PROCESSING', actorType: 'ADMIN', actorId: 1, note: 'Packing order', createdAt: daysAgo(2) },
        ],
        createdAt: daysAgo(3),
        updatedAt: daysAgo(2),
      },
      {
        id: 403,
        orderNumber: 'ORD-20261215-9C22D40A',
        customerId: 303,
        customerEmail: 'elena.rodriguez@example.com',
        status: 'PAID',
        subtotalAmount: 265.0,
        taxAmount: 21.2,
        totalAmount: 286.2,
        currency: 'USD',
        shippingAddress: { recipientName: 'Elena Rodriguez', line1: '500 Congress Ave', city: 'Austin', state: 'TX', postalCode: '78701', country: 'US' },
        items: [
          { id: 4, productId: 104, sku: 'SKU-MSE-004', productName: 'Wireless Precision Mouse', unitPrice: 129.0, quantity: 1, lineTotal: 129.0 },
          { id: 5, productId: 105, sku: 'SKU-MAT-005', productName: 'Merino Wool Desk Mat', unitPrice: 68.0, quantity: 2, lineTotal: 136.0 },
        ],
        events: [
          { id: 8, fromStatus: null, toStatus: 'PENDING_PAYMENT', actorType: 'CUSTOMER', actorId: 303, note: 'Order placed and inventory reserved', createdAt: daysAgo(1) },
          { id: 9, fromStatus: 'PENDING_PAYMENT', toStatus: 'PAID', actorType: 'PAYMENT_WEBHOOK', actorId: null, note: 'Payment captured via webhook', createdAt: daysAgo(1) },
        ],
        createdAt: daysAgo(1),
        updatedAt: daysAgo(1),
      },
      {
        id: 404,
        orderNumber: 'ORD-20261216-1F05A8E9',
        customerId: 301,
        customerEmail: 'claire.vance@example.com',
        status: 'PENDING_PAYMENT',
        subtotalAmount: 349.0,
        taxAmount: 27.92,
        totalAmount: 376.92,
        currency: 'USD',
        shippingAddress: { recipientName: 'Claire Vance', line1: '420 Terry Ave N', city: 'Seattle', state: 'WA', postalCode: '98109', country: 'US' },
        items: [
          { id: 6, productId: 101, sku: 'SKU-DAC-001', productName: 'Reference Balanced USB DAC', unitPrice: 349.0, quantity: 1, lineTotal: 349.0 },
        ],
        events: [
          { id: 10, fromStatus: null, toStatus: 'PENDING_PAYMENT', actorType: 'CUSTOMER', actorId: 301, note: 'Order placed and inventory reserved', createdAt: daysAgo(0) },
        ],
        createdAt: daysAgo(0),
        updatedAt: daysAgo(0),
      },
    ],
    cartItems: [
      { id: 701, productId: 101, quantity: 1 },
    ],
    payments: [],
    paymentEvents: [],
  };
}

const DEFAULT_SEED_IMAGES: Record<string, string> = {
  'SKU-DAC-001': '/src/assets/images/product_usb_dac_1797492368606.jpg',
  'SKU-MON-002': '/src/assets/images/product_planar_headphones_1797492367193.jpg',
  'SKU-KBD-003': '/src/assets/images/product_mechanical_keyboard_1797492368773.jpg',
  'SKU-MSE-004': '/src/assets/images/product_wireless_mouse_1797492368898.jpg',
  'SKU-MAT-005': '/src/assets/images/product_wool_desk_mat_1797492369090.jpg',
};

function loadStore(): StoreState {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(STORE_PATH)) {
    const initial = createInitialState();
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const loaded = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as StoreState;
    let updated = false;
    if (!Array.isArray(loaded.cartItems)) {
      loaded.cartItems = [{ id: 701, productId: 101, quantity: 1 }];
      updated = true;
    }
    if (!Array.isArray(loaded.payments)) {
      loaded.payments = [];
      updated = true;
    }
    if (!Array.isArray(loaded.paymentEvents)) {
      loaded.paymentEvents = [];
      updated = true;
    }
    for (const p of loaded.products) {
      if (!p.imageUrl && DEFAULT_SEED_IMAGES[p.sku]) {
        p.imageUrl = DEFAULT_SEED_IMAGES[p.sku];
        updated = true;
      }
    }
    if (updated) {
      fs.writeFileSync(STORE_PATH, JSON.stringify(loaded, null, 2), 'utf8');
    }
    return loaded;
  } catch {
    const initial = createInitialState();
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
}

function saveStore(state: StoreState) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), 'utf8');
}

function ok<T>(res: Response, data: T, status = 200) {
  return res.status(status).json({
    success: true,
    data,
    error: null,
    timestamp: new Date().toISOString(),
  });
}

function err(res: Response, status: number, code: string, message: string, reqPath: string) {
  return res.status(status).json({
    success: false,
    data: null,
    error: { code, message, path: reqPath },
    timestamp: new Date().toISOString(),
  });
}

function paginate<T>(items: T[], pageParam: unknown, sizeParam: unknown) {
  const page = Math.max(0, Number(pageParam ?? 0) || 0);
  const size = Math.max(1, Math.min(100, Number(sizeParam ?? 20) || 20));
  const start = page * size;
  const content = items.slice(start, start + size);
  return {
    content,
    totalElements: items.length,
    totalPages: Math.max(1, Math.ceil(items.length / size)),
    number: page,
    size,
  };
}

const REVENUE_STATUSES = new Set<OrderStatus>(['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED']);

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING_PAYMENT: ['CANCELLED'],
  PAID: ['PROCESSING', 'CANCELLED', 'REFUNDED'],
  PROCESSING: ['SHIPPED', 'CANCELLED', 'REFUNDED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: ['REFUNDED'],
  CANCELLED: [],
  REFUNDED: [],
};

async function isSpringBootAvailable(targetUrl: string): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 500);
    const res = await fetch(`${targetUrl}/api/v1/health`, { signal: controller.signal });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const springTarget = process.env.SPRING_BOOT_URL?.replace(/\/$/, '') || 'http://127.0.0.1:8080';
  const useSpringProxy = process.env.SPRING_BOOT_URL
    ? true
    : await isSpringBootAvailable(springTarget);

  if (useSpringProxy) {
    app.use('/api', async (req: Request, res: Response) => {
      try {
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) {
          if (typeof v === 'string' && k.toLowerCase() !== 'host') {
            headers.set(k, v);
          }
        }
        const hasBody = !['GET', 'HEAD'].includes(req.method);
        const upstream = await fetch(`${springTarget}${req.originalUrl}`, {
          method: req.method,
          headers,
          body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
        });
        const text = await upstream.text();
        res.status(upstream.status).type(upstream.headers.get('content-type') || 'application/json').send(text);
      } catch {
        err(res, 502, 'BACKEND_UNREACHABLE', 'Configured Spring Boot backend is unreachable.', req.originalUrl);
      }
    });
  } else {
    // Local Express preview API backing the Admin Dashboard when Java 21 / PostgreSQL is not present in the container
    let state = loadStore();

    const toProductDto = (p: ProductRecord) => {
      const cat = state.categories.find((c) => c.id === p.categoryId);
      const inv = state.inventory.find((i) => i.productId === p.id);
      const available = inv?.availableQty ?? 0;
      const reserved = inv?.reservedQty ?? 0;
      return {
        id: p.id,
        categoryId: p.categoryId,
        categoryName: cat?.name ?? 'Uncategorized',
        categorySlug: cat?.slug ?? 'uncategorized',
        sku: p.sku,
        name: p.name,
        slug: p.slug,
        description: p.description,
        price: Number(p.price.toFixed(2)),
        imageUrl: p.imageUrl,
        active: p.active,
        availableQty: available,
        reservedQty: reserved,
        inStock: available > 0,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      };
    };

    const toInventoryDto = (inv: InventoryRecord) => {
      const prod = state.products.find((p) => p.id === inv.productId);
      return {
        id: inv.id,
        productId: inv.productId,
        sku: prod?.sku ?? `SKU-${inv.productId}`,
        productName: prod?.name ?? 'Unknown Product',
        availableQty: inv.availableQty,
        reservedQty: inv.reservedQty,
        lowStockThreshold: inv.lowStockThreshold,
        lowStock: inv.availableQty <= inv.lowStockThreshold,
        version: inv.version,
        updatedAt: inv.updatedAt,
      };
    };

    app.get('/api/v1/health', (_req, res) => {
      ok(res, { service: 'apex-commerce-preview-api', status: 'UP' });
    });

    app.post('/api/auth/login', (req, res) => {
      const email = String(req.body?.email || '').trim().toLowerCase();
      if (!email) {
        return err(res, 400, 'VALIDATION_ERROR', 'email is required', req.path);
      }
      const token = crypto.randomBytes(24).toString('hex');
      return ok(res, {
        accessToken: token,
        refreshToken: crypto.randomBytes(24).toString('hex'),
        tokenType: 'Bearer',
        expiresInSeconds: 900,
        user: {
          id: 1,
          email,
          fullName: 'Store Administrator',
          phone: null,
          role: 'ROLE_ADMIN',
          active: true,
          createdAt: new Date().toISOString(),
        },
      });
    });

    app.post('/api/auth/admin/bootstrap', (req, res) => {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const fullName = String(req.body?.fullName || 'Store Administrator').trim();
      return ok(
        res,
        {
          accessToken: crypto.randomBytes(24).toString('hex'),
          refreshToken: crypto.randomBytes(24).toString('hex'),
          tokenType: 'Bearer',
          expiresInSeconds: 900,
          user: {
            id: 1,
            email,
            fullName,
            phone: null,
            role: 'ROLE_ADMIN',
            active: true,
            createdAt: new Date().toISOString(),
          },
        },
        201
      );
    });

    app.post('/api/auth/logout', (_req, res) => ok(res, { message: 'Logged out successfully' }));

    app.post('/api/auth/google', async (req, res) => {
      const accessToken = typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';
      const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
      let email = String(req.body?.email || '').trim().toLowerCase();
      let fullName = String(req.body?.fullName || '').trim();
      let avatarUrl: string | null = typeof req.body?.avatarUrl === 'string' ? req.body.avatarUrl : null;
      let providerMode: 'google_oauth' | 'preview' = 'preview';

      if (accessToken) {
        try {
          const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          if (!userInfoRes.ok) {
            return err(res, 401, 'GOOGLE_AUTH_INVALID', 'Unable to verify Google access token.', req.path);
          }
          const profile = (await userInfoRes.json()) as {
            email?: string;
            name?: string;
            picture?: string;
          };
          if (!profile.email) {
            return err(res, 400, 'GOOGLE_EMAIL_MISSING', 'Google profile did not include an email address.', req.path);
          }
          email = profile.email.toLowerCase();
          fullName = profile.name || email.split('@')[0];
          avatarUrl = profile.picture ?? null;
          providerMode = 'google_oauth';
        } catch {
          return err(res, 502, 'GOOGLE_AUTH_ERROR', 'Failed to validate Google token with Google OAuth.', req.path);
        }
      } else if (idToken) {
        try {
          const tokenInfoRes = await fetch(
            `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
          );
          if (!tokenInfoRes.ok) {
            return err(res, 401, 'GOOGLE_AUTH_INVALID', 'Unable to verify Google ID token.', req.path);
          }
          const profile = (await tokenInfoRes.json()) as {
            email?: string;
            name?: string;
            picture?: string;
          };
          if (!profile.email) {
            return err(res, 400, 'GOOGLE_EMAIL_MISSING', 'Google token did not include an email address.', req.path);
          }
          email = profile.email.toLowerCase();
          fullName = profile.name || email.split('@')[0];
          avatarUrl = profile.picture ?? null;
          providerMode = 'google_oauth';
        } catch {
          return err(res, 502, 'GOOGLE_AUTH_ERROR', 'Failed to validate Google ID token.', req.path);
        }
      }

      if (!email || !email.includes('@')) {
        return err(res, 400, 'VALIDATION_ERROR', 'A valid Google email address is required.', req.path);
      }

      if (!fullName) {
        fullName = email.split('@')[0];
      }

      let customer = state.customers.find((c) => c.email.toLowerCase() === email);
      if (!customer) {
        customer = {
          id: ++state.seq,
          email,
          fullName,
          phone: null,
          role: 'ROLE_ADMIN',
          active: true,
          createdAt: new Date().toISOString(),
        };
        state.customers.unshift(customer);
        saveStore(state);
      }

      return ok(res, {
        accessToken: crypto.randomBytes(24).toString('hex'),
        refreshToken: crypto.randomBytes(24).toString('hex'),
        tokenType: 'Bearer',
        expiresInSeconds: 900,
        authProvider: 'GOOGLE',
        providerMode,
        user: {
          id: customer.id,
          email: customer.email,
          fullName,
          avatarUrl,
          phone: customer.phone,
          role: 'ROLE_ADMIN',
          active: customer.active,
          createdAt: customer.createdAt,
        },
      });
    });

    app.get('/api/admin/analytics/overview', (_req, res) => {
      const paidOrders = state.orders.filter((o) => REVENUE_STATUSES.has(o.status));
      const totalRevenue = Number(paidOrders.reduce((sum, o) => sum + o.totalAmount, 0).toFixed(2));
      const pendingOrders = state.orders.filter((o) => o.status === 'PENDING_PAYMENT').length;
      const activeProducts = state.products.filter((p) => p.active && !p.deletedAt).length;
      const lowStockItemsCount = state.inventory.filter((i) => i.availableQty <= i.lowStockThreshold).length;

      return ok(res, {
        totalRevenue,
        totalOrders: state.orders.length,
        pendingOrders,
        paidOrFulfilledOrders: paidOrders.length,
        totalCustomers: state.customers.length,
        activeProducts,
        lowStockItemsCount,
      });
    });

    app.get('/api/admin/analytics/sales', (req, res) => {
      const days = Math.max(1, Math.min(365, Number(req.query.days ?? 30) || 30));
      const cutoff = Date.now() - days * 86_400_000;
      const windowOrders = state.orders.filter(
        (o) => REVENUE_STATUSES.has(o.status) && new Date(o.createdAt).getTime() >= cutoff
      );

      const dailyMap = new Map<string, { revenue: number; orderCount: number }>();
      for (const order of windowOrders) {
        const day = order.createdAt.slice(0, 10);
        const cur = dailyMap.get(day) ?? { revenue: 0, orderCount: 0 };
        cur.revenue = Number((cur.revenue + order.totalAmount).toFixed(2));
        cur.orderCount += 1;
        dailyMap.set(day, cur);
      }

      const dailySales = Array.from(dailyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, val]) => ({ date, revenue: val.revenue, orderCount: val.orderCount }));

      const windowRevenue = Number(windowOrders.reduce((s, o) => s + o.totalAmount, 0).toFixed(2));
      const windowOrderCount = windowOrders.length;
      const averageOrderValue =
        windowOrderCount > 0 ? Number((windowRevenue / windowOrderCount).toFixed(2)) : 0;

      const productMap = new Map<
        number,
        { productId: number; sku: string; productName: string; unitsSold: number; revenue: number }
      >();
      for (const order of windowOrders) {
        for (const item of order.items) {
          const cur = productMap.get(item.productId) ?? {
            productId: item.productId,
            sku: item.sku,
            productName: item.productName,
            unitsSold: 0,
            revenue: 0,
          };
          cur.unitsSold += item.quantity;
          cur.revenue = Number((cur.revenue + item.lineTotal).toFixed(2));
          productMap.set(item.productId, cur);
        }
      }
      const topProducts = Array.from(productMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 10);

      const ordersByStatus: Record<string, number> = {};
      for (const order of state.orders) {
        ordersByStatus[order.status] = (ordersByStatus[order.status] ?? 0) + 1;
      }

      return ok(res, {
        windowDays: days,
        windowRevenue,
        windowOrderCount,
        averageOrderValue,
        dailySales,
        topProducts,
        ordersByStatus,
      });
    });

    app.get('/api/categories', (_req, res) => ok(res, state.categories.filter((c) => c.active)));
    app.get('/api/admin/categories', (_req, res) => ok(res, state.categories));

    app.post('/api/admin/categories', (req, res) => {
      const name = String(req.body?.name || '').trim();
      const slug = String(req.body?.slug || '').trim();
      if (!name || !slug) {
        return err(res, 400, 'VALIDATION_ERROR', 'name and slug are required', req.path);
      }
      if (state.categories.some((c) => c.slug === slug)) {
        return err(res, 409, 'CATEGORY_SLUG_EXISTS', `Category slug already exists: ${slug}`, req.path);
      }
      const created: CategoryRecord = {
        id: ++state.seq,
        parentId: req.body?.parentId ?? null,
        name,
        slug,
        description: req.body?.description ?? null,
        active: req.body?.active ?? true,
      };
      state.categories.push(created);
      saveStore(state);
      return ok(res, created, 201);
    });

    app.get('/api/products', (req, res) => {
      const q = String(req.query.q || '').trim().toLowerCase();
      const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
      const list = state.products
        .filter((p) => !p.deletedAt && p.active)
        .filter((p) => (categoryId ? p.categoryId === categoryId : true))
        .filter((p) =>
          q ? p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) : true
        )
        .map(toProductDto);
      return ok(res, paginate(list, req.query.page, req.query.size));
    });

    app.get('/api/admin/products', (req, res) => {
      const q = String(req.query.q || '').trim().toLowerCase();
      const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
      const list = state.products
        .filter((p) => !p.deletedAt)
        .filter((p) => (categoryId ? p.categoryId === categoryId : true))
        .filter((p) =>
          q
            ? p.name.toLowerCase().includes(q) ||
              p.sku.toLowerCase().includes(q) ||
              (p.description || '').toLowerCase().includes(q)
            : true
        )
        .map(toProductDto);
      return ok(res, paginate(list, req.query.page, req.query.size));
    });

    app.post('/api/admin/products', (req, res) => {
      const sku = String(req.body?.sku || '').trim();
      const name = String(req.body?.name || '').trim();
      const slug = String(req.body?.slug || '').trim();
      const categoryId = Number(req.body?.categoryId);
      const price = Number(req.body?.price);

      if (!sku || !name || !slug || !categoryId || Number.isNaN(price) || price < 0) {
        return err(res, 400, 'VALIDATION_ERROR', 'Invalid product fields', req.path);
      }
      if (state.products.some((p) => p.sku === sku)) {
        return err(res, 409, 'SKU_ALREADY_EXISTS', `Product SKU already exists: ${sku}`, req.path);
      }
      if (state.products.some((p) => p.slug === slug)) {
        return err(res, 409, 'SLUG_ALREADY_EXISTS', `Product slug already exists: ${slug}`, req.path);
      }

      const nowIso = new Date().toISOString();
      const product: ProductRecord = {
        id: ++state.seq,
        categoryId,
        sku,
        name,
        slug,
        description: req.body?.description ?? null,
        price,
        imageUrl: req.body?.imageUrl || null,
        active: req.body?.active ?? true,
        deletedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const inv: InventoryRecord = {
        id: ++state.seq,
        productId: product.id,
        availableQty: Math.max(0, Number(req.body?.initialStock ?? 0)),
        reservedQty: 0,
        lowStockThreshold: Math.max(0, Number(req.body?.lowStockThreshold ?? 10)),
        version: 0,
        updatedAt: nowIso,
      };
      state.products.unshift(product);
      state.inventory.unshift(inv);
      saveStore(state);
      return ok(res, toProductDto(product), 201);
    });

    app.put('/api/admin/products/:id', (req, res) => {
      const id = Number(req.params.id);
      const product = state.products.find((p) => p.id === id && !p.deletedAt);
      if (!product) {
        return err(res, 404, 'RESOURCE_NOT_FOUND', `Product not found: ${id}`, req.path);
      }
      product.categoryId = Number(req.body?.categoryId ?? product.categoryId);
      product.name = String(req.body?.name ?? product.name).trim();
      product.slug = String(req.body?.slug ?? product.slug).trim();
      product.description = req.body?.description ?? product.description;
      product.price = Number(req.body?.price ?? product.price);
      product.imageUrl = req.body?.imageUrl || null;
      if (typeof req.body?.active === 'boolean') {
        product.active = req.body.active;
      }
      product.updatedAt = new Date().toISOString();
      saveStore(state);
      return ok(res, toProductDto(product));
    });

    app.delete('/api/admin/products/:id', (req, res) => {
      const id = Number(req.params.id);
      const product = state.products.find((p) => p.id === id && !p.deletedAt);
      if (!product) {
        return err(res, 404, 'RESOURCE_NOT_FOUND', `Product not found: ${id}`, req.path);
      }
      product.deletedAt = new Date().toISOString();
      product.active = false;
      saveStore(state);
      return ok(res, { message: 'Product deleted' });
    });

    app.get('/api/admin/inventory', (req, res) => {
      const activeProductIds = new Set(state.products.filter((p) => !p.deletedAt).map((p) => p.id));
      const list = state.inventory.filter((i) => activeProductIds.has(i.productId)).map(toInventoryDto);
      return ok(res, paginate(list, req.query.page, req.query.size));
    });

    app.get('/api/admin/inventory/low-stock', (_req, res) => {
      const activeProductIds = new Set(state.products.filter((p) => !p.deletedAt).map((p) => p.id));
      const list = state.inventory
        .filter((i) => activeProductIds.has(i.productId) && i.availableQty <= i.lowStockThreshold)
        .map(toInventoryDto);
      return ok(res, list);
    });

    app.put('/api/admin/inventory/:productId', (req, res) => {
      const productId = Number(req.params.productId);
      const inv = state.inventory.find((i) => i.productId === productId);
      if (!inv) {
        return err(res, 404, 'RESOURCE_NOT_FOUND', `Inventory not found for product: ${productId}`, req.path);
      }
      const availableQty = Number(req.body?.availableQty);
      if (Number.isNaN(availableQty) || availableQty < 0) {
        return err(res, 400, 'VALIDATION_ERROR', 'availableQty cannot be negative', req.path);
      }
      inv.availableQty = availableQty;
      if (req.body?.lowStockThreshold !== undefined) {
        inv.lowStockThreshold = Math.max(0, Number(req.body.lowStockThreshold));
      }
      inv.version += 1;
      inv.updatedAt = new Date().toISOString();
      saveStore(state);
      return ok(res, toInventoryDto(inv));
    });

    app.get('/api/admin/orders', (req, res) => {
      const status = req.query.status ? String(req.query.status) : null;
      const filtered = status ? state.orders.filter((o) => o.status === status) : state.orders;
      return ok(res, paginate(filtered, req.query.page, req.query.size));
    });

    app.patch('/api/admin/orders/:id/status', (req, res) => {
      const id = Number(req.params.id);
      const order = state.orders.find((o) => o.id === id);
      if (!order) {
        return err(res, 404, 'RESOURCE_NOT_FOUND', `Order not found: ${id}`, req.path);
      }
      const target = req.body?.status as OrderStatus;
      const allowed = ALLOWED_TRANSITIONS[order.status] ?? [];
      if (!allowed.includes(target)) {
        return err(
          res,
          409,
          'INVALID_ORDER_TRANSITION',
          `Cannot transition order from ${order.status} to ${target}`,
          req.path
        );
      }
      const previous = order.status;
      if (target === 'CANCELLED' || target === 'REFUNDED') {
        for (const item of order.items) {
          const inv = state.inventory.find((i) => i.productId === item.productId);
          if (inv) {
            inv.availableQty += item.quantity;
            if (previous === 'PENDING_PAYMENT') {
              inv.reservedQty = Math.max(0, inv.reservedQty - item.quantity);
            }
          }
        }
      }
      const nowIso = new Date().toISOString();
      order.status = target;
      order.updatedAt = nowIso;
      order.events.push({
        id: ++state.seq,
        fromStatus: previous,
        toStatus: target,
        actorType: 'ADMIN',
        actorId: 1,
        note: req.body?.note || `Status updated to ${target}`,
        createdAt: nowIso,
      });
      saveStore(state);
      return ok(res, order);
    });

    app.get('/api/admin/customers', (req, res) => {
      return ok(res, paginate(state.customers, req.query.page, req.query.size));
    });

    app.patch('/api/admin/customers/:id/status', (req, res) => {
      const id = Number(req.params.id);
      const customer = state.customers.find((c) => c.id === id);
      if (!customer) {
        return err(res, 404, 'RESOURCE_NOT_FOUND', `Customer not found: ${id}`, req.path);
      }
      customer.active = Boolean(req.body?.active);
      saveStore(state);
      return ok(res, customer);
    });

    const buildCartResponse = () => {
      const items = state.cartItems
        .map((ci) => {
          const prod = state.products.find((p) => p.id === ci.productId && !p.deletedAt && p.active);
          if (!prod) return null;
          const inv = state.inventory.find((i) => i.productId === prod.id);
          const availableStock = inv?.availableQty ?? 0;
          const lineTotal = Number((prod.price * ci.quantity).toFixed(2));
          return {
            id: ci.id,
            productId: prod.id,
            sku: prod.sku,
            productName: prod.name,
            imageUrl: prod.imageUrl,
            unitPrice: Number(prod.price.toFixed(2)),
            quantity: ci.quantity,
            lineTotal,
            availableStock,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const totalItems = items.reduce((s, i) => s + i.quantity, 0);
      const subtotal = Number(items.reduce((s, i) => s + i.lineTotal, 0).toFixed(2));
      const estimatedTax = Number((subtotal * 0.08).toFixed(2));
      const estimatedTotal = Number((subtotal + estimatedTax).toFixed(2));

      return {
        cartId: 1,
        items,
        totalItems,
        subtotal,
        estimatedTax,
        estimatedTotal,
      };
    };

    app.get('/api/cart', (_req, res) => {
      return ok(res, buildCartResponse());
    });

    app.post('/api/cart/items', (req, res) => {
      const productId = Number(req.body?.productId);
      const quantity = Math.max(1, Number(req.body?.quantity ?? 1));
      const prod = state.products.find((p) => p.id === productId && !p.deletedAt && p.active);
      if (!prod) {
        return err(res, 404, 'RESOURCE_NOT_FOUND', `Product not found: ${productId}`, req.path);
      }
      const inv = state.inventory.find((i) => i.productId === prod.id);
      const available = inv?.availableQty ?? 0;
      const existing = state.cartItems.find((ci) => ci.productId === productId);
      const nextQty = (existing?.quantity ?? 0) + quantity;
      if (nextQty > available) {
        return err(
          res,
          409,
          'INSUFFICIENT_STOCK',
          `Only ${available} unit(s) available for ${prod.name}`,
          req.path
        );
      }
      if (existing) {
        existing.quantity = nextQty;
      } else {
        state.cartItems.push({ id: ++state.seq, productId, quantity });
      }
      saveStore(state);
      return ok(res, buildCartResponse());
    });

    app.put('/api/cart/items/:id', (req, res) => {
      const id = Number(req.params.id);
      const quantity = Number(req.body?.quantity);
      const item = state.cartItems.find((ci) => ci.id === id);
      if (!item) {
        return err(res, 404, 'RESOURCE_NOT_FOUND', `Cart item not found: ${id}`, req.path);
      }
      if (Number.isNaN(quantity) || quantity <= 0) {
        state.cartItems = state.cartItems.filter((ci) => ci.id !== id);
        saveStore(state);
        return ok(res, buildCartResponse());
      }
      const inv = state.inventory.find((i) => i.productId === item.productId);
      const available = inv?.availableQty ?? 0;
      if (quantity > available) {
        return err(res, 409, 'INSUFFICIENT_STOCK', `Requested quantity exceeds available stock (${available})`, req.path);
      }
      item.quantity = quantity;
      saveStore(state);
      return ok(res, buildCartResponse());
    });

    app.delete('/api/cart/items/:id', (req, res) => {
      const id = Number(req.params.id);
      state.cartItems = state.cartItems.filter((ci) => ci.id !== id);
      saveStore(state);
      return ok(res, buildCartResponse());
    });

    app.get('/api/orders', (req, res) => {
      return ok(res, paginate(state.orders, req.query.page, req.query.size));
    });

    app.get('/api/orders/:id', (req, res) => {
      const id = Number(req.params.id);
      const order = state.orders.find((o) => o.id === id);
      if (!order) {
        return err(res, 404, 'RESOURCE_NOT_FOUND', `Order not found: ${id}`, req.path);
      }
      return ok(res, order);
    });

    app.post('/api/orders', (req, res) => {
      if (state.cartItems.length === 0) {
        return err(res, 400, 'EMPTY_CART', 'Add at least one item to your cart before placing an order.', req.path);
      }

      const addr = req.body?.shippingAddress ?? {};
      const requiredFields = ['recipientName', 'line1', 'city', 'state', 'postalCode', 'country'];
      for (const f of requiredFields) {
        if (!String(addr[f] || '').trim()) {
          return err(res, 400, 'VALIDATION_ERROR', `shippingAddress.${f} is required`, req.path);
        }
      }

      const currency = String(req.body?.currency || 'INR').toUpperCase();
      const customerEmail = String(req.body?.customerEmail || state.customers[0]?.email || 'checkout@apexcommerce.io')
        .trim()
        .toLowerCase();

      // Validate inventory first
      for (const ci of state.cartItems) {
        const prod = state.products.find((p) => p.id === ci.productId && !p.deletedAt && p.active);
        const inv = state.inventory.find((i) => i.productId === ci.productId);
        if (!prod || !inv || inv.availableQty < ci.quantity) {
          return err(
            res,
            409,
            'INSUFFICIENT_STOCK',
            `Insufficient stock for ${prod?.name ?? 'product ' + ci.productId}`,
            req.path
          );
        }
      }

      const nowIso = new Date().toISOString();
      const orderItems = state.cartItems.map((ci) => {
        const prod = state.products.find((p) => p.id === ci.productId)!;
        const inv = state.inventory.find((i) => i.productId === ci.productId)!;
        inv.availableQty -= ci.quantity;
        inv.reservedQty += ci.quantity;
        inv.updatedAt = nowIso;
        const lineTotal = Number((prod.price * ci.quantity).toFixed(2));
        return {
          id: ++state.seq,
          productId: prod.id,
          sku: prod.sku,
          productName: prod.name,
          unitPrice: Number(prod.price.toFixed(2)),
          quantity: ci.quantity,
          lineTotal,
        };
      });

      const subtotalAmount = Number(orderItems.reduce((s, i) => s + i.lineTotal, 0).toFixed(2));
      const taxAmount = Number((subtotalAmount * 0.08).toFixed(2));
      const totalAmount = Number((subtotalAmount + taxAmount).toFixed(2));
      const dateTag = nowIso.slice(0, 10).replace(/-/g, '');
      const hexTag = crypto.randomBytes(4).toString('hex').toUpperCase();

      const order: OrderRecord = {
        id: ++state.seq,
        orderNumber: `ORD-${dateTag}-${hexTag}`,
        customerId: state.customers[0]?.id ?? 301,
        customerEmail,
        status: 'PENDING_PAYMENT',
        subtotalAmount,
        taxAmount,
        totalAmount,
        currency,
        shippingAddress: {
          recipientName: String(addr.recipientName).trim(),
          line1: String(addr.line1).trim(),
          city: String(addr.city).trim(),
          state: String(addr.state).trim(),
          postalCode: String(addr.postalCode).trim(),
          country: String(addr.country).trim(),
        },
        items: orderItems,
        events: [
          {
            id: ++state.seq,
            fromStatus: null,
            toStatus: 'PENDING_PAYMENT',
            actorType: 'CUSTOMER',
            actorId: state.customers[0]?.id ?? 301,
            note: 'Order placed and inventory reserved for Razorpay checkout',
            createdAt: nowIso,
          },
        ],
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      state.orders.unshift(order);
      state.cartItems = [];
      saveStore(state);
      return ok(res, order, 201);
    });

    app.post('/api/orders/:id/cancel', (req, res) => {
      const id = Number(req.params.id);
      const order = state.orders.find((o) => o.id === id);
      if (!order) {
        return err(res, 404, 'RESOURCE_NOT_FOUND', `Order not found: ${id}`, req.path);
      }
      if (order.status !== 'PENDING_PAYMENT') {
        return err(res, 409, 'INVALID_ORDER_TRANSITION', `Cannot cancel order in status ${order.status}`, req.path);
      }
      const nowIso = new Date().toISOString();
      for (const item of order.items) {
        const inv = state.inventory.find((i) => i.productId === item.productId);
        if (inv) {
          inv.availableQty += item.quantity;
          inv.reservedQty = Math.max(0, inv.reservedQty - item.quantity);
          inv.updatedAt = nowIso;
        }
      }
      order.status = 'CANCELLED';
      order.updatedAt = nowIso;
      order.events.push({
        id: ++state.seq,
        fromStatus: 'PENDING_PAYMENT',
        toStatus: 'CANCELLED',
        actorType: 'CUSTOMER',
        actorId: order.customerId,
        note: req.body?.reason || 'Cancelled by customer',
        createdAt: nowIso,
      });
      saveStore(state);
      return ok(res, order);
    });

    const PAYMENT_KEY_ID = process.env.PAYMENT_KEY_ID || 'rzp_test_apexcommerce';
    const PAYMENT_KEY_SECRET =
      process.env.PAYMENT_KEY_SECRET ||
      crypto.createHmac('sha256', 'apex-preview-key').update(DATA_DIR).digest('hex');
    const PAYMENT_WEBHOOK_SECRET =
      process.env.PAYMENT_WEBHOOK_SECRET ||
      crypto.createHmac('sha256', 'apex-preview-webhook').update(DATA_DIR).digest('hex');

    const computeHmacHex = (payload: string, secret: string) =>
      crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');

    const verifyHmacHex = (payload: string, providedHex: string, secret: string) => {
      if (!providedHex) return false;
      const expected = computeHmacHex(payload, secret);
      const a = Buffer.from(expected, 'utf8');
      const b = Buffer.from(providedHex.trim().toLowerCase(), 'utf8');
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    };

    const toPaymentResponse = (p: PaymentRecord) => ({
      id: p.id,
      orderId: p.orderId,
      orderNumber: p.orderNumber,
      provider: p.provider,
      keyId: PAYMENT_KEY_ID,
      gatewayOrderId: p.gatewayOrderId,
      gatewayPaymentId: p.gatewayPaymentId,
      idempotencyKey: p.idempotencyKey,
      amount: p.amount,
      amountInSubunits: Math.round(p.amount * 100),
      currency: p.currency,
      status: p.status,
      method: p.method,
      failureReason: p.failureReason,
      createdAt: p.createdAt,
    });

    const markOrderPaidInternal = (order: OrderRecord, actorType: string, actorId: number | null, note: string) => {
      if (order.status === 'PAID') return;
      const prev = order.status;
      const nowIso = new Date().toISOString();
      for (const item of order.items) {
        const inv = state.inventory.find((i) => i.productId === item.productId);
        if (inv) {
          inv.reservedQty = Math.max(0, inv.reservedQty - item.quantity);
          inv.updatedAt = nowIso;
        }
      }
      order.status = 'PAID';
      order.updatedAt = nowIso;
      order.events.push({
        id: ++state.seq,
        fromStatus: prev,
        toStatus: 'PAID',
        actorType,
        actorId,
        note,
        createdAt: nowIso,
      });
    };

    app.post('/api/payments/create', (req, res) => {
      const orderId = Number(req.body?.orderId);
      const headerIdem = req.header('Idempotency-Key');
      const idempotencyKey =
        (headerIdem && headerIdem.trim()) ||
        (req.body?.idempotencyKey && String(req.body.idempotencyKey).trim()) ||
        `idem-${crypto.randomUUID()}`;

      const existingByKey = state.payments.find((p) => p.idempotencyKey === idempotencyKey);
      if (existingByKey) {
        return ok(res, toPaymentResponse(existingByKey));
      }

      const order = state.orders.find((o) => o.id === orderId);
      if (!order) {
        return err(res, 404, 'RESOURCE_NOT_FOUND', `Order not found: ${orderId}`, req.path);
      }
      if (order.status !== 'PENDING_PAYMENT') {
        return err(
          res,
          409,
          'ORDER_NOT_PAYABLE',
          `Order is in status ${order.status} and cannot accept payment`,
          req.path
        );
      }

      const existingForOrder = state.payments.find(
        (p) => p.orderId === order.id && p.status !== 'FAILED'
      );
      if (existingForOrder) {
        return ok(res, toPaymentResponse(existingForOrder));
      }

      const suffix = crypto.randomBytes(7).toString('hex');
      const payment: PaymentRecord = {
        id: ++state.seq,
        orderId: order.id,
        orderNumber: order.orderNumber,
        provider: process.env.PAYMENT_PROVIDER || 'RAZORPAY',
        gatewayOrderId: `order_sbx_${suffix}`,
        gatewayPaymentId: null,
        idempotencyKey,
        amount: order.totalAmount,
        currency: order.currency || 'INR',
        status: 'CREATED',
        method: null,
        failureReason: null,
        createdAt: new Date().toISOString(),
      };
      state.payments.unshift(payment);
      saveStore(state);
      return ok(res, toPaymentResponse(payment), 201);
    });

    app.post('/api/payments/sandbox-authorize', (req, res) => {
      const gatewayOrderId = String(req.body?.gatewayOrderId || '').trim();
      const payment = state.payments.find((p) => p.gatewayOrderId === gatewayOrderId);
      if (!payment) {
        return err(res, 404, 'RESOURCE_NOT_FOUND', `Payment order not found: ${gatewayOrderId}`, req.path);
      }
      const method = String(req.body?.method || 'UPI').toUpperCase();
      const simulateFailure = Boolean(req.body?.simulateFailure);
      const gatewayPaymentId = `pay_rzp_${crypto.randomBytes(7).toString('hex')}`;

      if (simulateFailure) {
        const eventId = `evt_${crypto.randomBytes(6).toString('hex')}`;
        const webhookPayload = JSON.stringify({
          eventId,
          eventType: 'payment.failed',
          gatewayOrderId,
          gatewayPaymentId,
          failureReason: String(req.body?.failureReason || 'Bank declined Razorpay test authorization'),
        });
        const webhookSignature = computeHmacHex(webhookPayload, PAYMENT_WEBHOOK_SECRET);
        return ok(res, {
          authorized: false,
          method,
          gatewayOrderId,
          gatewayPaymentId,
          webhookPayload,
          webhookSignature,
        });
      }

      payment.method = method;
      if (payment.status === 'CREATED') {
        payment.status = 'AUTHORIZED';
      }
      saveStore(state);

      const signature = computeHmacHex(`${gatewayOrderId}|${gatewayPaymentId}`, PAYMENT_KEY_SECRET);
      return ok(res, {
        authorized: true,
        method,
        gatewayOrderId,
        gatewayPaymentId,
        signature,
      });
    });

    app.post('/api/payments/verify', (req, res) => {
      const gatewayOrderId = String(req.body?.gatewayOrderId || '').trim();
      const gatewayPaymentId = String(req.body?.gatewayPaymentId || '').trim();
      const signature = String(req.body?.signature || '').trim();
      const method = req.body?.method ? String(req.body.method).toUpperCase() : null;

      if (!gatewayOrderId || !gatewayPaymentId || !signature) {
        return err(
          res,
          400,
          'VALIDATION_ERROR',
          'gatewayOrderId, gatewayPaymentId, and signature are required',
          req.path
        );
      }

      const payment = state.payments.find((p) => p.gatewayOrderId === gatewayOrderId);
      if (!payment) {
        return err(res, 404, 'RESOURCE_NOT_FOUND', `Payment not found: ${gatewayOrderId}`, req.path);
      }
      if (payment.status === 'CAPTURED') {
        return ok(res, toPaymentResponse(payment));
      }

      if (!verifyHmacHex(`${gatewayOrderId}|${gatewayPaymentId}`, signature, PAYMENT_KEY_SECRET)) {
        payment.status = 'FAILED';
        payment.failureReason = 'Invalid gateway payment signature';
        saveStore(state);
        return err(res, 400, 'INVALID_PAYMENT_SIGNATURE', 'Payment signature verification failed', req.path);
      }

      payment.gatewayPaymentId = gatewayPaymentId;
      payment.status = 'CAPTURED';
      if (method) payment.method = method;
      payment.failureReason = null;

      const order = state.orders.find((o) => o.id === payment.orderId);
      if (order) {
        const methodTag = payment.method ? ` via ${payment.method}` : '';
        markOrderPaidInternal(
          order,
          'CUSTOMER',
          order.customerId,
          `Razorpay payment verified${methodTag} (${gatewayPaymentId})`
        );
      }

      saveStore(state);
      return ok(res, toPaymentResponse(payment));
    });

    app.post('/api/payments/webhook', (req, res) => {
      const signatureHeader = req.header('X-Webhook-Signature') || '';
      const rawPayload = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});

      if (!verifyHmacHex(rawPayload, signatureHeader, PAYMENT_WEBHOOK_SECRET)) {
        return err(res, 401, 'INVALID_WEBHOOK_SIGNATURE', 'Webhook signature verification failed', req.path);
      }

      const payload = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const eventId = String(payload?.eventId || '');
      const eventType = String(payload?.eventType || '');
      const gatewayOrderId = String(payload?.gatewayOrderId || '');
      const gatewayPaymentId = payload?.gatewayPaymentId ? String(payload.gatewayPaymentId) : null;

      if (state.paymentEvents.some((ev) => ev.providerEventId === eventId)) {
        return ok(res, { received: true, duplicate: true });
      }

      const payment = state.payments.find((p) => p.gatewayOrderId === gatewayOrderId);
      if (!payment) {
        return err(res, 404, 'RESOURCE_NOT_FOUND', `Payment not found: ${gatewayOrderId}`, req.path);
      }

      state.paymentEvents.push({
        id: ++state.seq,
        paymentId: payment.id,
        providerEventId: eventId,
        eventType,
        payloadHash: crypto.createHash('sha256').update(rawPayload).digest('hex'),
        createdAt: new Date().toISOString(),
      });

      const order = state.orders.find((o) => o.id === payment.orderId);
      if (eventType === 'payment.captured' && payment.status !== 'CAPTURED') {
        payment.gatewayPaymentId = gatewayPaymentId;
        payment.status = 'CAPTURED';
        payment.failureReason = null;
        if (order) {
          markOrderPaidInternal(order, 'PAYMENT_WEBHOOK', null, `Payment captured via webhook (${eventId})`);
        }
      } else if (eventType === 'payment.failed' && (payment.status === 'CREATED' || payment.status === 'AUTHORIZED')) {
        payment.status = 'FAILED';
        payment.failureReason = String(payload?.failureReason || 'Gateway payment failed');
        if (order && order.status === 'PENDING_PAYMENT') {
          const nowIso = new Date().toISOString();
          for (const item of order.items) {
            const inv = state.inventory.find((i) => i.productId === item.productId);
            if (inv) {
              inv.availableQty += item.quantity;
              inv.reservedQty = Math.max(0, inv.reservedQty - item.quantity);
              inv.updatedAt = nowIso;
            }
          }
          order.status = 'CANCELLED';
          order.updatedAt = nowIso;
          order.events.push({
            id: ++state.seq,
            fromStatus: 'PENDING_PAYMENT',
            toStatus: 'CANCELLED',
            actorType: 'PAYMENT_WEBHOOK',
            actorId: null,
            note: `Payment failed via webhook (${eventId}): ${payment.failureReason}`,
            createdAt: nowIso,
          });
        }
      }

      saveStore(state);
      return ok(res, { received: true, duplicate: false });
    });
  }

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`ApexCommerce server listening on http://0.0.0.0:${port} (mode=${useSpringProxy ? 'spring-proxy' : 'express-preview'})`);
  });
}

startServer();

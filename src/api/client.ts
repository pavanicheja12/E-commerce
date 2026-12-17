import type {
  AdminOverview,
  ApiResponse,
  AuthPayload,
  Cart,
  Category,
  InventoryItem,
  Order,
  OrderStatus,
  PageResponse,
  PaymentOrder,
  Product,
  SalesAnalytics,
  SandboxAuthorizeResult,
  ShippingAddressInput,
  UserSummary,
} from '../types/api';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

// In-memory token store (never persisted to localStorage or sessionStorage)
let accessTokenMem: string | null = null;
let refreshTokenMem: string | null = null;
let onSessionExpired: (() => void) | null = null;

export function setAuthSession(accessToken: string, refreshToken: string, onExpire: () => void) {
  accessTokenMem = accessToken;
  refreshTokenMem = refreshToken;
  onSessionExpired = onExpire;
}

export function clearAuthSession() {
  accessTokenMem = null;
  refreshTokenMem = null;
  onSessionExpired = null;
}

async function refreshAccessToken(): Promise<boolean> {
  if (!refreshTokenMem) {
    return false;
  }
  try {
    const res = await fetch(`${BASE_URL}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: refreshTokenMem }),
    });
    if (!res.ok) {
      return false;
    }
    const payload = (await res.json()) as ApiResponse<AuthPayload>;
    if (payload.success && payload.data) {
      accessTokenMem = payload.data.accessToken;
      refreshTokenMem = payload.data.refreshToken;
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  allowRetry = true
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessTokenMem && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${accessTokenMem}`);
  }

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  } catch {
    throw new ApiClientError(
      'Unable to reach the backend API. Start the Spring Boot server on port 8080 or run docker compose up.',
      'BACKEND_UNREACHABLE',
      0
    );
  }

  if (response.status === 401 && allowRetry && refreshTokenMem) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return request<T>(path, options, false);
    }
    clearAuthSession();
    onSessionExpired?.();
  }

  let parsed: ApiResponse<T>;
  try {
    parsed = (await response.json()) as ApiResponse<T>;
  } catch {
    if (response.status >= 500 || response.status === 502 || response.status === 504) {
      throw new ApiClientError(
        'Backend server is offline or returned an invalid gateway response.',
        'BACKEND_UNREACHABLE',
        response.status
      );
    }
    throw new ApiClientError(`Unexpected HTTP ${response.status}`, 'HTTP_ERROR', response.status);
  }

  if (!response.ok || !parsed.success || parsed.data === null) {
    const fieldMsg = parsed.error?.fieldErrors?.map((f) => `${f.field}: ${f.message}`).join('; ');
    const message = fieldMsg || parsed.error?.message || `Request failed (${response.status})`;
    throw new ApiClientError(message, parsed.error?.code || 'API_ERROR', response.status);
  }

  return parsed.data;
}

export const api = {
  login: (email: string, password: string) =>
    request<AuthPayload>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }, false),

  bootstrapAdmin: (bootstrapToken: string, body: { email: string; password: string; fullName: string }) =>
    request<AuthPayload>('/api/auth/admin/bootstrap', {
      method: 'POST',
      headers: { 'X-Bootstrap-Token': bootstrapToken },
      body: JSON.stringify(body),
    }, false),

  loginWithGoogle: (body: {
    accessToken?: string;
    idToken?: string;
    email?: string;
    fullName?: string;
    avatarUrl?: string | null;
  }) =>
    request<AuthPayload>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify(body),
    }, false),

  logout: () =>
    request<{ message: string }>('/api/auth/logout', { method: 'POST' }, false),

  getPublicProducts: (params: { q?: string; categoryId?: number; page?: number; size?: number }) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.categoryId) qs.set('categoryId', String(params.categoryId));
    qs.set('page', String(params.page ?? 0));
    qs.set('size', String(params.size ?? 20));
    return request<PageResponse<Product>>(`/api/products?${qs.toString()}`);
  },

  getCart: () => request<Cart>('/api/cart'),

  addToCart: (productId: number, quantity = 1) =>
    request<Cart>('/api/cart/items', {
      method: 'POST',
      body: JSON.stringify({ productId, quantity }),
    }),

  updateCartItem: (itemId: number, quantity: number) =>
    request<Cart>(`/api/cart/items/${itemId}`, {
      method: 'PUT',
      body: JSON.stringify({ quantity }),
    }),

  removeCartItem: (itemId: number) =>
    request<Cart>(`/api/cart/items/${itemId}`, {
      method: 'DELETE',
    }),

  placeOrder: (body: {
    shippingAddress: ShippingAddressInput;
    currency: string;
    customerEmail?: string;
  }) =>
    request<Order>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  cancelCustomerOrder: (orderId: number, reason?: string) =>
    request<Order>(`/api/orders/${orderId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  createPaymentOrder: (orderId: number, idempotencyKey?: string) =>
    request<PaymentOrder>('/api/payments/create', {
      method: 'POST',
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify({ orderId, idempotencyKey }),
    }),

  sandboxAuthorizePayment: (body: {
    gatewayOrderId: string;
    method: string;
    simulateFailure?: boolean;
    failureReason?: string;
  }) =>
    request<SandboxAuthorizeResult>('/api/payments/sandbox-authorize', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  verifyPayment: (body: {
    gatewayOrderId: string;
    gatewayPaymentId: string;
    signature: string;
    method?: string;
  }) =>
    request<PaymentOrder>('/api/payments/verify', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  sendPaymentWebhook: (rawPayload: string, signature: string) =>
    request<{ received: boolean; duplicate: boolean }>('/api/payments/webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Signature': signature,
      },
      body: rawPayload,
    }),

  getOverview: () => request<AdminOverview>('/api/admin/analytics/overview'),

  getSalesAnalytics: (days: number) =>
    request<SalesAnalytics>(`/api/admin/analytics/sales?days=${days}`),

  getCategories: () => request<Category[]>('/api/admin/categories'),

  createCategory: (body: { name: string; slug: string; description?: string; active: boolean }) =>
    request<Category>('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getAdminProducts: (params: { q?: string; categoryId?: number; page?: number; size?: number }) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.categoryId) qs.set('categoryId', String(params.categoryId));
    qs.set('page', String(params.page ?? 0));
    qs.set('size', String(params.size ?? 15));
    return request<PageResponse<Product>>(`/api/admin/products?${qs.toString()}`);
  },

  createProduct: (body: {
    categoryId: number;
    sku: string;
    name: string;
    slug: string;
    description?: string;
    price: number;
    imageUrl?: string;
    initialStock: number;
    lowStockThreshold: number;
    active: boolean;
  }) =>
    request<Product>('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateProduct: (
    id: number,
    body: {
      categoryId: number;
      sku: string;
      name: string;
      slug: string;
      description?: string;
      price: number;
      imageUrl?: string;
      active: boolean;
    }
  ) =>
    request<Product>(`/api/admin/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  deleteProduct: (id: number) =>
    request<{ message: string }>(`/api/admin/products/${id}`, { method: 'DELETE' }),

  getInventory: (page = 0, size = 20) =>
    request<PageResponse<InventoryItem>>(`/api/admin/inventory?page=${page}&size=${size}`),

  getLowStock: () => request<InventoryItem[]>('/api/admin/inventory/low-stock'),

  updateInventory: (productId: number, availableQty: number, lowStockThreshold: number) =>
    request<InventoryItem>(`/api/admin/inventory/${productId}`, {
      method: 'PUT',
      body: JSON.stringify({ availableQty, lowStockThreshold }),
    }),

  getOrders: (status?: OrderStatus | 'ALL', page = 0, size = 15) => {
    const qs = new URLSearchParams({ page: String(page), size: String(size) });
    if (status && status !== 'ALL') {
      qs.set('status', status);
    }
    return request<PageResponse<Order>>(`/api/admin/orders?${qs.toString()}`);
  },

  updateOrderStatus: (orderId: number, status: OrderStatus, note?: string) =>
    request<Order>(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note }),
    }),

  getCustomers: (page = 0, size = 20) =>
    request<PageResponse<UserSummary>>(`/api/admin/customers?page=${page}&size=${size}`),

  updateCustomerStatus: (customerId: number, active: boolean) =>
    request<UserSummary>(`/api/admin/customers/${customerId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    }),
};

export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAID'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';

export interface ApiError {
  code: string;
  message: string;
  path?: string;
  fieldErrors?: { field: string; message: string }[];
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  error: ApiError | null;
  timestamp: string;
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export interface UserSummary {
  id: number;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
  phone: string | null;
  role: string;
  active: boolean;
  createdAt: string;
}

export interface AuthPayload {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresInSeconds: number;
  authProvider?: 'GOOGLE' | 'PASSWORD';
  providerMode?: 'google_oauth' | 'preview';
  user: UserSummary;
}

export interface Category {
  id: number;
  parentId: number | null;
  name: string;
  slug: string;
  description: string | null;
  active: boolean;
}

export interface Product {
  id: number;
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  sku: string;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  active: boolean;
  availableQty: number;
  reservedQty: number;
  inStock: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryItem {
  id: number;
  productId: number;
  sku: string;
  productName: string;
  availableQty: number;
  reservedQty: number;
  lowStockThreshold: number;
  lowStock: boolean;
  version: number;
  updatedAt: string;
}

export interface OrderItem {
  id: number;
  productId: number;
  sku: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderEvent {
  id: number;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  actorType: string;
  actorId: number | null;
  note: string | null;
  createdAt: string;
}

export interface Order {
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
  items: OrderItem[];
  events: OrderEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  id: number;
  productId: number;
  sku: string;
  productName: string;
  imageUrl: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  availableStock: number;
}

export interface Cart {
  cartId: number;
  items: CartItem[];
  totalItems: number;
  subtotal: number;
  estimatedTax: number;
  estimatedTotal: number;
}

export interface ShippingAddressInput {
  recipientName: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export type PaymentStatus = 'CREATED' | 'AUTHORIZED' | 'CAPTURED' | 'FAILED' | 'REFUNDED';

export interface PaymentOrder {
  id: number;
  orderId: number;
  orderNumber: string;
  provider: string;
  keyId?: string;
  gatewayOrderId: string;
  gatewayPaymentId: string | null;
  idempotencyKey: string;
  amount: number;
  amountInSubunits?: number;
  currency: string;
  status: PaymentStatus;
  method?: string | null;
  failureReason: string | null;
  createdAt: string;
}

export interface SandboxAuthorizeResult {
  authorized: boolean;
  method: string;
  gatewayOrderId: string;
  gatewayPaymentId: string;
  signature?: string;
  webhookPayload?: string;
  webhookSignature?: string;
}

export interface AdminOverview {
  totalRevenue: number;
  totalOrders: number;
  pendingOrders: number;
  paidOrFulfilledOrders: number;
  totalCustomers: number;
  activeProducts: number;
  lowStockItemsCount: number;
}

export interface SalesAnalytics {
  windowDays: number;
  windowRevenue: number;
  windowOrderCount: number;
  averageOrderValue: number;
  dailySales: { date: string; revenue: number; orderCount: number }[];
  topProducts: {
    productId: number;
    sku: string;
    productName: string;
    unitsSold: number;
    revenue: number;
  }[];
  ordersByStatus: Record<string, number>;
}

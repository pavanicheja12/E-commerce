import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { api, ApiClientError } from '../api/client';
import type { Cart, Order, PaymentOrder, Product } from '../types/api';
import { ProductThumb } from './ProductThumb';
import { RazorpayCheckoutModal } from './RazorpayCheckoutModal';

interface StorefrontCheckoutSectionProps {
  refreshToken: number;
  signedInEmail?: string | null;
  onOrderCompleted: () => void;
  onNavigateOrders: () => void;
}

function formatCurrency(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function StorefrontCheckoutSection({
  refreshToken,
  signedInEmail,
  onOrderCompleted,
  onNavigateOrders,
}: StorefrontCheckoutSectionProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<Cart | null>(null);
  const [currency, setCurrency] = useState<'INR' | 'USD'>('INR');
  const [recipientName, setRecipientName] = useState('Pavani Cheja');
  const [customerEmail, setCustomerEmail] = useState(signedInEmail || 'pavanicheja12@gmail.com');
  const [line1, setLine1] = useState('420 MG Road, Indiranagar');
  const [city, setCity] = useState('Bengaluru');
  const [stateName, setStateName] = useState('KA');
  const [postalCode, setPostalCode] = useState('560038');
  const [country, setCountry] = useState('IN');
  const [loading, setLoading] = useState(true);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeOrderForPayment, setActiveOrderForPayment] = useState<Order | null>(null);
  const [lastVerifiedPayment, setLastVerifiedPayment] = useState<PaymentOrder | null>(null);

  useEffect(() => {
    if (signedInEmail) {
      setCustomerEmail(signedInEmail);
    }
  }, [signedInEmail]);

  async function loadStorefront() {
    setLoading(true);
    setError(null);
    try {
      const [prodRes, cartRes] = await Promise.all([
        api.getPublicProducts({ page: 0, size: 20 }),
        api.getCart(),
      ]);
      setProducts(prodRes.content);
      setCart(cartRes);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load storefront catalog.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadStorefront();
  }, [refreshToken]);

  async function handleAddToCart(productId: number) {
    setError(null);
    try {
      const updated = await api.addToCart(productId, 1);
      setCart(updated);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to add item to cart.');
    }
  }

  async function handleUpdateQty(itemId: number, nextQty: number) {
    setError(null);
    try {
      const updated = await api.updateCartItem(itemId, nextQty);
      setCart(updated);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update cart quantity.');
    }
  }

  async function handleRemoveItem(itemId: number) {
    setError(null);
    try {
      const updated = await api.removeCartItem(itemId);
      setCart(updated);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to remove item.');
    }
  }

  async function handleCheckoutSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPlacingOrder(true);
    try {
      const createdOrder = await api.placeOrder({
        currency,
        customerEmail,
        shippingAddress: {
          recipientName,
          line1,
          city,
          state: stateName,
          postalCode,
          country,
        },
      });
      await loadStorefront();
      setActiveOrderForPayment(createdOrder);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to place order.');
    } finally {
      setPlacingOrder(false);
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
          {error}
        </div>
      )}

      {lastVerifiedPayment && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-emerald-900">
            <span className="font-semibold">Razorpay Payment Verified:</span>{' '}
            <span className="font-mono">{lastVerifiedPayment.orderNumber}</span> ·{' '}
            <span className="font-mono">{lastVerifiedPayment.gatewayPaymentId}</span> (
            {formatCurrency(lastVerifiedPayment.amount, lastVerifiedPayment.currency)})
          </div>
          <button
            type="button"
            onClick={onNavigateOrders}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:text-emerald-950 cursor-pointer"
          >
            <span>Inspect in Orders</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Storefront Catalog</h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {products.length} products available
            </span>
          </div>

          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Loading catalog...
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {products.map((product) => (
                <article
                  key={product.id}
                  className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-4/3 w-full bg-slate-100 border-b border-slate-100">
                      <ProductThumb
                        src={product.imageUrl}
                        alt={product.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-4 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="font-mono">{product.sku}</span>
                        <span className="font-mono tabular-nums">
                          {product.availableQty} in stock
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                        {product.name}
                      </h3>
                      <p className="text-xs text-slate-500 line-clamp-2">
                        {product.description || product.categoryName}
                      </p>
                    </div>
                  </div>
                  <div className="px-4 pb-4 pt-2 flex items-center justify-between gap-2">
                    <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                      {formatCurrency(product.price, currency)}
                    </span>
                    <button
                      type="button"
                      disabled={!product.inStock}
                      onClick={() => handleAddToCart(product.id)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      {product.inStock ? 'Add to Cart' : 'Out of Stock'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-slate-700" />
              <h2 className="text-sm font-semibold text-slate-900">Cart &amp; Razorpay Checkout</h2>
            </div>
            <select
              aria-label="Checkout currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as 'INR' | 'USD')}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-mono text-slate-800"
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
            </select>
          </div>

          {!cart || cart.items.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              Your cart is empty. Add any product from the catalog to start Razorpay checkout.
            </div>
          ) : (
            <div className="space-y-3">
              {cart.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ProductThumb
                      src={item.imageUrl}
                      alt={item.productName}
                      className="w-11 h-11 rounded-md shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 truncate">
                        {item.productName}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-slate-500">
                        {formatCurrency(item.unitPrice, currency)} × {item.quantity}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      onClick={() => handleUpdateQty(item.id, item.quantity - 1)}
                      className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-6 text-center text-xs font-mono tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      onClick={() => handleUpdateQty(item.id, item.quantity + 1)}
                      className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Remove item"
                      onClick={() => handleRemoveItem(item.id)}
                      className="p-1 rounded text-slate-400 hover:text-red-600 cursor-pointer ml-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}

              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(cart.subtotal, currency)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Estimated Tax (8%)</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(cart.estimatedTax, currency)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold text-slate-900 pt-1.5 border-t border-slate-200">
                  <span>Total Payable</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(cart.estimatedTotal, currency)}
                  </span>
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleCheckoutSubmit} className="space-y-3 pt-1">
            <h3 className="text-xs font-semibold text-slate-700">Shipping &amp; Billing Contact</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Recipient Name"
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
              <input
                type="email"
                required
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="Receipt Email"
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <input
              type="text"
              required
              value={line1}
              onChange={(e) => setLine1(e.target.value)}
              placeholder="Street Address"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
            <div className="grid grid-cols-4 gap-2">
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                className="col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
              <input
                type="text"
                required
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                placeholder="State"
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
              <input
                type="text"
                required
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                placeholder="ZIP"
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <input
              type="hidden"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
            />

            <button
              type="submit"
              disabled={placingOrder || !cart || cart.items.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              <span>{placingOrder ? 'Reserving Inventory...' : 'Proceed to Razorpay Checkout'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>
        </section>
      </div>

      {activeOrderForPayment && (
        <RazorpayCheckoutModal
          order={activeOrderForPayment}
          onSuccess={(payment) => {
            setLastVerifiedPayment(payment);
            onOrderCompleted();
          }}
          onFailed={() => {
            onOrderCompleted();
          }}
          onClose={() => {
            setActiveOrderForPayment(null);
            loadStorefront();
          }}
        />
      )}
    </div>
  );
}

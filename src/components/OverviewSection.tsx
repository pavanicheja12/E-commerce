import { useEffect, useState } from 'react';
import { api, ApiClientError } from '../api/client';
import type { AdminOverview, InventoryItem, Order, Product } from '../types/api';
import { ProductThumb } from './ProductThumb';

interface OverviewSectionProps {
  refreshToken: number;
  onNavigate: (tab: 'orders' | 'inventory' | 'products') => void;
}

const currencyFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function OverviewSection({ refreshToken, onNavigate }: OverviewSectionProps) {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [lowStock, setLowStock] = useState<InventoryItem[]>([]);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [catalogPreview, setCatalogPreview] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [ov, ls, ord, prod] = await Promise.all([
          api.getOverview(),
          api.getLowStock(),
          api.getOrders('ALL', 0, 5),
          api.getAdminProducts({ page: 0, size: 5 }),
        ]);
        if (!active) return;
        setOverview(ov);
        setLowStock(ls);
        setRecentOrders(ord.content);
        setCatalogPreview(prod.content);
      } catch (err) {
        if (!active) return;
        setError(err instanceof ApiClientError ? err.message : 'Failed to load overview metrics.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [refreshToken]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl border border-slate-200 bg-white animate-pulse p-5" />
          ))}
        </div>
        <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (!overview) return null;

  const kpis = [
    {
      label: 'Total Revenue',
      value: currencyFmt.format(overview.totalRevenue),
      sub: `${overview.paidOrFulfilledOrders} paid or fulfilled`,
    },
    {
      label: 'Total Orders',
      value: String(overview.totalOrders),
      sub: `${overview.pendingOrders} pending payment`,
    },
    {
      label: 'Active Products',
      value: String(overview.activeProducts),
      sub: `${overview.lowStockItemsCount} low-stock alerts`,
    },
    {
      label: 'Customers',
      value: String(overview.totalCustomers),
      sub: 'Registered shopper accounts',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {kpi.value}
            </p>
            <p className="mt-1 text-xs text-slate-500">{kpi.sub}</p>
          </div>
        ))}
      </div>

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Active Catalog</h2>
          <button
            type="button"
            onClick={() => onNavigate('products')}
            className="text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer whitespace-nowrap"
          >
            Manage Catalog
          </button>
        </div>
        {catalogPreview.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No products in catalog yet.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 p-5">
            {catalogPreview.map((product) => (
              <div
                key={product.id}
                className="rounded-lg border border-slate-200 overflow-hidden bg-white flex flex-col"
              >
                <div className="aspect-square w-full bg-slate-100 overflow-hidden">
                  <ProductThumb
                    src={product.imageUrl}
                    alt={product.name}
                    className="w-full h-full rounded-none border-0"
                  />
                </div>
                <div className="p-3 space-y-1">
                  <p className="text-xs font-semibold text-slate-900 truncate">{product.name}</p>
                  <p className="text-[11px] text-slate-500 truncate">{product.categoryName}</p>
                  <div className="pt-1 flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="font-semibold text-slate-900">{currencyFmt.format(product.price)}</span>
                    <span className="text-slate-500">{product.availableQty} left</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Recent Orders</h2>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer whitespace-nowrap"
            >
              View All Orders
            </button>
          </div>
          {recentOrders.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No orders have been placed yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-3 px-5 font-medium">Order</th>
                    <th className="py-3 px-3 font-medium">Customer</th>
                    <th className="py-3 px-3 font-medium">Status</th>
                    <th className="py-3 px-5 font-medium text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-slate-50">
                      <td className="py-3 px-5 font-mono tabular-nums font-medium text-slate-900">
                        {order.orderNumber}
                      </td>
                      <td className="py-3 px-3 text-slate-600 truncate max-w-[160px]">{order.customerEmail}</td>
                      <td className="py-3 px-3 text-slate-700 font-medium">{order.status}</td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-900">
                        {currencyFmt.format(order.totalAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Low-Stock Alerts</h2>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer whitespace-nowrap"
            >
              Manage Stock
            </button>
          </div>
          {lowStock.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              All products are above their low-stock thresholds.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-3 px-5 font-medium">SKU</th>
                    <th className="py-3 px-3 font-medium">Product</th>
                    <th className="py-3 px-3 font-medium text-right">Available</th>
                    <th className="py-3 px-5 font-medium text-right">Threshold</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lowStock.slice(0, 6).map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-3 px-5 font-mono tabular-nums text-slate-900">{item.sku}</td>
                      <td className="py-3 px-3 text-slate-700 truncate max-w-[180px]">{item.productName}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-red-600">
                        {item.availableQty}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-500">
                        {item.lowStockThreshold}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

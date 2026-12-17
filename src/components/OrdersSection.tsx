import { useEffect, useState } from 'react';
import { api, ApiClientError } from '../api/client';
import type { Order, OrderStatus } from '../types/api';
import { RazorpayCheckoutModal } from './RazorpayCheckoutModal';

interface OrdersSectionProps {
  refreshToken: number;
}

const STATUS_FILTERS: (OrderStatus | 'ALL')[] = [
  'ALL',
  'PENDING_PAYMENT',
  'PAID',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'REFUNDED',
];

const NEXT_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING_PAYMENT: ['CANCELLED'],
  PAID: ['PROCESSING', 'CANCELLED', 'REFUNDED'],
  PROCESSING: ['SHIPPED', 'CANCELLED', 'REFUNDED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: ['REFUNDED'],
  CANCELLED: [],
  REFUNDED: [],
};

const currencyFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function OrdersSection({ refreshToken }: OrdersSectionProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'ALL'>('ALL');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [payingOrder, setPayingOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadOrders() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getOrders(statusFilter, page, 15);
      setOrders(res.content);
      setTotalPages(res.totalPages);
      if (selectedOrder) {
        const refreshed = res.content.find((o) => o.id === selectedOrder.id);
        if (refreshed) setSelectedOrder(refreshed);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load orders.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshToken, statusFilter, page]);

  async function handleTransition(orderId: number, targetStatus: OrderStatus) {
    setError(null);
    try {
      const updated = await api.updateOrderStatus(orderId, targetStatus, `Admin updated status to ${targetStatus}`);
      setSelectedOrder(updated);
      await loadOrders();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update order status.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {STATUS_FILTERS.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => {
              setPage(0);
              setStatusFilter(st);
            }}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              statusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
          {error}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading orders...</div>
        ) : orders.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No orders found for this filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-3 px-5 font-medium">Order Number</th>
                  <th className="py-3 px-3 font-medium">Customer</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 px-3 font-medium text-right">Items</th>
                  <th className="py-3 px-3 font-medium text-right">Total</th>
                  <th className="py-3 px-3 font-medium">Created</th>
                  <th className="py-3 px-5 font-medium text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50">
                    <td className="py-3 px-5 font-mono tabular-nums font-medium text-slate-900">
                      {order.orderNumber}
                    </td>
                    <td className="py-3 px-3 text-slate-700">{order.customerEmail}</td>
                    <td className="py-3 px-3 font-medium text-slate-800">{order.status}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                      {order.items.reduce((acc, i) => acc + i.quantity, 0)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                      {currencyFmt.format(order.totalAmount)}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-500">
                      {new Date(order.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap space-x-3">
                      {order.status === 'PENDING_PAYMENT' && (
                        <button
                          type="button"
                          onClick={() => setPayingOrder(order)}
                          className="text-blue-600 hover:text-blue-800 font-semibold cursor-pointer"
                        >
                          Pay via Razorpay
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(order)}
                        className="text-indigo-600 hover:text-indigo-800 font-medium cursor-pointer"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs disabled:opacity-40 cursor-pointer"
          >
            Previous
          </button>
          <span className="text-xs text-slate-600 font-mono tabular-nums">
            Page {page + 1} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page + 1 >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs disabled:opacity-40 cursor-pointer"
          >
            Next
          </button>
        </div>
      )}

      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 font-mono">
                  {selectedOrder.orderNumber}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {selectedOrder.customerEmail} · Status: {selectedOrder.status}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>

            {(NEXT_TRANSITIONS[selectedOrder.status].length > 0 ||
              selectedOrder.status === 'PENDING_PAYMENT') && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-600 mr-2">Actions:</span>
                {selectedOrder.status === 'PENDING_PAYMENT' && (
                  <button
                    type="button"
                    onClick={() => setPayingOrder(selectedOrder)}
                    className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer whitespace-nowrap"
                  >
                    Pay via Razorpay
                  </button>
                )}
                {NEXT_TRANSITIONS[selectedOrder.status].map((nextStatus) => (
                  <button
                    key={nextStatus}
                    type="button"
                    onClick={() => handleTransition(selectedOrder.id, nextStatus)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                      nextStatus === 'CANCELLED' || nextStatus === 'REFUNDED'
                        ? 'border border-red-300 text-red-700 hover:bg-red-50'
                        : 'bg-indigo-600 text-white hover:bg-indigo-700'
                    }`}
                  >
                    Mark {nextStatus}
                  </button>
                ))}
              </div>
            )}

            <div>
              <h4 className="text-xs font-semibold text-slate-700 mb-2">Line Items</h4>
              <table className="w-full text-left text-xs border border-slate-200 rounded-lg overflow-hidden">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="py-2 px-3 font-medium">SKU</th>
                    <th className="py-2 px-3 font-medium">Product</th>
                    <th className="py-2 px-3 font-medium text-right">Qty</th>
                    <th className="py-2 px-3 font-medium text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedOrder.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2 px-3 font-mono tabular-nums">{item.sku}</td>
                      <td className="py-2 px-3">{item.productName}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{item.quantity}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {currencyFmt.format(item.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-700 mb-2">Order Event Timeline</h4>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {selectedOrder.events.map((ev) => (
                  <div key={ev.id} className="px-3 py-2 text-xs flex items-center justify-between gap-4">
                    <div>
                      <span className="font-medium text-slate-900">
                        {ev.fromStatus ? `${ev.fromStatus} -> ${ev.toStatus}` : ev.toStatus}
                      </span>
                      <span className="text-slate-500"> · {ev.actorType}</span>
                      {ev.note && <p className="text-slate-600 mt-0.5">{ev.note}</p>}
                    </div>
                    <span className="font-mono tabular-nums text-slate-400 whitespace-nowrap">
                      {new Date(ev.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {payingOrder && (
        <RazorpayCheckoutModal
          order={payingOrder}
          onSuccess={() => {
            loadOrders();
          }}
          onFailed={() => {
            loadOrders();
          }}
          onClose={() => {
            setPayingOrder(null);
            loadOrders();
          }}
        />
      )}
    </div>
  );
}

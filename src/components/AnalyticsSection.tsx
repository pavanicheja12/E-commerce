import { useEffect, useState } from 'react';
import { api, ApiClientError } from '../api/client';
import type { SalesAnalytics } from '../types/api';

interface AnalyticsSectionProps {
  refreshToken: number;
}

const currencyFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function AnalyticsSection({ refreshToken }: AnalyticsSectionProps) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<SalesAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await api.getSalesAnalytics(days);
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof ApiClientError ? err.message : 'Failed to load sales analytics.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [days, refreshToken]);

  const maxDailyRevenue = data?.dailySales.reduce((m, d) => Math.max(m, d.revenue), 0) || 1;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {[7, 30, 90].map((windowDays) => (
          <button
            key={windowDays}
            type="button"
            onClick={() => setDays(windowDays)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              days === windowDays ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Last {windowDays} Days
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : data ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">{data.windowDays}-Day Revenue</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                {currencyFmt.format(data.windowRevenue)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">{data.windowDays}-Day Paid Orders</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                {data.windowOrderCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Average Order Value</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                {currencyFmt.format(data.averageOrderValue)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <section className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-4">Daily Revenue Trend</h2>
              {data.dailySales.length === 0 ? (
                <div className="h-48 flex items-center justify-center text-sm text-slate-500">
                  No captured revenue recorded in this window.
                </div>
              ) : (
                <div className="space-y-3">
                  <svg viewBox="0 0 600 180" className="w-full h-44 overflow-visible" role="img" aria-label="Daily revenue bar chart">
                    {data.dailySales.map((point, idx) => {
                      const barSlot = 600 / Math.max(data.dailySales.length, 1);
                      const barWidth = Math.max(8, Math.min(36, barSlot * 0.65));
                      const barHeight = Math.max(4, (point.revenue / maxDailyRevenue) * 145);
                      const x = idx * barSlot + (barSlot - barWidth) / 2;
                      const y = 160 - barHeight;
                      return (
                        <g key={point.date}>
                          <rect x={x} y={y} width={barWidth} height={barHeight} rx={4} fill="#4f46e5" />
                          <title>{`${point.date}: ${currencyFmt.format(point.revenue)} (${point.orderCount} orders)`}</title>
                        </g>
                      );
                    })}
                    <line x1="0" y1="162" x2="600" y2="162" stroke="#cbd5e1" strokeWidth="1" />
                  </svg>
                  <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500">
                    <span>{data.dailySales[0]?.date}</span>
                    <span>{data.dailySales[data.dailySales.length - 1]?.date}</span>
                  </div>
                </div>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-4">Orders by Status</h2>
              {Object.keys(data.ordersByStatus).length === 0 ? (
                <p className="text-sm text-slate-500">No orders recorded.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {Object.entries(data.ordersByStatus).map(([status, count]) => (
                    <div key={status} className="py-2.5 flex items-center justify-between text-xs">
                      <span className="text-slate-700 font-medium">{status}</span>
                      <span className="font-mono tabular-nums text-slate-900">{count}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">Top-Selling Products</h2>
            </div>
            {data.topProducts.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No product sales recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-3 px-5 font-medium">SKU</th>
                      <th className="py-3 px-3 font-medium">Product</th>
                      <th className="py-3 px-3 font-medium text-right">Units Sold</th>
                      <th className="py-3 px-5 font-medium text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.topProducts.map((item) => (
                      <tr key={item.productId} className="hover:bg-slate-50">
                        <td className="py-3 px-5 font-mono tabular-nums text-slate-900">{item.sku}</td>
                        <td className="py-3 px-3 font-medium text-slate-900">{item.productName}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                          {item.unitsSold}
                        </td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-900">
                          {currencyFmt.format(item.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}

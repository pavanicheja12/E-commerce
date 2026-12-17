import { useEffect, useState } from 'react';
import { api, ApiClientError } from '../api/client';
import type { InventoryItem } from '../types/api';

interface InventorySectionProps {
  refreshToken: number;
}

export function InventorySection({ refreshToken }: InventorySectionProps) {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editQty, setEditQty] = useState('');
  const [editThreshold, setEditThreshold] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadInventory() {
    setLoading(true);
    setError(null);
    try {
      if (lowStockOnly) {
        setItems(await api.getLowStock());
      } else {
        const res = await api.getInventory(0, 50);
        setItems(res.content);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load inventory.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadInventory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshToken, lowStockOnly]);

  function startEdit(item: InventoryItem) {
    setEditingId(item.productId);
    setEditQty(String(item.availableQty));
    setEditThreshold(String(item.lowStockThreshold));
  }

  async function saveEdit(productId: number) {
    setError(null);
    try {
      await api.updateInventory(productId, Number(editQty), Number(editThreshold));
      setEditingId(null);
      await loadInventory();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update stock.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setLowStockOnly(false)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              !lowStockOnly ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Inventory
          </button>
          <button
            type="button"
            onClick={() => setLowStockOnly(true)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              lowStockOnly ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Low Stock Only
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
          {error}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading inventory...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            {lowStockOnly ? 'No low-stock items detected.' : 'No inventory records found.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-3 px-5 font-medium">SKU</th>
                  <th className="py-3 px-3 font-medium">Product</th>
                  <th className="py-3 px-3 font-medium text-right">Available</th>
                  <th className="py-3 px-3 font-medium text-right">Reserved</th>
                  <th className="py-3 px-3 font-medium text-right">Low-Stock Threshold</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const isEditing = editingId === item.productId;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-3 px-5 font-mono tabular-nums text-slate-900">{item.sku}</td>
                      <td className="py-3 px-3 font-medium text-slate-900">{item.productName}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            min="0"
                            value={editQty}
                            onChange={(e) => setEditQty(e.target.value)}
                            className="w-20 rounded border border-slate-300 px-2 py-1 text-right"
                          />
                        ) : (
                          item.availableQty
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                        {item.reservedQty}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            min="0"
                            value={editThreshold}
                            onChange={(e) => setEditThreshold(e.target.value)}
                            className="w-20 rounded border border-slate-300 px-2 py-1 text-right"
                          />
                        ) : (
                          item.lowStockThreshold
                        )}
                      </td>
                      <td className={`py-3 px-3 font-medium ${item.lowStock ? 'text-amber-700' : 'text-emerald-700'}`}>
                        {item.lowStock ? 'Low Stock' : 'Healthy'}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap space-x-3">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => saveEdit(item.productId)}
                              className="text-indigo-600 hover:text-indigo-800 font-medium cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="text-slate-500 hover:text-slate-700 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="text-indigo-600 hover:text-indigo-800 font-medium cursor-pointer"
                          >
                            Adjust Stock
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

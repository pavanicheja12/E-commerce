/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import {
  BarChart3,
  Boxes,
  CreditCard,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Package,
  RefreshCw,
  ShoppingCart,
  Users,
} from 'lucide-react';
import { api, clearAuthSession, setAuthSession } from './api/client';
import { AnalyticsSection } from './components/AnalyticsSection';
import { CustomersSection } from './components/CustomersSection';
import { InventorySection } from './components/InventorySection';
import { LoginModal } from './components/LoginView';
import { OrdersSection } from './components/OrdersSection';
import { OverviewSection } from './components/OverviewSection';
import { ProductsSection } from './components/ProductsSection';
import { StorefrontCheckoutSection } from './components/StorefrontCheckoutSection';
import type { AuthPayload, UserSummary } from './types/api';

type DashboardTab =
  | 'overview'
  | 'storefront'
  | 'products'
  | 'inventory'
  | 'orders'
  | 'customers'
  | 'analytics';

const NAV_ITEMS: { id: DashboardTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'storefront', label: 'Storefront & Pay', icon: CreditCard },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
  { id: 'orders', label: 'Orders', icon: ShoppingCart },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'analytics', label: 'Sales Analytics', icon: BarChart3 },
];

export default function App() {
  const [adminUser, setAdminUser] = useState<UserSummary | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [refreshToken, setRefreshToken] = useState(0);

  function handleAuthenticated(auth: AuthPayload) {
    setAuthSession(auth.accessToken, auth.refreshToken, () => {
      setAdminUser(null);
    });
    setAdminUser(auth.user);
    setRefreshToken((n) => n + 1);
  }

  async function handleSignOut() {
    try {
      await api.logout();
    } catch {
      // Clear local session regardless of network outcome
    } finally {
      clearAuthSession();
      setAdminUser(null);
      setRefreshToken((n) => n + 1);
    }
  }

  const activeLabel = NAV_ITEMS.find((i) => i.id === activeTab)?.label ?? 'Overview';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <aside className="w-60 shrink-0 border-r border-slate-200 bg-white flex flex-col justify-between">
        <div>
          <div className="px-5 py-5 border-b border-slate-200">
            <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              ApexCommerce
            </span>
          </div>
          <nav className="p-3 space-y-1" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 space-y-3">
          {adminUser ? (
            <>
              <div className="flex items-center gap-2.5">
                {adminUser.avatarUrl ? (
                  <img
                    src={adminUser.avatarUrl}
                    alt={adminUser.fullName}
                    className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-700 flex items-center justify-center text-xs font-semibold shrink-0">
                    {adminUser.fullName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="text-xs min-w-0">
                  <p className="font-medium text-slate-900 truncate">{adminUser.fullName}</p>
                  <p className="text-slate-500 truncate">{adminUser.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-8 border-b border-slate-200 bg-white flex items-center justify-between gap-8">
          <div className="text-sm text-slate-500 whitespace-nowrap">
            <span>Workspace</span>
            <span className="mx-2 text-slate-300">/</span>
            <span className="font-semibold text-slate-900">{activeLabel}</span>
          </div>
          <div className="flex items-center gap-2.5">
            {!adminUser && (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Sign In / Google</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setRefreshToken((n) => n + 1)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Data</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-8 max-w-7xl w-full space-y-6">
          {activeTab === 'overview' && (
            <OverviewSection
              refreshToken={refreshToken}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}
          {activeTab === 'storefront' && (
            <StorefrontCheckoutSection
              refreshToken={refreshToken}
              signedInEmail={adminUser?.email}
              onOrderCompleted={() => setRefreshToken((n) => n + 1)}
              onNavigateOrders={() => setActiveTab('orders')}
            />
          )}
          {activeTab === 'products' && <ProductsSection refreshToken={refreshToken} />}
          {activeTab === 'inventory' && <InventorySection refreshToken={refreshToken} />}
          {activeTab === 'orders' && <OrdersSection refreshToken={refreshToken} />}
          {activeTab === 'customers' && <CustomersSection refreshToken={refreshToken} />}
          {activeTab === 'analytics' && <AnalyticsSection refreshToken={refreshToken} />}
        </main>
      </div>

      {authModalOpen && (
        <LoginModal
          onAuthenticated={handleAuthenticated}
          onClose={() => setAuthModalOpen(false)}
        />
      )}
    </div>
  );
}

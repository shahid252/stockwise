import { Suspense } from 'react';
import { Outlet } from 'react-router';
import { PageHeader } from '@/components/common/page-header';
import { StatCard, StatGrid } from '@/components/common/stat-card';
import { TabNav } from '@/components/common/tab-nav';
import { useProductStats } from '@/features/inventory/api';
import { useMoney } from '@/features/settings/api';
import { formatNumber, pluralize } from '@/lib/format';

const TABS = [
  { to: '/inventory', label: 'Products', end: true },
  { to: '/inventory/categories', label: 'Categories' },
];

/** Frame for the Inventory module: headline figures, then the Products and Categories tabs. */
export default function InventoryPage() {
  const stats = useProductStats();
  const money = useMoney();
  const data = stats.data;

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader
        title="Inventory"
        description="Every product, its stock level and what it is worth."
      />

      <StatGrid>
        <StatCard
          lead
          label="Products"
          loading={stats.isLoading}
          value={data && formatNumber(data.products)}
          hint={data && `Across ${pluralize(data.categories, 'category', 'categories')}`}
        />
        <StatCard
          label="Low stock"
          to="/inventory?stock=LOW_STOCK"
          loading={stats.isLoading}
          value={data && formatNumber(data.lowStock)}
          hint="At or below reorder level"
        />
        <StatCard
          label="Out of stock"
          to="/inventory?stock=OUT_OF_STOCK"
          loading={stats.isLoading}
          value={data && formatNumber(data.outOfStock)}
          hint={
            data && (data.notOnOrder > 0 ? `${formatNumber(data.notOnOrder)} low or out, not on order` : 'Restocks are on order')
          }
          hintTone={data && data.notOnOrder > 0 ? 'negative' : 'neutral'}
        />
        <StatCard
          label="Inventory value"
          loading={stats.isLoading}
          value={data && money.rounded(data.inventoryValue)}
          hint="At cost"
        />
      </StatGrid>

      <div className="space-y-5">
        <TabNav label="Inventory sections" tabs={TABS} />
        {/* Switching tabs keeps the header and figures in place while the tab loads. */}
        <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" aria-busy="true" />}>
          <Outlet />
        </Suspense>
      </div>
    </div>
  );
}

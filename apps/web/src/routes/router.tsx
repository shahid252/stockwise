import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { createBrowserRouter, type RouteObject } from 'react-router';
import { AppShell } from '@/components/layout/app-shell';
import { PublicOnly, RequireAuth, RequirePermission } from '@/features/auth/route-guards';
import { HomeRoute } from '@/features/landing/home-route';
import type { Permission } from '@/lib/permissions';
import type { RouteHandle } from '@/routes/handle';
import { NotFoundPage, RouteErrorPage } from '@/routes/route-states';

const LoginPage = lazy(() => import('@/features/auth/login-page'));
const SignupPage = lazy(() => import('@/features/auth/signup-page'));
const ForgotPasswordPage = lazy(() => import('@/features/auth/forgot-password-page'));
const ResetPasswordPage = lazy(() => import('@/features/auth/reset-password-page'));
const InventoryPage = lazy(() => import('@/features/inventory/inventory-page'));
const SettingsPage = lazy(() => import('@/features/settings/settings-page'));

type PageModule = Promise<{ default: ComponentType }>;

/** One page route: code-split, with its breadcrumb and optional permission. */
function page(
  path: string | undefined,
  load: () => PageModule,
  handle: RouteHandle,
  permission?: Permission,
): RouteObject {
  const Page = lazy(load);
  const element: ReactNode = permission ? (
    <RequirePermission permission={permission}>
      <Page />
    </RequirePermission>
  ) : (
    <Page />
  );
  return path === undefined ? { index: true, element, handle } : { path, element, handle };
}

/** A URL segment that only contributes a breadcrumb and groups its child pages. */
function section(path: string, crumb: string, children: RouteObject[]): RouteObject {
  return { path, handle: { crumb } satisfies RouteHandle, children };
}

export const router = createBrowserRouter([
  {
    // The public landing page for visitors; signed-in members are sent on to /dashboard.
    path: '/',
    element: <HomeRoute />,
    errorElement: <RouteErrorPage />,
  },
  {
    path: '/forgot-password',
    element: (
      <PublicOnly>
        <Suspense fallback={null}>
          <ForgotPasswordPage />
        </Suspense>
      </PublicOnly>
    ),
    errorElement: <RouteErrorPage />,
  },
  {
    path: '/reset-password',
    element: (
      <Suspense fallback={null}>
        <ResetPasswordPage />
      </Suspense>
    ),
    errorElement: <RouteErrorPage />,
  },
  {
    path: '/signup',
    element: (
      <PublicOnly>
        <Suspense fallback={null}>
          <SignupPage />
        </Suspense>
      </PublicOnly>
    ),
    errorElement: <RouteErrorPage />,
  },
  {
    path: '/login',
    element: (
      <PublicOnly>
        <Suspense fallback={null}>
          <LoginPage />
        </Suspense>
      </PublicOnly>
    ),
    errorElement: <RouteErrorPage />,
  },
  {
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    errorElement: <RouteErrorPage />,
    children: [
      page('dashboard', () => import('@/features/dashboard/overview-page'), {
        crumb: 'Overview',
        dateRange: true,
      }),
      section('inventory', 'Inventory', [
        {
          element: <InventoryPage />,
          children: [
            page(undefined, () => import('@/features/inventory/products-tab'), {}),
            page('categories', () => import('@/features/inventory/categories-tab'), {
              crumb: 'Categories',
            }),
          ],
        },
        page(':id', () => import('@/features/inventory/product-detail-page'), {
          crumb: 'Product details',
        }),
      ]),
      section('sales', 'Sales', [
        page('new', () => import('@/features/sales/new-sale-page'), { crumb: 'New sale' }),
      ]),
      section('udhaar', 'Installments', [
        page(undefined, () => import('@/features/udhaar/udhaar-page'), {}),
        page(':id', () => import('@/features/udhaar/udhaar-customer-page'), {
          crumb: 'Customer bill',
        }),
      ]),
      section('orders', 'Orders', [
        page(undefined, () => import('@/features/orders/orders-page'), { dateRange: true }),
        page('new', () => import('@/features/orders/order-form-page'), { crumb: 'New order' }),
        page(':id', () => import('@/features/orders/order-detail-page'), {
          crumb: 'Order details',
        }),
      ]),
      section('purchase-orders', 'Purchase orders', [
        page(undefined, () => import('@/features/purchase-orders/purchase-orders-page'), {
          dateRange: true,
        }),
        page(
          'new',
          () => import('@/features/purchase-orders/purchase-order-form-page'),
          { crumb: 'New purchase order' },
          'purchasing.manage',
        ),
        page(':id', () => import('@/features/purchase-orders/purchase-order-detail-page'), {
          crumb: 'Purchase order details',
        }),
        page(
          ':id/edit',
          () => import('@/features/purchase-orders/purchase-order-form-page'),
          { crumb: 'Edit purchase order' },
          'purchasing.manage',
        ),
      ]),
      section('suppliers', 'Suppliers', [
        page(undefined, () => import('@/features/suppliers/suppliers-page'), {}),
        page(':id', () => import('@/features/suppliers/supplier-detail-page'), {
          crumb: 'Supplier details',
        }),
      ]),
      section('customers', 'Customers', [
        page(undefined, () => import('@/features/customers/customers-page'), {}),
        page(':id', () => import('@/features/customers/customer-detail-page'), {
          crumb: 'Customer details',
        }),
      ]),
      page(
        'stock-adjustments',
        () => import('@/features/stock-adjustments/stock-adjustments-page'),
        {
          crumb: 'Stock adjustments',
          dateRange: true,
        },
      ),
      page('analytics', () => import('@/features/analytics/analytics-page'), {
        crumb: 'Analytics',
        dateRange: true,
      }),
      page('reports', () => import('@/features/reports/reports-page'), {
        crumb: 'Reports',
        dateRange: true,
      }),
      section('settings', 'Settings', [
        {
          element: <SettingsPage />,
          children: [
            page(undefined, () => import('@/features/settings/workspace-tab'), {}),
            page(
              'team',
              () => import('@/features/settings/team-tab'),
              { crumb: 'Team' },
              'team.manage',
            ),
            page('account', () => import('@/features/settings/account-tab'), { crumb: 'Account' }),
          ],
        },
      ]),
      page('more', () => import('@/features/more/more-page'), { crumb: 'More' }),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

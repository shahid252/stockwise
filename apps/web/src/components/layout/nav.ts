import {
  ArrowLeftRightIcon,
  ChartColumnIcon,
  ContactRoundIcon,
  EllipsisIcon,
  FactoryIcon,
  FileTextIcon,
  HandCoinsIcon,
  LayoutGridIcon,
  PackageIcon,
  ReceiptTextIcon,
  ShoppingCartIcon,
  SettingsIcon,
  TruckIcon,
  type LucideIcon,
} from 'lucide-react';
import type { WorkspaceSummary } from '@/types/api';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Match the path exactly. */
  end?: boolean;
  /** A count from the workspace summary to show as a badge when above zero. */
  badge?: keyof WorkspaceSummary;
  badgeLabel?: string;
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

const overview: NavItem = { to: '/dashboard', label: 'Overview', icon: LayoutGridIcon, end: true };
const inventory: NavItem = { to: '/inventory', label: 'Inventory', icon: PackageIcon };
const orders: NavItem = { to: '/orders', label: 'Orders', icon: ReceiptTextIcon };
const analytics: NavItem = { to: '/analytics', label: 'Analytics', icon: ChartColumnIcon };

export const NAV_SECTIONS: NavSection[] = [
  {
    label: 'Workspace',
    items: [
      overview,
      { to: '/sales/new', label: 'New sale', icon: ShoppingCartIcon },
      { to: '/udhaar', label: 'Installments', icon: HandCoinsIcon },
      inventory,
      orders,
      { to: '/purchase-orders', label: 'Purchase orders', icon: TruckIcon },
      { to: '/suppliers', label: 'Suppliers', icon: FactoryIcon },
      { to: '/customers', label: 'Customers', icon: ContactRoundIcon },
      {
        to: '/stock-adjustments',
        label: 'Stock adjustments',
        icon: ArrowLeftRightIcon,
        badge: 'adjustmentsAwaitingReview',
        badgeLabel: 'awaiting review',
      },
    ],
  },
  {
    label: 'Insights',
    items: [analytics, { to: '/reports', label: 'Reports', icon: FileTextIcon }],
  },
  {
    label: 'Admin',
    items: [{ to: '/settings', label: 'Settings', icon: SettingsIcon }],
  },
];

/** The five destinations of the phone tab bar. Everything else is reached through "More". */
export const TAB_BAR_ITEMS: NavItem[] = [
  overview,
  inventory,
  orders,
  analytics,
  { to: '/more', label: 'More', icon: EllipsisIcon },
];

/** Routes that live behind the "More" tab on phones, so that tab stays highlighted on them. */
export const MORE_ROUTES = [
  '/more',
  '/purchase-orders',
  '/suppliers',
  '/customers',
  '/stock-adjustments',
  '/reports',
  '/settings',
];

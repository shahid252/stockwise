import type { UserRole } from '@/types/api';

/**
 * What each role may do. The API enforces the same rules; this copy only decides what the
 * interface offers, so nobody is shown an action that would be refused.
 */
export type Permission =
  | 'catalog.manage' // products, categories, suppliers
  | 'purchasing.manage' // purchase orders
  | 'orders.cancel'
  | 'adjustments.review'
  | 'reports.export'
  | 'settings.manage'
  | 'team.manage';

const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<Permission>> = {
  ADMIN: new Set<Permission>([
    'catalog.manage',
    'purchasing.manage',
    'orders.cancel',
    'adjustments.review',
    'reports.export',
    'settings.manage',
    'team.manage',
  ]),
  MANAGER: new Set<Permission>([
    'catalog.manage',
    'purchasing.manage',
    'orders.cancel',
    'adjustments.review',
    'reports.export',
  ]),
  STAFF: new Set<Permission>(),
};

export function can(role: UserRole | undefined, permission: Permission): boolean {
  return role ? ROLE_PERMISSIONS[role].has(permission) : false;
}

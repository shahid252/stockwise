import type { Permission } from '@/lib/permissions';

/**
 * The "How to use Stockwise" steps, in order. This is the one place to edit them.
 *
 * `id` must match the API's step ids (apps/api/src/modules/setup-guide/setup-guide.logic.ts).
 * "Completes when" is decided by the API from real data, so a step turns done only after the
 * action truly succeeded; it is written here so the rule is easy to find.
 */
export type StepId =
  'account' | 'workspace' | 'categories' | 'suppliers' | 'products' | 'customers' | 'team';

export interface StepDef {
  id: StepId;
  title: string;
  /** One line under the title in the checklist. */
  description: string;
  /** Where the task is done. Null for a step with no page. */
  route: string | null;
  /** The page, as shown to the person. */
  pageLabel: string;
  /** Shown in the coach bar on the step's page. */
  instruction: string;
  /** Toast after the step completes. */
  doneToast: string;
  /** What the person needs to be allowed to do the step. Undefined: anyone. */
  permission?: Permission;
  /** Documentation of the API's completion rule. */
  completesWhen: string;
}

export const STEPS: readonly StepDef[] = [
  {
    id: 'account',
    title: 'Create your account',
    description: 'You signed up, so this one is done.',
    route: null,
    pageLabel: 'Sign up',
    instruction: 'Your account is ready.',
    doneToast: 'Account created',
    completesWhen: 'Always done.',
  },
  {
    id: 'workspace',
    title: 'Set up your workspace',
    description:
      'Shop name, contact and currency, plus the default reorder threshold: the stock level below which you get a low-stock alert.',
    route: '/settings',
    pageLabel: 'Settings → Workspace',
    instruction:
      'Fill in your shop name, contact and currency, set the default reorder threshold, then save.',
    doneToast: 'Workspace saved',
    permission: 'settings.manage',
    completesWhen: 'An admin saves the workspace settings.',
  },
  {
    id: 'categories',
    title: 'Add your categories',
    description: 'Groups for your products, for example Grocery or Mobile Accessories.',
    route: '/inventory/categories',
    pageLabel: 'Inventory → Categories',
    instruction: 'Add at least one category, for example Grocery or Mobile Accessories.',
    doneToast: 'Category added',
    permission: 'catalog.manage',
    completesWhen: 'At least one category exists.',
  },
  {
    id: 'suppliers',
    title: 'Add your suppliers',
    description: 'The people or companies your shop buys stock from.',
    route: '/suppliers',
    pageLabel: 'Suppliers',
    instruction: 'Add the people or companies you buy stock from.',
    doneToast: 'Supplier added',
    permission: 'catalog.manage',
    completesWhen: 'At least one supplier exists.',
  },
  {
    id: 'products',
    title: 'Add your first product',
    description:
      'SKU, name, category, supplier, cost price, sale price, reorder level and starting quantity.',
    route: '/inventory',
    pageLabel: 'Inventory → Products → Add product',
    instruction:
      'Press Add product. Fill in SKU, name, category, supplier, cost price, sale price, reorder level and starting quantity.',
    doneToast: 'Product added',
    permission: 'catalog.manage',
    completesWhen: 'At least one product exists.',
  },
  {
    id: 'customers',
    title: 'Add your customers',
    description: 'The people who buy from you. They are records, not logins.',
    route: '/customers',
    pageLabel: 'Customers',
    instruction: 'Add the people who buy from you.',
    doneToast: 'Customer added',
    completesWhen: 'At least one customer exists.',
  },
  {
    id: 'team',
    title: 'Invite your team',
    description: 'Create staff and manager accounts for the people who help you run the shop.',
    route: '/settings/team',
    pageLabel: 'Settings → Team',
    instruction: 'Add a staff or manager account for each person who helps you.',
    doneToast: 'Team member added',
    permission: 'team.manage',
    completesWhen: 'An admin adds a team member.',
  },
];

export const STEP_COUNT = STEPS.length;

export function stepDef(id: StepId): StepDef {
  const found = STEPS.find((step) => step.id === id);
  if (!found) throw new Error(`Unknown setup step: ${id}`);
  return found;
}

export function stepNumber(id: StepId): number {
  return STEPS.findIndex((step) => step.id === id) + 1;
}

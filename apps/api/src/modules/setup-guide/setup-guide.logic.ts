/**
 * The "How to use Stockwise" guide: which steps are done and what is saved per person. Pure rules,
 * so they can be tested without a database. Keep the step ids in step with the web app's steps.ts.
 */
export const STEP_IDS = [
  'account',
  'workspace',
  'categories',
  'suppliers',
  'products',
  'customers',
  'team',
] as const;
export type StepId = (typeof STEP_IDS)[number];

export const PANELS = ['welcome', 'open', 'minimized', 'closed'] as const;
export type Panel = (typeof PANELS)[number];

/** What is stored on the user. */
export interface StoredGuide {
  panel: Panel;
  /** Steps the person ticked by hand ("Mark as done"). */
  manual: StepId[];
  /** The step they last opened from the checklist, so its page can show a tip. */
  activeStep: StepId | null;
}

/** Facts read from the real data. A step is done automatically when its fact is true. */
export interface GuideFacts {
  workspaceSaved: boolean;
  categories: number;
  suppliers: number;
  products: number;
  customers: number;
  /** Team members an admin added. */
  teamMembersAdded: number;
}

export interface GuideStep {
  id: StepId;
  done: boolean;
  /** True when the person ticked it by hand and the data does not show it yet. */
  manual: boolean;
}

/** A person who has never had a guide state: the guide stays closed until they open it. */
export const DEFAULT_GUIDE: StoredGuide = { panel: 'closed', manual: [], activeStep: null };

export function autoDone(id: StepId, facts: GuideFacts): boolean {
  switch (id) {
    case 'account':
      return true;
    case 'workspace':
      return facts.workspaceSaved;
    case 'categories':
      return facts.categories > 0;
    case 'suppliers':
      return facts.suppliers > 0;
    case 'products':
      return facts.products > 0;
    case 'customers':
      return facts.customers > 0;
    case 'team':
      return facts.teamMembersAdded > 0;
  }
}

export function computeSteps(facts: GuideFacts, manual: readonly StepId[]): GuideStep[] {
  return STEP_IDS.map((id) => {
    const auto = autoDone(id, facts);
    const ticked = manual.includes(id);
    return { id, done: auto || ticked, manual: ticked && !auto };
  });
}

/** Reads whatever is stored, tolerating a missing or damaged value. */
export function parseStored(value: unknown): StoredGuide {
  if (typeof value !== 'object' || value === null) return { ...DEFAULT_GUIDE, manual: [] };
  const raw = value as Record<string, unknown>;
  const panel = PANELS.find((p) => p === raw.panel) ?? 'closed';
  const manual = Array.isArray(raw.manual)
    ? STEP_IDS.filter((id) => (raw.manual as unknown[]).includes(id))
    : [];
  const activeStep = STEP_IDS.find((id) => id === raw.activeStep) ?? null;
  return { panel, manual, activeStep };
}

export interface GuideChange {
  panel?: Panel;
  activeStep?: StepId | null;
  markDone?: StepId;
  unmarkDone?: StepId;
}

export function applyChange(current: StoredGuide, change: GuideChange): StoredGuide {
  const manual = new Set(current.manual);
  if (change.markDone) manual.add(change.markDone);
  if (change.unmarkDone) manual.delete(change.unmarkDone);
  return {
    panel: change.panel ?? current.panel,
    activeStep: change.activeStep === undefined ? current.activeStep : change.activeStep,
    manual: STEP_IDS.filter((id) => manual.has(id)),
  };
}

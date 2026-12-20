import type { StepId } from './steps';

/** The guide's panel. "welcome" is the first-time popup. */
export type Panel = 'welcome' | 'open' | 'minimized' | 'closed';

export interface UiState {
  panel: Panel;
  /** The "Close the setup guide?" dialog is showing. */
  confirmingClose: boolean;
}

export type GuideEvent =
  | 'start' // welcome: Start the guide
  | 'later' // welcome: Maybe later
  | 'minimize'
  | 'expand'
  | 'requestClose' // the Close button: asks first
  | 'keepOpen' // the confirmation: Keep guide open, or Escape
  | 'confirmClose' // the confirmation: Yes, close it
  | 'reopen'; // Help → Setup guide

/**
 * Every change to the panel goes through here. The one rule worth its own tests: the guide can
 * only close through the confirmation, and only "confirmClose" completes it.
 */
export function reduce(state: UiState, event: GuideEvent): UiState {
  switch (event) {
    case 'start':
      return state.panel === 'welcome' ? { panel: 'open', confirmingClose: false } : state;
    case 'later':
      return state.panel === 'welcome' ? { panel: 'minimized', confirmingClose: false } : state;
    case 'minimize':
      return state.panel === 'open' ? { panel: 'minimized', confirmingClose: false } : state;
    case 'expand':
      return state.panel === 'minimized' ? { panel: 'open', confirmingClose: false } : state;
    case 'requestClose':
      return state.panel === 'open' ? { ...state, confirmingClose: true } : state;
    case 'keepOpen':
      return { ...state, confirmingClose: false };
    case 'confirmClose':
      return state.confirmingClose ? { panel: 'closed', confirmingClose: false } : state;
    case 'reopen':
      return { panel: 'open', confirmingClose: false };
  }
}

export interface StepStatus {
  id: StepId;
  done: boolean;
  manual: boolean;
}

/** The first step that is not done and that this person is allowed to do. */
export function nextStepId(
  steps: readonly StepStatus[],
  canDo: (id: StepId) => boolean,
): StepId | null {
  return steps.find((step) => !step.done && canDo(step.id))?.id ?? null;
}

/** Steps that turned done between two reads of the guide. Nothing before the first read. */
export function newlyDone(
  before: readonly StepStatus[] | null,
  after: readonly StepStatus[],
): StepId[] {
  if (!before) return [];
  const wasDone = new Set(before.filter((step) => step.done).map((step) => step.id));
  return after.filter((step) => step.done && !wasDone.has(step.id)).map((step) => step.id);
}

export function closeQuestion(done: number, total: number): string {
  return `You have done ${done} of ${total} steps. You can bring it back any time from Help → Setup guide in the sidebar.`;
}

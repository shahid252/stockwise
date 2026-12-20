import { describe, expect, it } from 'vitest';
import {
  closeQuestion,
  newlyDone,
  nextStepId,
  reduce,
  type GuideEvent,
  type StepStatus,
  type UiState,
} from './guide-state';
import type { StepId } from './steps';

const run = (start: UiState, ...events: GuideEvent[]) => events.reduce(reduce, start);
const welcome: UiState = { panel: 'welcome', confirmingClose: false };
const open: UiState = { panel: 'open', confirmingClose: false };

describe('welcome popup', () => {
  it('Start the guide opens the panel; Maybe later keeps it as a small pill', () => {
    expect(run(welcome, 'start').panel).toBe('open');
    expect(run(welcome, 'later').panel).toBe('minimized');
  });
});

describe('minimize and expand', () => {
  it('round-trips between the panel and the pill', () => {
    expect(run(open, 'minimize').panel).toBe('minimized');
    expect(run(open, 'minimize', 'expand').panel).toBe('open');
  });
});

describe('close confirmation', () => {
  it('asks first: the Close button alone does not close the guide', () => {
    const asking = run(open, 'requestClose');
    expect(asking).toEqual({ panel: 'open', confirmingClose: true });
  });

  it('Keep guide open (or Escape) leaves the guide open', () => {
    expect(run(open, 'requestClose', 'keepOpen')).toEqual(open);
  });

  it('only Yes, close it closes the guide', () => {
    expect(run(open, 'requestClose', 'confirmClose')).toEqual({
      panel: 'closed',
      confirmingClose: false,
    });
  });

  it('cannot be closed without asking', () => {
    expect(run(open, 'confirmClose').panel).toBe('open');
    expect(run(open, 'requestClose', 'keepOpen', 'confirmClose').panel).toBe('open');
  });

  it('can be closed from the pill only by expanding first', () => {
    const pill = run(open, 'minimize');
    expect(run(pill, 'requestClose').confirmingClose).toBe(false);
  });

  it('says how far the person got', () => {
    expect(closeQuestion(3, 7)).toContain('3 of 7 steps');
    expect(closeQuestion(3, 7)).toContain('Help → Setup guide');
  });
});

describe('reopen', () => {
  it('always reopens the panel, even after it was closed', () => {
    const closed: UiState = { panel: 'closed', confirmingClose: false };
    expect(run(closed, 'reopen').panel).toBe('open');
  });
});

const step = (id: StepId, done: boolean): StepStatus => ({ id, done, manual: false });

describe('next step', () => {
  const steps = [step('account', true), step('workspace', false), step('categories', false)];

  it('is the first step not done', () => {
    expect(nextStepId(steps, () => true)).toBe('workspace');
  });

  it('skips steps this person is not allowed to do', () => {
    expect(nextStepId(steps, (id) => id !== 'workspace')).toBe('categories');
  });

  it('is nothing when everything is done', () => {
    expect(nextStepId([step('account', true)], () => true)).toBeNull();
  });
});

describe('newly completed steps', () => {
  const before = [step('account', true), step('categories', false), step('suppliers', false)];

  it('reports only steps that turned done', () => {
    const after = [step('account', true), step('categories', true), step('suppliers', false)];
    expect(newlyDone(before, after)).toEqual(['categories']);
  });

  it('reports nothing on the very first read', () => {
    expect(newlyDone(null, [step('account', true), step('categories', true)])).toEqual([]);
  });

  it('reports nothing when nothing changed', () => {
    expect(newlyDone(before, before)).toEqual([]);
  });
});

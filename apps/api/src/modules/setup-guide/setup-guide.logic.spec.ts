import {
  applyChange,
  computeSteps,
  DEFAULT_GUIDE,
  type GuideFacts,
  parseStored,
} from './setup-guide.logic';

const none: GuideFacts = {
  workspaceSaved: false,
  categories: 0,
  suppliers: 0,
  products: 0,
  customers: 0,
  teamMembersAdded: 0,
};
const doneIds = (facts: GuideFacts, manual: Parameters<typeof computeSteps>[1] = []) =>
  computeSteps(facts, manual)
    .filter((s) => s.done)
    .map((s) => s.id);

describe('setup guide steps', () => {
  it('has only the account step done for a brand-new workspace', () => {
    expect(doneIds(none)).toEqual(['account']);
  });

  it('completes each step from the matching real data', () => {
    expect(doneIds({ ...none, workspaceSaved: true })).toEqual(['account', 'workspace']);
    expect(doneIds({ ...none, categories: 1 })).toEqual(['account', 'categories']);
    expect(doneIds({ ...none, suppliers: 2 })).toEqual(['account', 'suppliers']);
    expect(doneIds({ ...none, products: 3 })).toEqual(['account', 'products']);
    expect(doneIds({ ...none, customers: 1 })).toEqual(['account', 'customers']);
    expect(doneIds({ ...none, teamMembersAdded: 1 })).toEqual(['account', 'team']);
  });

  it('marks every step done for an existing workspace that already has all its data', () => {
    const all: GuideFacts = {
      workspaceSaved: true,
      categories: 5,
      suppliers: 4,
      products: 30,
      customers: 9,
      teamMembersAdded: 2,
    };
    expect(computeSteps(all, []).every((s) => s.done)).toBe(true);
  });

  it('lets a person tick a step by hand, and says so', () => {
    const steps = computeSteps({ ...none, categories: 1 }, ['categories', 'team']);
    expect(steps.find((s) => s.id === 'team')).toEqual({ id: 'team', done: true, manual: true });
    // Real data wins: a step the data already shows is not reported as hand-ticked.
    expect(steps.find((s) => s.id === 'categories')).toEqual({
      id: 'categories',
      done: true,
      manual: false,
    });
  });
});

describe('stored guide state', () => {
  it('starts closed for someone who has no saved state', () => {
    expect(parseStored(null)).toEqual(DEFAULT_GUIDE);
  });

  it('drops unknown values instead of trusting them', () => {
    expect(parseStored({ panel: 'hacked', manual: ['team', 'nope'], activeStep: 'x' })).toEqual({
      panel: 'closed',
      manual: ['team'],
      activeStep: null,
    });
  });

  it('applies changes without losing the rest', () => {
    const open = applyChange(DEFAULT_GUIDE, { panel: 'open', activeStep: 'categories' });
    const ticked = applyChange(open, { markDone: 'suppliers' });
    expect(ticked).toEqual({ panel: 'open', activeStep: 'categories', manual: ['suppliers'] });
    expect(applyChange(ticked, { unmarkDone: 'suppliers', panel: 'minimized' })).toEqual({
      panel: 'minimized',
      activeStep: 'categories',
      manual: [],
    });
  });
});

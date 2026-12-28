import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/auth-context';
import { GUIDE_KEY, saveGuide, useGuideQuery, type GuideChange, type GuideData } from './api';
import { newlyDone, nextStepId, reduce, type GuideEvent, type Panel } from './guide-state';
import { STEP_COUNT, stepDef, STEPS, type StepId } from './steps';

interface GuideContextValue {
  /** Null until the guide has loaded, and for a signed-out visitor. */
  data: GuideData | null;
  panel: Panel;
  confirmingClose: boolean;
  nextStep: StepId | null;
  /** Whether this person's role may do the step. */
  canDo: (id: StepId) => boolean;
  /** The step whose coach bar shows on the current page, if any. */
  coachStep: StepId | null;
  send: (event: GuideEvent) => void;
  openStep: (id: StepId) => void;
  markDone: (id: StepId) => void;
  hideTip: (id: StepId) => void;
  goToOverview: () => void;
}

const GuideContext = createContext<GuideContextValue | null>(null);

export function useSetupGuide(): GuideContextValue {
  const value = useContext(GuideContext);
  if (!value) throw new Error('useSetupGuide must be used inside <SetupGuideProvider>');
  return value;
}

/** Holds the guide's saved state, applies panel changes, and watches for steps turning done. */
export function SetupGuideProvider({ children }: { children: ReactNode }) {
  const { status, can } = useAuth();
  const client = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const query = useGuideQuery(status === 'authenticated');
  const data = query.data ?? null;

  const [confirmingClose, setConfirmingClose] = useState(false);
  const [hiddenTips, setHiddenTips] = useState<ReadonlySet<StepId>>(new Set());

  // Latest values for handlers that run after a re-render (dialog callbacks).
  const panelRef = useRef<Panel>('closed');
  const confirmingRef = useRef(false);
  panelRef.current = data?.panel ?? 'closed';
  confirmingRef.current = confirmingClose;

  const canDo = useCallback(
    (id: StepId) => {
      const permission = stepDef(id).permission;
      return permission ? can(permission) : true;
    },
    [can],
  );

  /** Save a change and show it straight away; undo it if the save fails. */
  const saves = useRef<Promise<unknown>>(Promise.resolve());
  const latest = useRef(0);
  const apply = useCallback(
    (change: GuideChange) => {
      const before = client.getQueryData<GuideData>(GUIDE_KEY);
      if (before) {
        client.setQueryData<GuideData>(GUIDE_KEY, {
          ...before,
          panel: change.panel ?? before.panel,
          activeStep: change.activeStep === undefined ? before.activeStep : change.activeStep,
        });
      }
      // Saves go one after another, and only the newest answer is shown, so a slow earlier save
      // can never put an older state back on screen.
      const mine = ++latest.current;
      saves.current = saves.current
        .catch(() => undefined)
        .then(() => saveGuide(change))
        .then((fresh) => {
          if (mine === latest.current) client.setQueryData(GUIDE_KEY, fresh);
        })
        .catch(() => {
          if (mine === latest.current) {
            if (before) client.setQueryData(GUIDE_KEY, before);
            toast.error('Could not save your setup guide. Try again.');
          }
        });
    },
    [client],
  );

  const send = useCallback(
    (event: GuideEvent) => {
      const current = { panel: panelRef.current, confirmingClose: confirmingRef.current };
      const next = reduce(current, event);
      confirmingRef.current = next.confirmingClose;
      setConfirmingClose(next.confirmingClose);
      if (next.panel !== current.panel) {
        panelRef.current = next.panel;
        apply({ panel: next.panel });
      }
    },
    [apply],
  );

  const openStep = useCallback(
    (id: StepId) => {
      const def = stepDef(id);
      if (!def.route) return;
      // On a phone the open panel would cover the page, so tuck it into its pill in the same save.
      const tuck = window.matchMedia('(max-width: 767px)').matches && panelRef.current === 'open';
      if (tuck) {
        panelRef.current = 'minimized';
        apply({ activeStep: id, panel: 'minimized' });
      } else {
        apply({ activeStep: id });
      }
      // Opening a step again brings its tip back, even if it was hidden before.
      setHiddenTips((tips) => {
        if (!tips.has(id)) return tips;
        const next = new Set(tips);
        next.delete(id);
        return next;
      });
      void navigate(def.route);
    },
    [apply, navigate],
  );

  const markDone = useCallback((id: StepId) => apply({ markDone: id }), [apply]);
  const hideTip = useCallback((id: StepId) => setHiddenTips((tips) => new Set(tips).add(id)), []);
  const goToOverview = useCallback(() => {
    void navigate('/dashboard');
  }, [navigate]);

  // A real save anywhere in the app can finish a step, so re-read the guide after any success.
  useEffect(() => {
    if (status !== 'authenticated') return;
    return client.getMutationCache().subscribe((event) => {
      if (event.type === 'updated' && event.action.type === 'success') {
        void client.invalidateQueries({ queryKey: GUIDE_KEY });
      }
    });
  }, [client, status]);

  // Tell the person when a step finishes, and suggest the next one. No redirect.
  const lastSteps = useRef<GuideData['steps'] | null>(null);
  useEffect(() => {
    if (!data) {
      lastSteps.current = null;
      return;
    }
    const finished = newlyDone(lastSteps.current, data.steps);
    lastSteps.current = data.steps;
    if (finished.length === 0) return;
    const next = nextStepId(data.steps, canDo);
    const first = finished[0];
    if (!first) return;
    toast.success(stepDef(first).doneToast, {
      description: next ? `Next: ${stepDef(next).title}` : 'All steps are done.',
    });
  }, [data, canDo]);

  const nextStep = data ? nextStepId(data.steps, canDo) : null;

  const coachStep = useMemo(() => {
    if (!data?.activeStep) return null;
    const def = stepDef(data.activeStep);
    const status = data.steps.find((s) => s.id === def.id);
    const here = def.route !== null && pathname.replace(/\/$/, '') === def.route;
    return here && status && !status.done && !hiddenTips.has(def.id) ? def.id : null;
  }, [data, pathname, hiddenTips]);

  const value: GuideContextValue = {
    data,
    panel: data?.panel ?? 'closed',
    confirmingClose,
    nextStep,
    canDo,
    coachStep,
    send,
    openStep,
    markDone,
    hideTip,
    goToOverview,
  };

  return <GuideContext value={value}>{children}</GuideContext>;
}

export { STEPS, STEP_COUNT };

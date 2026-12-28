import { Button } from '@/components/ui/button';
import { useSetupGuide } from './setup-guide-provider';
import { STEP_COUNT, stepDef, stepNumber } from './steps';

/** The tip at the top of a step's page. Shows only while that step is open and not yet done. */
export function CoachBar() {
  const { coachStep, markDone, hideTip } = useSetupGuide();
  if (!coachStep) return null;
  const def = stepDef(coachStep);

  return (
    <div
      role="note"
      aria-label={`Setup guide, step ${stepNumber(coachStep)} of ${STEP_COUNT}`}
      className="mb-5 flex flex-col gap-3 rounded-xl border border-signal/60 bg-signal/10 p-3.5 sm:flex-row sm:items-center sm:justify-between animate-in fade-in-0 duration-200 motion-reduce:animate-none"
    >
      <p className="text-sm text-forest">
        <strong className="font-semibold">
          Step {stepNumber(coachStep)} of {STEP_COUNT}: {def.title}.
        </strong>{' '}
        {def.instruction}
      </p>
      <div className="flex shrink-0 gap-2">
        <Button size="sm" variant="outline" onClick={() => markDone(coachStep)}>
          Mark as done
        </Button>
        <Button size="sm" variant="ghost" onClick={() => hideTip(coachStep)}>
          Hide tip
        </Button>
      </div>
    </div>
  );
}

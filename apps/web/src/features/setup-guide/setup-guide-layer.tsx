import { cn } from 'cn';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { closeQuestion } from './guide-state';
import { useSetupGuide } from './setup-guide-provider';
import { STEP_COUNT, stepDef, STEPS } from './steps';

const MOTION =
  'animate-in fade-in-0 slide-in-from-bottom-2 duration-200 motion-reduce:animate-none';

/** Where the panel and pill sit: bottom-right, above the phone tab bar on small screens. */
const DOCK = 'fixed right-3 bottom-[4.75rem] z-40 md:right-5 md:bottom-5';

function WelcomeDialog() {
  const { panel, send } = useSetupGuide();
  return (
    <AlertDialog
      open={panel === 'welcome'}
      // Escape counts as "Maybe later".
      onOpenChange={(open) => {
        if (!open) send('later');
      }}
    >
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle className="font-heading text-2xl text-forest">
            Let’s set up your shop in {STEP_COUNT} simple steps
          </AlertDialogTitle>
          <AlertDialogDescription>
            Each step takes you straight to the page where it is done. You can stop and come back
            any time.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ol className="space-y-1.5 text-sm">
          {STEPS.map((step, index) => (
            <li key={step.id} className="flex items-baseline gap-3">
              <span className="w-5 shrink-0 text-right font-semibold text-primary tabular-nums">
                {index + 1}
              </span>
              <span className="text-foreground">{step.title}</span>
            </li>
          ))}
        </ol>
        <AlertDialogFooter>
          <Button variant="outline" onClick={() => send('later')}>
            Maybe later
          </Button>
          <Button onClick={() => send('start')}>Start the guide</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function CloseConfirmation() {
  const { confirmingClose, data, send } = useSetupGuide();
  return (
    <AlertDialog
      open={confirmingClose}
      // Escape or a click outside: keep the guide.
      onOpenChange={(open) => {
        if (!open) send('keepOpen');
      }}
    >
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle className="font-heading text-xl text-forest">
            Close the setup guide?
          </AlertDialogTitle>
          <AlertDialogDescription>
            {closeQuestion(data?.doneCount ?? 0, data?.total ?? STEP_COUNT)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          {/* The first control gets the focus when the dialog opens: the safe choice. */}
          <AlertDialogCancel>Keep guide open</AlertDialogCancel>
          <AlertDialogAction onClick={() => send('confirmClose')}>Yes, close it</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function StepRow({ id, index }: { id: (typeof STEPS)[number]['id']; index: number }) {
  const { data, nextStep, canDo, openStep } = useSetupGuide();
  const def = stepDef(id);
  const done = data?.steps.find((s) => s.id === id)?.done ?? false;
  const isNext = nextStep === id;
  const allowed = canDo(id);
  const clickable = def.route !== null && allowed;

  const body = (
    <>
      <span
        className={cn(
          'mt-0.5 flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-1.5 text-xs font-semibold',
          done ? 'bg-primary text-primary-foreground' : 'border border-border bg-card text-forest',
          isNext && !done && 'border-signal bg-signal text-signal-foreground',
        )}
      >
        {done ? 'Done' : index + 1}
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-sm font-medium text-forest">{def.title}</span>
        <span className="mt-0.5 block text-[0.8125rem] leading-snug text-muted-foreground">
          {def.description}
        </span>
        <span className="mt-1 block text-xs font-medium text-primary">
          {allowed ? def.pageLabel : `${def.pageLabel} · ask an admin or manager`}
        </span>
      </span>
    </>
  );

  const rowClass = cn(
    'flex w-full gap-3 rounded-xl border p-3 text-left outline-none transition-colors',
    isNext && !done ? 'border-signal bg-signal/10' : 'border-transparent',
  );

  return (
    <li>
      {clickable ? (
        <button
          type="button"
          onClick={() => openStep(id)}
          className={cn(rowClass, 'hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40')}
        >
          {body}
        </button>
      ) : (
        <div className={rowClass}>{body}</div>
      )}
    </li>
  );
}

function Panel() {
  const { data, send, goToOverview } = useSetupGuide();
  const done = data?.doneCount ?? 0;
  const percent = Math.round((done / STEP_COUNT) * 100);
  const finished = done === STEP_COUNT;

  return (
    <section
      aria-label="How to use Stockwise"
      className={cn(
        DOCK,
        MOTION,
        'left-3 flex max-h-[min(36rem,calc(100dvh-6.5rem))] flex-col overflow-hidden rounded-2xl border bg-card shadow-[0_20px_50px_-20px_rgb(18_36_29/0.35)] md:left-auto md:w-[390px] md:max-h-[min(40rem,calc(100dvh-2.5rem))]',
      )}
    >
      <header className="border-b p-4 pb-3">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-heading text-lg leading-tight font-medium text-forest">
            How to use Stockwise
          </h2>
          <div className="flex shrink-0 gap-1">
            <Button variant="ghost" size="sm" onClick={() => send('minimize')}>
              Minimize
            </Button>
            <Button variant="ghost" size="sm" onClick={() => send('requestClose')}>
              Close
            </Button>
          </div>
        </div>
        <div
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={0}
          aria-valuemax={STEP_COUNT}
          aria-valuenow={done}
          className="mt-3 h-2 overflow-hidden rounded-full bg-border"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${percent}%` }}
          />
        </div>
        <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">
          {done} of {STEP_COUNT} steps done
        </p>
      </header>

      {finished ? (
        <div className="space-y-3 p-5 text-center">
          <p className="font-heading text-xl font-medium text-forest">You are all set</p>
          <p className="text-sm text-muted-foreground">
            Your shop is ready. Add stock with purchase orders and record sales as orders.
          </p>
          <Button onClick={goToOverview}>Go to Overview</Button>
        </div>
      ) : (
        <ol className="space-y-1 overflow-y-auto p-2">
          {STEPS.map((step, index) => (
            <StepRow key={step.id} id={step.id} index={index} />
          ))}
        </ol>
      )}
    </section>
  );
}

function Pill() {
  const { data, nextStep, send } = useSetupGuide();
  const done = data?.doneCount ?? 0;
  const percent = Math.round((done / STEP_COUNT) * 100);
  const next = nextStep ? stepDef(nextStep).title : 'All steps done';

  return (
    <button
      type="button"
      onClick={() => send('expand')}
      aria-label={`Open the setup guide. ${done} of ${STEP_COUNT} steps done. Next: ${next}`}
      className={cn(
        DOCK,
        MOTION,
        'flex max-w-[calc(100vw-1.5rem)] items-center gap-3 rounded-full border bg-card py-2 pr-5 pl-2 text-left shadow-[0_12px_32px_-12px_rgb(18_36_29/0.4)] outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40',
      )}
    >
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-full"
        style={{ background: `conic-gradient(var(--primary) ${percent}%, var(--border) 0)` }}
      >
        <span className="flex size-[1.875rem] items-center justify-center rounded-full bg-card text-xs font-semibold text-forest tabular-nums">
          {done}/{STEP_COUNT}
        </span>
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-forest">Setup guide</span>
        <span className="block truncate text-xs text-muted-foreground">
          {done}/{STEP_COUNT} · {next}
        </span>
      </span>
    </button>
  );
}

/** The guide's own surfaces: the welcome popup, the panel or its pill, and the close question. */
export function SetupGuideLayer() {
  const { panel, data } = useSetupGuide();
  if (!data) return null;
  return (
    <>
      <WelcomeDialog />
      {panel === 'open' ? <Panel /> : null}
      {panel === 'minimized' ? <Pill /> : null}
      <CloseConfirmation />
    </>
  );
}

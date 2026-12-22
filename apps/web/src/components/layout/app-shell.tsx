import { Suspense, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { Header } from '@/components/layout/header';
import { MobileTabBar } from '@/components/layout/mobile-tab-bar';
import { SidebarContent } from '@/components/layout/sidebar';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { GlobalSearch } from '@/features/search/global-search';
import { CoachBar } from '@/features/setup-guide/coach-bar';
import { SetupGuideLayer } from '@/features/setup-guide/setup-guide-layer';
import { SetupGuideProvider, useSetupGuide } from '@/features/setup-guide/setup-guide-provider';
import { DateRangeProvider } from '@/hooks/use-date-range';

/** Shown while a route's code is loading: the outline of a module page. */
function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading page">
      <div className="space-y-3">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-5 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-28 rounded-xl first:col-span-2 lg:first:col-span-1" />
        ))}
      </div>
      <Skeleton className="h-96 rounded-xl" />
    </div>
  );
}

/** The page, with the setup guide's tip above it and a gentle amber outline while the tip shows. */
function GuidedContent() {
  const { coachStep } = useSetupGuide();
  return (
    <>
      <CoachBar />
      <div
        className={
          coachStep
            ? 'rounded-2xl outline-2 outline-offset-8 outline-signal/60 transition-[outline-color] motion-reduce:transition-none'
            : undefined
        }
      >
        <Suspense fallback={<PageSkeleton />}>
          <Outlet />
        </Suspense>
      </div>
    </>
  );
}

/**
 * The signed-in frame: fixed sidebar on wide screens, slide-over on tablets, bottom tab bar on
 * phones. Page content scrolls with the document so the browser's own scroll behaviour applies.
 */
export function AppShell() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();

  // A new page starts at the top, and takes the keyboard focus out of the previous page.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <DateRangeProvider>
      <SetupGuideProvider>
        <a
          href="#main"
          className="sr-only z-50 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>

        <div className="min-h-dvh lg:pl-62">
          <aside className="fixed inset-y-0 left-0 z-40 hidden w-62 border-r lg:block">
            <SidebarContent />
          </aside>

          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetContent side="left" className="w-72 p-0" showCloseButton={false}>
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <SheetDescription className="sr-only">
                Move between workspace sections.
              </SheetDescription>
              <SidebarContent onNavigate={() => setMenuOpen(false)} />
            </SheetContent>
          </Sheet>

          <Header onOpenSearch={() => setSearchOpen(true)} onOpenMenu={() => setMenuOpen(true)} />

          <main
            id="main"
            tabIndex={-1}
            className="mx-auto w-full max-w-[90rem] px-4 pt-6 pb-28 outline-none sm:px-6 md:pb-12 lg:px-8 lg:pt-8"
          >
            <GuidedContent />
          </main>

          <MobileTabBar />
        </div>

        <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
        <SetupGuideLayer />
      </SetupGuideProvider>
    </DateRangeProvider>
  );
}

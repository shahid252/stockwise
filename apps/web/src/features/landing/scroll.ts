import { useEffect, useState, type MouseEvent } from 'react';

/** The section ids the top navigation can scroll to. */
export const SECTION_IDS = ['features', 'how-it-works', 'about', 'signup'] as const;

/** Scroll to a section by id, honouring "reduce motion", and move keyboard focus there. */
export function scrollToSection(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
  history.replaceState(null, '', `#${id}`);
}

/** onClick for an in-page `<a href="#id">`: smooth scroll instead of an instant jump. */
export function jumpTo(id: string, after?: () => void) {
  return (event: MouseEvent) => {
    event.preventDefault();
    scrollToSection(id);
    after?.();
  };
}

/** Which of the main sections is currently in view, for the navigation's current-page marker. */
export function useActiveSection(): string | null {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    const sections = SECTION_IDS.map((id) => document.getElementById(id)).filter(
      (element): element is HTMLElement => element !== null,
    );
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id);
      },
      { rootMargin: '-35% 0px -55% 0px' },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);
  return active;
}

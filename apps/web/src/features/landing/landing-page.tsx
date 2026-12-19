import { AboutSection } from './about-section';
import { ClosingSection, LandingFooter } from './closing-footer';
import { FeaturesSection } from './features-section';
import { HeroSection } from './hero-section';
import { HowItWorksSection } from './how-it-works-section';
import { LandingNav } from './landing-nav';
import { SignupSection } from './signup-section';
import './landing.css';

/** The public marketing and onboarding page shown at "/" to visitors who are not signed in. */
export default function LandingPage() {
  return (
    <div className="landing min-h-dvh bg-white font-sans text-(--lp-dark) antialiased">
      <a
        href="#top"
        className="sr-only z-40 rounded-lg bg-(--lp-dark) px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <LandingNav />
      <main id="top" tabIndex={-1} className="outline-none">
        <HeroSection />
        <FeaturesSection />
        <HowItWorksSection />
        <AboutSection />
        <SignupSection />
        <ClosingSection />
      </main>
      <LandingFooter />
    </div>
  );
}

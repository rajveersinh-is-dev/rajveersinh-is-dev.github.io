import React, { Suspense, lazy } from 'react';
import { PreferencesProvider, usePreferences } from './context';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { CommandPalette } from './components/layout/CommandPalette';
import { LazyViewportSection } from './components/common/LazyViewportSection';
import { BootIntro } from './components/common/BootIntro';
import { FilmGrainOverlay } from './components/common/FilmGrainOverlay';
import { KonamiEasterEgg } from './components/common/KonamiEasterEgg';
import { ToastContainer } from './components/common/Toast';
import { useSmoothScroll } from './utils/useSmoothScroll';
import { HeroSection } from './components/sections/HeroSection';
import { AboutSection } from './components/sections/AboutSection';
import { ResearchInterestsSection } from './components/sections/ResearchInterestsSection';
import { ProjectsSection } from './components/sections/ProjectsSection';
import { PreprintsSection } from './components/sections/PreprintsSection';
import { AchievementsSection } from './components/sections/AchievementsSection';
import { SkillsLandscapeSection } from './components/sections/SkillsLandscapeSection';
import { EducationSection } from './components/sections/EducationSection';
import { ContactSection } from './components/sections/ContactSection';

const LazyMathTerminal = lazy(() =>
  import('./components/common/MathTerminal').then((m) => ({ default: m.MathTerminal }))
);
const LazyConnectionsGraphSection = lazy(() =>
  import('./components/sections/ConnectionsGraphSection').then((m) => ({
    default: m.ConnectionsGraphSection,
  }))
);
const LazyPlaygroundSection = lazy(() =>
  import('./components/sections/PlaygroundSection').then((m) => ({
    default: m.PlaygroundSection,
  }))
);

const AppContent: React.FC = () => {
  const { theme, terminalOpen } = usePreferences();
  useSmoothScroll();

  return (
    <div className="min-h-screen bg-bg-void text-text-primary selection:bg-academic-amber/20 selection:text-academic-amber font-serif relative">
      {/* High-Performance CRT Scanline Overlay in DEC VT220 Amber Mode */}
      {theme === 'amber-crt' && <div className="crt-scanlines" aria-hidden="true" />}

      {/* Subtle Pre-Rendered Paper Grain Texture */}
      <FilmGrainOverlay />

      {/* Konami Code Easter Egg & Aria-Live Notification Toast */}
      <KonamiEasterEgg />
      <ToastContainer />

      {/* First-visit Terminal Boot Intro (skippable, Calm/reduced-motion aware) */}
      <BootIntro />

      {/* Mathematical Terminal (REPL) — lazy mounted when opened */}
      {terminalOpen && (
        <Suspense fallback={null}>
          <LazyMathTerminal />
        </Suspense>
      )}

      {/* Command Palette Accessible Dialog */}
      <CommandPalette />

      {/* Global Navigation Header */}
      <Navbar />

      {/* Clean Editorial Sections with Hairline Dividers */}
      <main>
        <HeroSection />
        <AboutSection />
        <ResearchInterestsSection />
        <ProjectsSection />
        <PreprintsSection />
        <AchievementsSection />
        <SkillsLandscapeSection />
        <EducationSection />
        <LazyViewportSection
          id="connections-graph"
          numeral="08"
          sectionLabel="08 / Graph"
          title="Research Connections"
          subtitle="Interactive map across research themes, algorithms, and verified systems"
          minHeightClass="min-h-[540px]"
        >
          <LazyConnectionsGraphSection />
        </LazyViewportSection>
        <LazyViewportSection
          id="playground"
          numeral="09"
          sectionLabel="09 / Interactive Lab"
          title="Interactive Lab"
          subtitle="Numerical simulations, dynamical attractors, persistent homology, and live compiler REPL"
          minHeightClass="min-h-[580px]"
        >
          <LazyPlaygroundSection />
        </LazyViewportSection>
        <ContactSection />
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <PreferencesProvider>
      <ErrorBoundary>
        <AppContent />
      </ErrorBoundary>
    </PreferencesProvider>
  );
};

export default App;

import React, { Suspense, lazy } from 'react';
import { PreferencesProvider, usePreferences } from './context';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { CommandPalette } from './components/layout/CommandPalette';
import { CustomCursor } from './components/common/CustomCursor';
import { BlueprintGutter } from './components/common/BlueprintGutter';
import { DitherTransitionBand } from './components/common/DitherTransitionBand';
import { LazyViewportSection } from './components/common/LazyViewportSection';
import { BootIntro } from './components/common/BootIntro';
import { SkillsMarquee } from './components/common/SkillsMarquee';
import { FilmGrainOverlay } from './components/common/FilmGrainOverlay';
import { CursorGlow } from './components/common/CursorGlow';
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

      {/* Subtle Pre-Rendered Film Grain & Soft Theme-Tinted Cursor Glow */}
      <FilmGrainOverlay />
      <CursorGlow />

      {/* Konami Code Easter Egg & Aria-Live Notification Toast */}
      <KonamiEasterEgg />
      <ToastContainer />

      {/* First-visit Terminal Boot Intro (skippable, Calm/reduced-motion aware) */}
      <BootIntro />

      {/* Desktop Margin Vernier Rails */}
      <BlueprintGutter side="left" />
      <BlueprintGutter side="right" />

      {/* Custom Magnetic Cursor & Canvas Coordinate Reticle */}
      <CustomCursor />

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

      {/* Main Content Sections with Procedural Bayer Transition Bands */}
      <main>
        <HeroSection />
        <DitherTransitionBand />
        <AboutSection />
        <DitherTransitionBand inverted />
        <ResearchInterestsSection />
        <DitherTransitionBand />
        <ProjectsSection />
        <DitherTransitionBand inverted />
        <PreprintsSection />
        <DitherTransitionBand />
        <AchievementsSection />
        <DitherTransitionBand inverted />
        <SkillsLandscapeSection />
        <SkillsMarquee />
        <DitherTransitionBand />
        {/* § 7. Academic Curriculum & Scholarly Milestones (Consolidated Education + Timeline + CV) */}
        <EducationSection />
        <DitherTransitionBand inverted />
        <LazyViewportSection
          id="connections-graph"
          numeral="10"
          sectionLabel="§ 10"
          title="§ 10. Connections Graph"
          subtitle="Interactive Topological Map of Research Themes, Proofs & Systems"
          minHeightClass="min-h-[560px]"
        >
          <LazyConnectionsGraphSection />
        </LazyViewportSection>
        <DitherTransitionBand />
        <LazyViewportSection
          id="playground"
          numeral="11"
          sectionLabel="§ 11"
          title="§ 11. The Computational Workbench / Laboratorium Mathematicum"
          subtitle="Mathematical Visual Playground — Continuous Chaos, Cellular Automata, Complex Dynamics & Simplicial Homology"
          minHeightClass="min-h-[600px]"
        >
          <LazyPlaygroundSection />
        </LazyViewportSection>
        <DitherTransitionBand inverted />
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

import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { projectsData } from '../../data';
import type { ProjectEntry } from '../../types/content';
import { ProjectVisualDemo } from '../visuals/ProjectVisualDemo';
import { ProjectCardPreview } from '../visuals/ProjectHoverPreview';
import { NumLangLoweringWalkthrough } from '../visuals/NumLangLoweringWalkthrough';
import { ModuleLoadingFallback } from '../common/LazyViewportSection';
import { scheduleOnce } from '../../utils/rafScheduler';

const LazyNumLangReplEvaluator = lazy(() =>
  import('../visuals/NumLangReplEvaluator').then((m) => ({
    default: m.NumLangReplEvaluator,
  }))
);
import { TiltCard } from '../common/TiltCard';
import { MaskedReveal } from '../common/MaskedReveal';
import { AcademicPopover } from '../common/AcademicPopover';
import { AsciiDecodeText } from '../common/AsciiDecodeText';
import { copyTextToClipboard } from '../../utils/clipboard';
import { useIntersectionObserver } from '../../utils/intersectionObserver';
import { usePreferences } from '../../context';
import { runMorphViewTransition } from '../../utils/viewTransitions';
import {
  Layers,
  ChevronRight,
  X,
  Info,
  Link as LinkIcon,
  Check,
  BookOpen,
  ShieldCheck,
  ArrowUpRight,
  Code2,
  Cpu
} from 'lucide-react';
import { GithubIcon } from '../common/BrandIcons';

export const ProjectsSection: React.FC = () => {
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [selectedProject, setSelectedProject] = useState<ProjectEntry | null>(null);
  const [modalTab, setModalTab] = useState<'overview' | 'walkthrough' | 'repl'>('overview');
  const [copiedLink, setCopiedLink] = useState(false);
  const [hoveredProjectId, setHoveredProjectId] = useState<string | null>(null);
  const [sheetTranslateY, setSheetTranslateY] = useState(0);
  const [sectionRef, isVisible] = useIntersectionObserver<HTMLElement>();
  const { playClick, calmMode } = usePreferences();

  const cardNodeMapRef = useRef<Map<string, HTMLElement>>(new Map());
  const prevRectsRef = useRef<Map<string, DOMRect>>(new Map());
  const shouldFlipRef = useRef(false);

  const registerCardRef = useCallback((id: string) => (el: HTMLElement | null) => {
    if (el) {
      cardNodeMapRef.current.set(id, el);
    } else {
      cardNodeMapRef.current.delete(id);
    }
  }, []);

  const handleFilterChange = (cat: string) => {
    playClick(800);
    if (!calmMode && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      const snapshot = new Map<string, DOMRect>();
      cardNodeMapRef.current.forEach((node, id) => {
        snapshot.set(id, node.getBoundingClientRect());
      });
      prevRectsRef.current = snapshot;
      shouldFlipRef.current = true;
    }
    setActiveCategory(cat);
  };

  // FLIP animation when project filter category changes
  useLayoutEffect(() => {
    if (!shouldFlipRef.current || calmMode) {
      shouldFlipRef.current = false;
      return;
    }
    shouldFlipRef.current = false;

    const prevRects = prevRectsRef.current;
    const animatedNodes: HTMLElement[] = [];

    cardNodeMapRef.current.forEach((node, id) => {
      const prev = prevRects.get(id);
      if (!prev) return;
      const next = node.getBoundingClientRect();
      const dx = prev.left - next.left;
      const dy = prev.top - next.top;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        node.style.transition = 'none';
        node.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
        animatedNodes.push(node);
      }
    });

    if (animatedNodes.length === 0) return;

    const cancel = scheduleOnce(() => {
      animatedNodes.forEach((node) => {
        node.style.transition = 'transform 420ms cubic-bezier(0.16, 1, 0.3, 1)';
        node.style.transform = 'translate3d(0, 0, 0)';
      });
    });

    return cancel;
  }, [activeCategory, calmMode]);

  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const lastActiveElementRef = useRef<HTMLElement | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null) return;
    const deltaY = e.touches[0].clientY - touchStartYRef.current;
    if (deltaY > 0) {
      setSheetTranslateY(deltaY);
    }
  };

  const handleTouchEnd = () => {
    if (sheetTranslateY > 80) {
      handleCloseModal();
    }
    setSheetTranslateY(0);
    touchStartYRef.current = null;
  };

  const categories = ['All', 'Compiler & Verification', 'Optimization & Graphs', 'Simulation & Systems'];

  // Category item counts for filter badges
  const categoryCounts = React.useMemo(() => {
    const counts: Record<string, number> = { All: projectsData.length };
    projectsData.forEach((p) => {
      if (p.category.includes('Compiler') || p.category.includes('Verification')) {
        counts['Compiler & Verification'] = (counts['Compiler & Verification'] || 0) + 1;
      } else if (p.category.includes('Optimization') || p.category.includes('Graph')) {
        counts['Optimization & Graphs'] = (counts['Optimization & Graphs'] || 0) + 1;
      } else {
        counts['Simulation & Systems'] = (counts['Simulation & Systems'] || 0) + 1;
      }
    });
    return counts;
  }, []);

  // Hash synchronization for deep linking and direct project page routing
  useEffect(() => {
    const handleHashSync = () => {
      const hash = window.location.hash;
      if (hash.startsWith('#project-')) {
        const projId = hash.replace('#project-', '');
        const target = projectsData.find((p) => p.id === projId);
        if (target) {
          setSelectedProject(target);
          setModalTab('overview');
        } else {
          setSelectedProject(null);
        }
      } else {
        setSelectedProject((prev) => (prev ? null : null));
      }
    };

    handleHashSync();
    window.addEventListener('hashchange', handleHashSync);
    return () => window.removeEventListener('hashchange', handleHashSync);
  }, []);

  const handleCloseModal = useCallback(() => {
    playClick(440);
    setSelectedProject(null);
    try {
      if (window.location.hash.startsWith('#project-')) {
        window.history.replaceState(null, '', '#projects');
      }
    } catch {}
    if (lastActiveElementRef.current) {
      lastActiveElementRef.current.focus();
    }
  }, [playClick]);

  const handleOpenProject = (
    project: ProjectEntry,
    initialTab: 'overview' | 'walkthrough' | 'repl' = 'overview',
    sourceEl?: HTMLElement | null
  ) => {
    playClick(620);
    lastActiveElementRef.current = document.activeElement as HTMLElement;
    const triggerEl = sourceEl ?? document.getElementById(`project-${project.id}`);
    runMorphViewTransition(
      () => {
        setSelectedProject(project);
        setModalTab(initialTab);
      },
      triggerEl,
      'archival-card-morph',
      calmMode
    );
    try {
      window.history.replaceState(null, '', `#project-${project.id}`);
    } catch {}
  };

  // Lock body scroll when project modal is open & handle ESC key & auto-focus
  useEffect(() => {
    if (selectedProject) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      const focusTimer = setTimeout(() => {
        closeButtonRef.current?.focus();
      }, 50);

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          handleCloseModal();
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      return () => {
        clearTimeout(focusTimer);
        document.body.style.overflow = originalOverflow;
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [selectedProject, handleCloseModal]);

  const handleCopyProjectLink = async (project: ProjectEntry) => {
    playClick(920);
    const url = `${window.location.origin}${window.location.pathname}#project-${project.id}`;
    const success = await copyTextToClipboard(url);
    if (success) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const filterByCategory = (project: ProjectEntry) => {
    if (activeCategory === 'All') return true;
    if (activeCategory === 'Compiler & Verification') {
      return (
        project.category.includes('Compiler') ||
        project.category.includes('Verification') ||
        project.category.includes('Combinatorics')
      );
    }
    if (activeCategory === 'Optimization & Graphs') {
      return (
        project.category.includes('Optimization') ||
        project.category.includes('Lattice') ||
        project.category.includes('Topology')
      );
    }
    if (activeCategory === 'Simulation & Systems') {
      return (
        project.category.includes('Simulation') ||
        project.category.includes('Systems') ||
        project.category.includes('Dynamical') ||
        project.category.includes('Art')
      );
    }
    return true;
  };

  const featuredProjects = projectsData.filter((p) => p.isFeatured && filterByCategory(p));
  const additionalProjects = projectsData.filter((p) => !p.isFeatured && filterByCategory(p));

  const numlangProject = featuredProjects.find((p) => p.id === 'numlang');
  const otherFeatured = featuredProjects.filter((p) => p.id !== 'numlang');

  return (
    <section
      ref={sectionRef}
      id="projects"
      className={`py-20 border-t border-paper-border-subtle relative bg-paper-bg-base transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
      }`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-12 space-y-10 relative">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <div className="text-xs font-mono tracking-wider text-ink-muted">
              03 / Projects
            </div>
            <h2 className="scroll-heading-reveal font-serif text-2xl sm:text-3xl font-bold text-ink-primary tracking-tight">
              <MaskedReveal as="span" wordByWord>
                Projects &amp; Research Repositories
              </MaskedReveal>
            </h2>
            <p className="font-serif italic text-ink-muted text-sm sm:text-base">
              Verified compilers, optimization algorithms, and discrete physical simulations
            </p>
          </div>

          {/* Category Filter */}
          <div className="flex flex-wrap gap-1.5 p-1 rounded border border-paper-border-subtle bg-paper-bg-subtle self-start md:self-auto">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => handleFilterChange(cat)}
                className={`px-3 py-1.5 text-xs font-mono rounded transition-colors cursor-pointer flex items-center space-x-1.5 ${
                  activeCategory === cat
                    ? 'bg-academic-amber text-paper-bg-base font-bold'
                    : 'text-ink-secondary hover:text-ink-primary hover:bg-paper-bg-elevated'
                }`}
              >
                <span>{cat}</span>
                <span className="text-[10px] opacity-75">({categoryCounts[cat] || 0})</span>
              </button>
            ))}
          </div>
        </div>

        {/* FEATURED PROJECTS */}
        <div className="space-y-6">
          <div className="flex items-center space-x-2 text-xs font-mono text-ink-muted tracking-wider">
            <BookOpen className="w-4 h-4 text-academic-amber" />
            <span className="font-semibold">Featured Work</span>
          </div>

          {/* NUMLANG: Featured Lead Project */}
          {numlangProject && (
            <TiltCard
              key={numlangProject.id}
              id={`project-${numlangProject.id}`}
              maxTilt={4}
              spotlightColor="rgba(245, 158, 11, 0.16)"
              role="button"
              tabIndex={0}
              aria-label={`View specifications for ${numlangProject.name}`}
              onClick={() => handleOpenProject(numlangProject)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleOpenProject(numlangProject);
                }
              }}
              className="w-full rounded border border-academic-amber/50 bg-paper-bg-subtle hover:border-academic-amber transition-all flex flex-col justify-between overflow-visible group shadow-sm cursor-pointer focus:outline-none focus:ring-1 focus:ring-academic-amber"
            >
              <div className="p-6 sm:p-8 space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-xs font-mono text-academic-amber mb-1.5">
                      Featured · Verified Compiler · Lean 4 Semantics
                    </div>
                    <h3 className="font-serif text-2xl sm:text-3xl font-bold text-ink-primary group-hover:text-academic-amber transition-colors">
                      {numlangProject.name}
                    </h3>
                    <span className="text-xs text-ink-muted font-mono block mt-1">
                      {numlangProject.category}
                    </span>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0">
                    {numlangProject.githubUrl && (
                      <a
                        href={numlangProject.githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          e.stopPropagation();
                          playClick(900);
                        }}
                        aria-label={`View ${numlangProject.name} source on GitHub`}
                        className="p-2 rounded border border-paper-border-subtle bg-paper-bg-base text-ink-secondary hover:text-academic-amber hover:border-academic-amber transition-colors cursor-pointer"
                      >
                        <GithubIcon className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                </div>

                <p className="text-sm text-ink-secondary font-serif leading-relaxed max-w-4xl">
                  {numlangProject.conciseDescription}
                </p>

                <div className="border-l-2 border-academic-amber pl-3.5 bg-transparent font-mono text-xs space-y-2">
                  <span className="text-academic-amber font-semibold text-xs block font-serif">
                    Formal Specification &amp; Inductive Invariant
                  </span>
                  <p className="leading-relaxed text-ink-secondary font-serif text-xs sm:text-sm">
                    {numlangProject.motivation}
                  </p>
                  <div className="pt-0.5 flex items-center">
                    <AcademicPopover type="theorem" id="thm-supercompilation" align="left">
                      Supercompilation Contract
                    </AcademicPopover>
                  </div>
                </div>

                {/* Lowering Pipeline & REPL Launch Strip */}
                <div className="p-3 bg-paper-bg-base rounded border border-paper-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center space-x-2 text-xs font-mono text-ink-secondary">
                    <Code2 className="w-4 h-4 text-academic-amber shrink-0" />
                    <span>Interactive AST → SSA walkthrough and live in-browser REPL</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenProject(numlangProject, 'walkthrough');
                      }}
                      className="px-3 py-1.5 rounded bg-academic-amber text-paper-bg-base font-mono text-xs font-bold flex items-center space-x-1.5 hover:opacity-95 transition-opacity cursor-pointer"
                    >
                      <Cpu className="w-3.5 h-3.5" />
                      <span><AsciiDecodeText text="Launch Lowering Walkthrough" /></span>
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenProject(numlangProject, 'repl');
                      }}
                      className="px-3 py-1.5 rounded border border-paper-border-strong bg-paper-bg-subtle hover:border-academic-amber text-ink-primary font-mono text-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
                    >
                      <span>Interactive REPL</span>
                    </button>
                  </div>
                </div>

                <div className="text-xs font-mono text-ink-muted pt-1">
                  {numlangProject.technologies.join(' · ')}
                </div>
              </div>

              <div className="px-6 sm:px-8 py-3.5 border-t border-paper-border-subtle bg-paper-bg-base flex items-center justify-between rounded-b">
                <div className="flex items-center space-x-1.5 text-xs font-mono text-ink-muted">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span>{numlangProject.status}</span>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenProject(numlangProject);
                  }}
                  className="text-xs font-mono text-academic-amber hover:text-ink-primary flex items-center space-x-1 font-semibold group/btn transition-colors cursor-pointer"
                >
                  <span><AsciiDecodeText text="View Specifications" /></span>
                  <ChevronRight className="w-4 h-4 group-hover/btn:translate-x-0.5 transition-transform" />
                </button>
              </div>
            </TiltCard>
          )}

          {/* Secondary Featured Projects Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            {otherFeatured.map((project, idx) => (
              <div key={project.id} ref={registerCardRef(project.id)} className="col-span-1 flex min-w-0">
              <MaskedReveal stagger={idx} staggerStepMs={70} className="w-full flex min-w-0" innerClassName="w-full flex min-w-0">
              <TiltCard
                id={`project-${project.id}`}
                maxTilt={6}
                spotlightColor="rgba(245, 158, 11, 0.12)"
                role="button"
                tabIndex={0}
                aria-label={`View specifications for ${project.name}`}
                onMouseEnter={() => setHoveredProjectId(project.id)}
                onMouseLeave={() => setHoveredProjectId((curr) => (curr === project.id ? null : curr))}
                onClick={(e) => handleOpenProject(project, 'overview', e.currentTarget)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenProject(project, 'overview', e.currentTarget);
                  }
                }}
                className="relative w-full min-w-0 rounded border border-paper-border-subtle bg-paper-bg-subtle hover:border-academic-amber transition-all flex flex-col justify-between overflow-hidden group shadow-xs cursor-pointer focus:outline-none focus:ring-1 focus:ring-academic-amber"
              >
                  <div className="p-5 sm:p-6 space-y-4 flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] text-ink-muted font-mono block mb-1">
                          {project.category}
                        </span>
                        <h3 className="font-serif text-xl font-bold text-ink-primary group-hover:text-academic-amber transition-colors">
                          {project.name}
                        </h3>
                      </div>

                      {project.githubUrl && (
                        <a
                          href={project.githubUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            e.stopPropagation();
                            playClick(900);
                          }}
                          aria-label={`View ${project.name} source on GitHub`}
                          className="p-1.5 rounded border border-paper-border-subtle bg-paper-bg-base text-ink-secondary hover:text-academic-amber hover:border-academic-amber transition-colors cursor-pointer shrink-0"
                        >
                          <GithubIcon className="w-4 h-4" />
                        </a>
                      )}
                    </div>

                    <p className="text-xs sm:text-sm text-ink-secondary font-serif leading-relaxed line-clamp-3">
                      {project.conciseDescription}
                    </p>

                    <div className="border-l-2 border-academic-amber pl-3 bg-transparent font-mono text-[11px] text-ink-muted space-y-1">
                      <span className="text-academic-amber font-semibold text-[11px] block font-serif">
                        Key Invariant
                      </span>
                      <p className="line-clamp-2 leading-relaxed text-ink-secondary">{project.motivation}</p>
                    </div>

                    {project.id === 'omni-toolkit' && (
                      <div className="px-3 py-2 rounded bg-paper-bg-base border border-paper-border-subtle font-mono text-[11px] space-y-0.5 select-none">
                        <div className="text-ink-muted">$ omni convert records.json --to csv &amp;&amp; omni bench</div>
                        <div className="text-academic-amber">Zero-dependency format transform &amp; equation AST</div>
                      </div>
                    )}

                    {project.id === 'terrain-erosion-engine' && (
                      <div className="px-3 py-2 rounded bg-paper-bg-base border border-paper-border-subtle font-mono text-[11px] space-y-0.5 select-none">
                        <div className="flex items-center justify-between text-academic-amber">
                          <span>∂h/∂t = -∇·(q_s) + D∇²h</span>
                          <span className="text-ink-muted">256×256 grid</span>
                        </div>
                        <div className="text-ink-secondary">Hydraulic droplet transport &amp; talus weathering</div>
                      </div>
                    )}

                    {project.id === 'umbra' && (
                      <div className="px-3 py-2 rounded bg-paper-bg-base border border-paper-border-subtle font-mono text-[11px] space-y-0.5 select-none">
                        <div className="text-academic-amber">Reported Audit · 70 / 70 Checks Passed</div>
                        <div className="text-ink-muted">88.67% branch coverage · Panic-free Result&lt;T, E&gt;</div>
                      </div>
                    )}

                    {project.id === 'docutrust' && (
                      <div className="px-3 py-2 rounded bg-paper-bg-base border border-paper-border-subtle font-mono text-[11px] space-y-0.5 select-none">
                        <div className="text-academic-amber">SHA-256 Merkle Root ⊢ Offline Signature</div>
                        <div className="text-ink-muted">Deterministic cryptographic timestamp verification</div>
                      </div>
                    )}

                    {project.metricsAuditNote && (
                      <div className="text-[11px] font-mono text-ink-muted flex items-center space-x-1.5 pt-1">
                        <Info className="w-3.5 h-3.5 text-ink-muted flex-shrink-0" />
                        <span className="line-clamp-1">{project.metricsAuditNote}</span>
                      </div>
                    )}

                    <div className="text-[11px] font-mono text-ink-muted pt-1">
                      {project.technologies.slice(0, 4).join(' · ')}
                    </div>
                  </div>

                  <ProjectCardPreview project={project} active={hoveredProjectId === project.id} />

                  <div className="px-5 sm:px-6 py-3 border-t border-paper-border-subtle bg-paper-bg-base flex items-center justify-between">
                    <div className="flex items-center space-x-1.5 text-[11px] font-mono text-ink-muted">
                      <ShieldCheck className="w-3.5 h-3.5 text-ink-muted" />
                      <span>{project.status}</span>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenProject(project);
                      }}
                      className="text-xs font-mono text-academic-amber hover:text-ink-primary flex items-center space-x-1 font-semibold group/btn transition-colors cursor-pointer"
                    >
                      <span><AsciiDecodeText text="View Specifications" /></span>
                      <ChevronRight className="w-3.5 h-3.5 group-hover/btn:translate-x-0.5 transition-transform" />
                    </button>
                  </div>
              </TiltCard>
              </MaskedReveal>
              </div>
            ))}
          </div>
        </div>

        {/* Additional Repositories */}
        <div className="space-y-4 pt-6">
          <div className="flex items-center space-x-2 text-xs font-mono text-ink-muted tracking-wider">
            <Layers className="w-4 h-4 text-academic-amber" />
            <span className="font-semibold">Additional Projects</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {additionalProjects.map((project, idx) => (
              <div key={project.id} ref={registerCardRef(project.id)} className="flex min-w-0">
              <MaskedReveal stagger={idx} staggerStepMs={60} className="w-full flex min-w-0" innerClassName="w-full flex min-w-0">
              <TiltCard
                id={`project-${project.id}`}
                maxTilt={4}
                role="button"
                tabIndex={0}
                aria-label={`View specifications for ${project.name}`}
                onMouseEnter={() => setHoveredProjectId(project.id)}
                onMouseLeave={() => setHoveredProjectId((curr) => (curr === project.id ? null : curr))}
                onClick={(e) => handleOpenProject(project, 'overview', e.currentTarget)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenProject(project, 'overview', e.currentTarget);
                  }
                }}
                className="relative w-full min-w-0 p-5 rounded border border-paper-border-subtle bg-paper-bg-subtle hover:border-academic-amber transition-all flex flex-col justify-between space-y-3 overflow-hidden shadow-xs cursor-pointer focus:outline-none focus:ring-1 focus:ring-academic-amber"
              >
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <span className="text-[11px] text-ink-muted font-mono block mb-0.5">
                      {project.category}
                    </span>
                    <h4 className="font-serif text-lg font-bold text-ink-primary hover:text-academic-amber transition-colors">
                      {project.name}
                    </h4>
                  </div>

                  <div className="flex items-center space-x-1.5">
                    {project.githubUrl && (
                      <a
                        href={project.githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          e.stopPropagation();
                          playClick(900);
                        }}
                        className="p-1.5 rounded border border-paper-border-subtle bg-paper-bg-base text-ink-muted hover:text-academic-amber transition-colors cursor-pointer"
                        title="GitHub Repository"
                      >
                        <GithubIcon className="w-4 h-4" />
                      </a>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenProject(project);
                      }}
                      className="px-2.5 py-1 rounded border border-paper-border-subtle bg-paper-bg-base hover:bg-paper-bg-elevated text-academic-amber text-xs font-mono flex items-center space-x-1 transition-colors font-semibold cursor-pointer"
                      title="View Details"
                    >
                      <Info className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Details</span>
                    </button>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-ink-secondary font-serif leading-relaxed">
                  {project.conciseDescription}
                </p>

                {(() => {
                  const previewMeta: Record<string, { label: string; detail: string }> = {
                    'adhp-cspp': {
                      label: 'L(λ) = min_p [c(p) + λ·r(p)] − λ·R_max',
                      detail: 'Bidirectional frontier collision & cost/resource dominance pruning',
                    },
                    'dual-pruned-decoding': {
                      label: 'ℒ(x, λ) = NLL(x) + λ·Cost(x)',
                      detail: 'Lower convex hull maintenance over combinatorial decoding lattice',
                    },
                    'early-warning-complex-systems': {
                      label: 'AR(1) → 1 · Variance Scaling · Hₚ',
                      detail: 'Critical slowing down & spectral eigenvalue indicators',
                    },
                    'certified-dose': {
                      label: 'Reach(X₀, U, Δt) ⊆ SafeSet',
                      detail: 'Process control dosing inside a formal reachability safety layer',
                    },
                    'sunflower-conjecture-audit': {
                      label: 'Aᵢ ∩ Aⱼ = Y (i ≠ j)',
                      detail: 'Uniform hypergraph core-disjointness & fractional spreadness',
                    },
                    'lilium-mathematical-art': {
                      label: 'ΣK ≈ 2πχ (Gauss–Bonnet)',
                      detail: 'Minimal surfaces, Möbius variations & Bayer 4×4 curvature dithering',
                    },
                  };
                  const meta = previewMeta[project.id];
                  if (!meta) return null;
                  return (
                    <div className="px-3 py-2 rounded bg-paper-bg-base border border-paper-border-subtle font-mono text-[11px] space-y-0.5 select-none min-w-0">
                      <div className="text-academic-amber truncate">{meta.label}</div>
                      <div className="text-ink-muted truncate">{meta.detail}</div>
                    </div>
                  );
                })()}

                <ProjectCardPreview project={project} active={hoveredProjectId === project.id} />

                <div className="flex items-center justify-between pt-2 border-t border-paper-border-subtle gap-2 min-w-0">
                  <div className="text-[11px] font-mono text-ink-muted truncate min-w-0 flex-1">
                    {project.technologies.slice(0, 4).join(' · ')}
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenProject(project);
                    }}
                    className="text-[11px] font-mono text-academic-amber hover:text-ink-primary font-semibold flex items-center space-x-0.5 transition-colors cursor-pointer shrink-0"
                  >
                    <span>Inspect</span>
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
              </TiltCard>
              </MaskedReveal>
              </div>
            ))}
          </div>
        </div>

        {/* Project Detail Modal */}
        {selectedProject &&
          (typeof document !== 'undefined'
            ? createPortal(
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={`Project details for ${selectedProject.name}`}
                  className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6 overflow-y-auto overscroll-contain bg-black/85 sm:bg-black/75 sm:backdrop-blur-xs transition-colors"
                  onClick={handleCloseModal}
                >
                  <div
                    style={{
                      viewTransitionName: 'archival-card-morph',
                      ...(sheetTranslateY > 0
                        ? { transform: `translateY(${sheetTranslateY}px)`, transition: 'none' }
                        : {}),
                    }}
                    className="w-full max-w-4xl sm:max-w-5xl lg:max-w-6xl my-auto max-h-[85dvh] sm:max-h-[92dvh] flex flex-col overflow-hidden bg-paper-bg-subtle border-t-2 sm:border-2 border-paper-border-strong rounded-t-xl sm:rounded shadow-2xl transition-transform animate-modal-reveal"
                    onClick={(e) => e.stopPropagation()}
                    onTouchStart={handleTouchStart}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleTouchEnd}
                  >
                    {/* Mobile Grab Handle for Bottom-Sheet */}
                    <div className="w-12 h-1.5 bg-ink-muted/40 rounded-full mx-auto my-2 sm:hidden shrink-0 cursor-grab active:cursor-grabbing" aria-hidden="true" />

                    {/* Modal Header */}
                    <div className="px-4 sm:px-6 py-4 border-b border-paper-border-strong bg-paper-bg-base flex items-center justify-between shrink-0 gap-3">
                      <div className="min-w-0 pr-3">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="text-xs font-mono text-academic-amber">
                            Specification
                          </span>
                          <span className="text-xs text-ink-muted font-mono">
                            · {selectedProject.status}
                          </span>
                        </div>
                        <h3 className="text-xl sm:text-2xl font-bold font-serif text-ink-primary truncate">
                          <span>{selectedProject.name}</span>
                        </h3>
                        <p className="text-xs text-ink-muted font-mono truncate">
                          {selectedProject.category}
                        </p>
                      </div>

                      <div className="flex items-center space-x-2 shrink-0 flex-wrap justify-end gap-y-2">
                        {selectedProject.id === 'numlang' && (
                          <div className="flex items-center space-x-1 bg-paper-bg-subtle p-1 rounded border border-paper-border-subtle mr-1">
                            <button
                              onClick={() => {
                                playClick(1050);
                                setModalTab('overview');
                              }}
                              className={`px-2.5 py-1 text-xs font-mono rounded cursor-pointer transition-colors ${
                                modalTab === 'overview'
                                  ? 'bg-academic-amber text-paper-bg-base font-bold'
                                  : 'text-ink-secondary hover:text-ink-primary'
                              }`}
                            >
                              Overview
                            </button>
                            <button
                              onClick={() => {
                                playClick(1050);
                                setModalTab('walkthrough');
                              }}
                              className={`px-2.5 py-1 text-xs font-mono rounded cursor-pointer transition-colors ${
                                modalTab === 'walkthrough'
                                  ? 'bg-academic-amber text-paper-bg-base font-bold'
                                  : 'text-ink-secondary hover:text-ink-primary'
                              }`}
                            >
                              Lowering Walkthrough
                            </button>
                            <button
                              onClick={() => {
                                playClick(1050);
                                setModalTab('repl');
                              }}
                              className={`px-2.5 py-1 text-xs font-mono rounded cursor-pointer transition-colors ${
                                modalTab === 'repl'
                                  ? 'bg-academic-amber text-paper-bg-base font-bold'
                                  : 'text-ink-secondary hover:text-ink-primary'
                              }`}
                            >
                              Interactive REPL
                            </button>
                          </div>
                        )}

                        <button
                          onClick={() => handleCopyProjectLink(selectedProject)}
                          className="p-2 rounded border border-paper-border-subtle bg-paper-bg-subtle hover:bg-paper-bg-elevated text-ink-muted hover:text-academic-amber transition-colors cursor-pointer"
                          title="Copy direct share link to this project page"
                          aria-label="Copy share link"
                        >
                          {copiedLink ? <Check className="w-4 h-4 text-academic-amber" /> : <LinkIcon className="w-4 h-4" />}
                        </button>

                        <button
                          ref={closeButtonRef}
                          onClick={handleCloseModal}
                          className="p-2 rounded border border-paper-border-subtle bg-paper-bg-subtle hover:bg-paper-bg-elevated text-ink-muted hover:text-ink-primary transition-colors cursor-pointer"
                          aria-label="Close details dialog"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    </div>

                    {/* Modal Body — Responsive Split Layout */}
                    <div className="p-4 sm:p-6 overflow-y-auto flex-1 min-h-0">
                      {selectedProject.id === 'numlang' && modalTab === 'walkthrough' ? (
                        <div>
                          <NumLangLoweringWalkthrough />
                        </div>
                      ) : selectedProject.id === 'numlang' && modalTab === 'repl' ? (
                        <div>
                          <Suspense fallback={<ModuleLoadingFallback label="Loading NumLang Compiler REPL…" minHeightClass="min-h-[300px]" />}>
                            <LazyNumLangReplEvaluator />
                          </Suspense>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                          {/* Left Column: Theoretical Specification & Architecture Details */}
                          <div className="lg:col-span-5 space-y-5">
                            <div>
                              <h4 className="text-xs font-serif uppercase tracking-wider text-ink-primary mb-1.5 font-bold">
                                Description &amp; Research Scope
                              </h4>
                              <p className="text-sm text-ink-secondary leading-relaxed font-serif">
                                {selectedProject.conciseDescription}
                              </p>
                            </div>

                            <div>
                              <h4 className="text-xs font-serif uppercase tracking-wider text-ink-primary mb-1.5 font-bold">
                                Research &amp; Engineering Motivation
                              </h4>
                              <p className="text-xs text-ink-secondary leading-relaxed font-mono bg-paper-bg-base p-3 rounded border border-paper-border-subtle">
                                {selectedProject.motivation}
                              </p>
                            </div>

                            <div>
                              <h4 className="text-xs font-serif uppercase tracking-wider text-ink-primary mb-1.5 font-bold">
                                Key Technical Ideas &amp; Structural Principles
                              </h4>
                              <ul className="space-y-2">
                                {selectedProject.keyIdeas.map((idea, idx) => (
                                  <li
                                    key={idx}
                                    className="text-xs text-ink-secondary flex items-start space-x-2 font-mono"
                                  >
                                    <span className="text-academic-amber font-bold">[{idx + 1}]</span>
                                    <span className="leading-relaxed">{idea}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            {selectedProject.metricsAuditNote && (
                              <div className="p-3 rounded border-l-2 border-academic-amber bg-paper-bg-base border border-paper-border-subtle text-xs text-ink-secondary font-mono">
                                <span className="font-bold text-academic-amber">Metric Transparency: </span>
                                {selectedProject.metricsAuditNote}
                              </div>
                            )}

                            <div>
                              <h4 className="text-xs font-mono uppercase tracking-wider text-ink-muted mb-2 font-semibold">
                                Technologies &amp; Proof Assistants
                              </h4>
                              <div className="flex flex-wrap gap-1.5">
                                {selectedProject.technologies.map((t) => (
                                  <span
                                    key={t}
                                    className="text-xs font-mono px-2.5 py-1 rounded border border-paper-border-strong bg-paper-bg-base text-ink-primary"
                                  >
                                    {t}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>

                          {/* Right Column: Visual Demonstration & Architecture Flow */}
                          <div className="lg:col-span-7 space-y-3">
                            <div className="flex items-center justify-between border-b border-paper-border-subtle pb-1.5">
                              <h4 className="text-xs font-mono uppercase tracking-wider text-academic-amber font-semibold">
                                Visual Demonstration &amp; Technical Architecture
                              </h4>
                              <span className="text-[10px] font-mono text-ink-muted">Interactive</span>
                            </div>
                            <ProjectVisualDemo project={selectedProject} />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Modal Footer */}
                    <div className="px-4 sm:px-6 py-4 border-t-2 border-paper-border-strong bg-paper-bg-base flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
                      {selectedProject.githubUrl ? (
                        <a
                          href={selectedProject.githubUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => playClick(900)}
                          className="px-4 py-2 rounded border border-paper-border-strong bg-academic-amber text-paper-bg-base font-mono text-xs font-semibold flex items-center justify-center space-x-2 shadow-xs hover:opacity-90 transition-opacity"
                        >
                          <GithubIcon className="w-4 h-4" />
                          <span>Open GitHub Repository</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <span className="text-xs text-ink-muted font-mono text-center sm:text-left">
                          Private / Internal Research Prototype
                        </span>
                      )}

                      <button
                        onClick={handleCloseModal}
                        className="px-4 py-2 rounded border border-paper-border-strong bg-paper-bg-subtle hover:bg-paper-bg-elevated text-ink-secondary hover:text-ink-primary text-xs font-mono transition-colors cursor-pointer text-center"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                </div>,
                document.body
              )
            : null)}
      </div>
    </section>
  );
};

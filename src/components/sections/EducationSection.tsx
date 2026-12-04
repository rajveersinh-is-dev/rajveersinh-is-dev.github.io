import React, { useState, useEffect } from 'react';
import { educationData, timelineData, profileData } from '../../data';
import { copyTextToClipboard } from '../../utils/clipboard';
import { useIntersectionObserver } from '../../utils/intersectionObserver';
import { MaskedReveal } from '../common/MaskedReveal';
import {
  Check,
  FileDown,
  FileCode,
  GraduationCap,
  ShieldCheck
} from 'lucide-react';

type CredentialTab = 'education' | 'cv' | 'timeline';

function resolveTabFromHash(hash: string): CredentialTab | null {
  if (hash === '#cv') return 'cv';
  if (hash === '#timeline') return 'timeline';
  if (hash === '#education') return 'education';
  return null;
}

/**
 * 07 / Education, Curriculum Vitae & Timeline
 *
 * Consolidated tabbed section combining verified academic enrolment records,
 * downloadable Curriculum Vitae dossier (vector PDF & Markdown), and the
 * chronological milestone record.
 */
export const EducationSection: React.FC = () => {
  const [sectionRef, isVisible] = useIntersectionObserver<HTMLElement>();
  const [activeTab, setActiveTab] = useState<CredentialTab>(() => {
    if (typeof window === 'undefined') return 'education';
    return resolveTabFromHash(window.location.hash) ?? 'education';
  });
  const [downloading, setDownloading] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromHash = () => {
      const next = resolveTabFromHash(window.location.hash);
      if (next) setActiveTab(next);
    };
    const handleNavigate = (e: Event) => {
      const id = (e as CustomEvent<{ id?: string }>).detail?.id;
      if (id === 'cv' || id === 'timeline' || id === 'education') {
        setActiveTab(id);
      }
    };
    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener('rvp:navigate-section', handleNavigate);
    return () => {
      window.removeEventListener('hashchange', syncFromHash);
      window.removeEventListener('rvp:navigate-section', handleNavigate);
    };
  }, []);

  const handleTabClick = (tab: CredentialTab) => {
    setActiveTab(tab);
    try {
      window.history.replaceState(null, '', `#${tab}`);
    } catch {}
  };

  const handleDownloadPdf = () => {
    setDownloading(true);
    void import('../../utils/generatePdfCv')
      .then((m) => m.downloadPdfCv())
      .catch(() => {})
      .finally(() => {
        setTimeout(() => setDownloading(false), 1200);
      });
  };

  const handleCopyMarkdown = async () => {
    try {
      const response = await fetch('./Rajveersinh_Vishal_Pardeshi_CV.md');
      if (response.ok) {
        const text = await response.text();
        const ok = await copyTextToClipboard(text);
        if (ok) {
          setCopiedMd(true);
          setTimeout(() => setCopiedMd(false), 2000);
        }
      }
    } catch {
      await copyTextToClipboard(
        `# ${profileData.fullName} — Curriculum Vitae\n${profileData.professionalIdentity} (Age: ${profileData.age})`
      );
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 2000);
    }
  };

  return (
    <section
      ref={sectionRef}
      id="education"
      className={`py-20 border-t border-paper-border-subtle relative bg-paper-bg-subtle/30 transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
      }`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-12 space-y-8 relative">
        <span id="cv" className="scroll-mt-24 sr-only" aria-hidden="true" />
        <span id="timeline" className="scroll-mt-24 sr-only" aria-hidden="true" />

        {/* Section Header + Tab Selector */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <div className="text-xs font-mono tracking-wider text-ink-muted">
              07 / Credentials
            </div>
            <h2 className="scroll-heading-reveal font-serif text-2xl sm:text-3xl font-bold text-ink-primary tracking-tight">
              <MaskedReveal as="span" wordByWord>
                Education, CV &amp; Timeline
              </MaskedReveal>
            </h2>
            <p className="font-serif italic text-ink-muted text-sm sm:text-base">
              Institutional enrolment records, downloadable CV, and chronological milestones
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Credentials views"
            className="inline-flex flex-wrap gap-1 p-1 rounded border border-paper-border-subtle bg-paper-bg-subtle font-mono text-xs self-start md:self-auto"
          >
            <button
              role="tab"
              aria-selected={activeTab === 'education'}
              onClick={() => handleTabClick('education')}
              className={`px-3 py-1.5 rounded transition-colors cursor-pointer ${
                activeTab === 'education'
                  ? 'bg-academic-amber text-paper-bg-base font-bold'
                  : 'text-ink-secondary hover:text-ink-primary hover:bg-paper-bg-elevated'
              }`}
            >
              Education
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'cv'}
              onClick={() => handleTabClick('cv')}
              className={`px-3 py-1.5 rounded transition-colors cursor-pointer ${
                activeTab === 'cv'
                  ? 'bg-academic-amber text-paper-bg-base font-bold'
                  : 'text-ink-secondary hover:text-ink-primary hover:bg-paper-bg-elevated'
              }`}
            >
              Curriculum Vitae
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'timeline'}
              onClick={() => handleTabClick('timeline')}
              className={`px-3 py-1.5 rounded transition-colors cursor-pointer ${
                activeTab === 'timeline'
                  ? 'bg-academic-amber text-paper-bg-base font-bold'
                  : 'text-ink-secondary hover:text-ink-primary hover:bg-paper-bg-elevated'
              }`}
            >
              Timeline
            </button>
          </div>
        </div>

        {/* TAB 1: EDUCATION */}
        {activeTab === 'education' && (
          <div className="space-y-6">
            <p className="font-serif text-sm text-ink-secondary leading-relaxed max-w-3xl">
              Academic credentials reflect confirmed institutional enrolment records without speculative graduation dates or synthetic grades.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {educationData.map((edu) => (
                <div
                  key={edu.id}
                  className="p-6 rounded border border-paper-border-strong bg-paper-bg-base space-y-4 shadow-xs hover:border-academic-amber transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <span className="text-[11px] font-mono text-academic-amber block">
                        {edu.type === 'higher-education' ? 'Higher Education' : 'Secondary Education'}
                      </span>
                      <h3 className="font-serif text-xl font-bold text-ink-primary">
                        {edu.institution}
                      </h3>
                    </div>
                    <div className="p-2 rounded bg-paper-bg-subtle border border-paper-border-subtle shrink-0">
                      <GraduationCap className="w-5 h-5 text-academic-amber" />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="font-serif text-base text-ink-primary font-medium">
                      {edu.programmeOrStage}
                    </div>
                    {edu.notes && (
                      <div className="text-xs font-serif italic text-ink-muted">
                        {edu.notes}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-paper-border-subtle flex items-center justify-between text-xs font-mono">
                    <span className="text-academic-amber font-semibold">
                      {edu.status}
                    </span>
                    <div className="flex items-center space-x-1.5 text-ink-muted">
                      <ShieldCheck className="w-3.5 h-3.5 text-academic-amber flex-shrink-0" />
                      <span>Confirmed record</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: CURRICULUM VITAE */}
        {activeTab === 'cv' && (
          <div className="p-6 sm:p-8 rounded border border-paper-border-strong bg-paper-bg-base space-y-6 shadow-xs">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6 pb-6 border-b border-paper-border-subtle">
              <div className="space-y-2 max-w-2xl">
                <div className="text-xs font-mono text-ink-muted">
                  Offline-compiled Vector PDF &amp; Markdown
                </div>
                <h3 className="font-serif text-2xl font-bold text-ink-primary">
                  {profileData.fullName}
                </h3>
                <p className="text-xs text-ink-secondary leading-relaxed font-mono">
                  {profileData.professionalIdentity} (Age {profileData.age}) · {profileData.location}
                </p>
                <p className="text-sm text-ink-secondary font-serif leading-relaxed pt-1">
                  {profileData.tagline}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
                <button
                  onClick={handleDownloadPdf}
                  disabled={downloading}
                  className="px-5 py-2.5 rounded bg-academic-amber text-paper-bg-base font-mono font-bold text-xs flex items-center justify-center space-x-2 hover:opacity-95 cursor-pointer transition-opacity"
                >
                  <FileDown className="w-4 h-4" />
                  <span>
                    {downloading ? 'Compiling PDF...' : 'Download CV (PDF)'}
                  </span>
                </button>

                <button
                  onClick={handleCopyMarkdown}
                  className="px-4 py-2 rounded border border-paper-border-strong bg-paper-bg-subtle hover:bg-paper-bg-elevated text-ink-primary font-mono text-xs flex items-center justify-center space-x-2 cursor-pointer transition-colors"
                >
                  {copiedMd ? <Check className="w-4 h-4 text-emerald-500" /> : <FileCode className="w-4 h-4 text-ink-muted" />}
                  <span>{copiedMd ? 'Markdown Copied' : 'Copy Markdown Source'}</span>
                </button>

                <a
                  href="./Rajveersinh_Vishal_Pardeshi_CV.pdf"
                  download="Rajveersinh_Vishal_Pardeshi_CV.pdf"
                  className="text-[11px] font-mono text-center text-ink-muted hover:text-ink-primary underline underline-offset-2 pt-1"
                >
                  Direct PDF file
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs font-mono">
              <div className="p-3 rounded bg-paper-bg-subtle border border-paper-border-subtle space-y-1">
                <span className="text-[11px] text-ink-muted block">Current Enrolment</span>
                <span className="text-ink-primary font-serif font-bold text-sm block">IIT Madras</span>
                <span className="text-[11px] text-ink-secondary">BS in Aerospace Engineering (Enrolled)</span>
              </div>

              <div className="p-3 rounded bg-paper-bg-subtle border border-paper-border-subtle space-y-1">
                <span className="text-[11px] text-ink-muted block">Location</span>
                <span className="text-ink-primary font-serif font-bold text-sm block">Pune &amp; Satara, India</span>
                <span className="text-[11px] text-ink-secondary">IST (UTC+05:30)</span>
              </div>

              <div className="p-3 rounded bg-paper-bg-subtle border border-paper-border-subtle space-y-1">
                <span className="text-[11px] text-ink-muted block">Primary Focus</span>
                <span className="text-ink-primary font-serif font-bold text-sm block">Verified Compilers &amp; Topology</span>
                <span className="text-[11px] text-ink-secondary">NumLang, Lean 4, Computational Geometry</span>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: TIMELINE */}
        {activeTab === 'timeline' && (
          <div className="space-y-6 pt-2">
            <div className="space-y-6">
              {timelineData.map((milestone) => (
                <div key={milestone.id} className="grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-6 items-start">
                  <div className="sm:col-span-3 flex sm:justify-end items-center sm:items-start">
                    <span className="text-xs font-mono font-bold text-ink-primary px-2.5 py-1 rounded border border-paper-border-subtle bg-paper-bg-base sm:text-right">
                      {milestone.yearOrPeriod}
                    </span>
                  </div>

                  <div className="sm:col-span-9 pl-4 sm:pl-6 border-l border-paper-border-strong relative space-y-1">
                    <div className="absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full bg-paper-bg-base border border-paper-border-strong flex items-center justify-center">
                      <div className="w-1 h-1 rounded-full bg-academic-amber" />
                    </div>

                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="font-serif text-base sm:text-lg font-bold text-ink-primary">
                        {milestone.title}
                      </h3>
                      <span className="text-[11px] font-mono text-ink-muted">
                        {milestone.category}
                      </span>
                    </div>

                    <p className="font-serif text-xs sm:text-sm text-ink-secondary leading-relaxed">
                      {milestone.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

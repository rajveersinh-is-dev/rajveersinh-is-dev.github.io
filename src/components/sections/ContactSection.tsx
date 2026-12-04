import React, { useState } from 'react';
import { contactData } from '../../data';
import { copyTextToClipboard } from '../../utils/clipboard';
import { MaskedReveal } from '../common/MaskedReveal';
import {
  Copy,
  Check,
  ExternalLink,
  Mail
} from 'lucide-react';
import { GithubIcon, LinkedinIcon } from '../common/BrandIcons';
import { useIntersectionObserver } from '../../utils/intersectionObserver';

export const ContactSection: React.FC = () => {
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [sectionRef, isVisible] = useIntersectionObserver<HTMLElement>();

  const handleCopyEmail = async () => {
    const success = await copyTextToClipboard(contactData.email);
    if (success) {
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2500);
    }
  };

  return (
    <section
      ref={sectionRef}
      id="contact"
      className={`py-20 border-t border-paper-border-subtle relative bg-paper-bg-subtle/30 transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
      }`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-12 space-y-10 relative">
        {/* Section Header */}
        <div className="space-y-2 relative z-10">
          <div className="text-xs font-mono tracking-wider text-ink-muted">
            10 / Contact
          </div>
          <h2 className="scroll-heading-reveal font-serif text-2xl sm:text-3xl font-bold text-ink-primary tracking-tight">
            <MaskedReveal as="span" wordByWord>
              Contact
            </MaskedReveal>
          </h2>
          <p className="font-serif italic text-ink-muted text-sm sm:text-base">
            Direct correspondence for research exchanges, preprints, and algorithmic work
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* Direct Email Card */}
          <div className="md:col-span-7 p-6 sm:p-8 rounded border border-paper-border-strong bg-paper-bg-base space-y-5 shadow-xs">
            <div className="space-y-2">
              <span className="text-xs font-mono text-ink-muted block">
                Direct Email
              </span>
              <a
                href={`mailto:${contactData.email}`}
                className="font-serif text-2xl sm:text-3xl font-bold text-ink-primary hover:text-academic-amber transition-colors block break-all leading-tight"
              >
                {contactData.email}
              </a>
              <p className="font-serif text-sm text-ink-secondary leading-relaxed pt-1">
                Open to mathematical correspondence, formal verification discussions, and research collaboration.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={handleCopyEmail}
                className="px-4 py-2 rounded bg-academic-amber text-paper-bg-base font-mono text-xs font-bold inline-flex items-center space-x-2 hover:opacity-95 transition-opacity cursor-pointer"
              >
                {copiedEmail ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Email Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Email Address</span>
                  </>
                )}
              </button>

              <a
                href={`mailto:${contactData.email}`}
                className="px-4 py-2 rounded border border-paper-border-strong bg-paper-bg-subtle hover:border-academic-amber text-ink-primary font-mono text-xs inline-flex items-center space-x-2 transition-colors"
              >
                <Mail className="w-3.5 h-3.5 text-ink-muted" />
                <span>Open Mail Client</span>
              </a>
            </div>
          </div>

          {/* Verified External Profiles */}
          <div className="md:col-span-5 p-6 sm:p-8 rounded border border-paper-border-subtle bg-paper-bg-base space-y-4">
            <span className="text-xs font-mono text-ink-muted block">
              Verified Profiles &amp; Repositories
            </span>

            <div className="space-y-3 font-mono text-xs">
              <div>
                <a
                  href={contactData.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-2 text-ink-secondary hover:text-ink-primary hover:underline transition-colors"
                >
                  <GithubIcon className="w-4 h-4 text-ink-muted" />
                  <span>GitHub: rajveersinh-is-dev</span>
                  <ExternalLink className="w-3 h-3 text-ink-muted" />
                </a>
              </div>

              <div>
                <a
                  href={contactData.kaggleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-2 text-ink-secondary hover:text-ink-primary hover:underline transition-colors"
                >
                  <span className="font-bold text-academic-amber font-serif w-4 text-center">K</span>
                  <span>Kaggle: rajveerpardeshi (7th Ranked)</span>
                  <ExternalLink className="w-3 h-3 text-ink-muted" />
                </a>
              </div>

              <div>
                <a
                  href={contactData.orcidUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-2 text-ink-secondary hover:text-ink-primary hover:underline transition-colors"
                >
                  <span className="text-[10px] px-1 bg-paper-bg-elevated text-ink-secondary rounded font-bold">iD</span>
                  <span>ORCID: 0009-0004-7838-4064</span>
                  <ExternalLink className="w-3 h-3 text-ink-muted" />
                </a>
              </div>

              <div>
                <a
                  href={contactData.linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-2 text-ink-secondary hover:text-ink-primary hover:underline transition-colors"
                >
                  <LinkedinIcon className="w-4 h-4 text-ink-muted" />
                  <span>LinkedIn: rajveersinh-pardeshi</span>
                  <ExternalLink className="w-3 h-3 text-ink-muted" />
                </a>
              </div>
            </div>

            <p className="pt-2 border-t border-paper-border-subtle font-serif text-xs text-ink-muted leading-relaxed">
              Preprints and research releases are deposited on Zenodo with permanent identifiers.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

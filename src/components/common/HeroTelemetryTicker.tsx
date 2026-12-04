import React from 'react';

/**
 * Quiet editorial location line replacing the ticking HUD ticker.
 */
export const HeroTelemetryTicker: React.FC = () => {
  return (
    <div
      role="status"
      aria-label="Research Location: Pune, Maharashtra, India"
      className="font-mono text-[11px] text-ink-muted tracking-wide select-none"
    >
      <span>Pune, India</span>
      <span className="mx-2 text-paper-border-strong">·</span>
      <span>Independent Mathematical Archive</span>
    </div>
  );
};

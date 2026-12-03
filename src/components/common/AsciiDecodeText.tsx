import React, { useState, useRef, useEffect, useCallback } from 'react';
import { usePreferences } from '../../context';

interface AsciiDecodeTextProps {
  text: string;
  className?: string;
  durationMs?: number;
  triggerOnHover?: boolean;
  triggerOnMount?: boolean;
}

const GLYPH_STAGES = ['·', '+', '∂', '∇'];

/**
 * Interactive ASCII Glyph Shuffle:
 * Shuffles through mathematical symbols (· → + → ∂ → ∇ → target string)
 * over ~120ms when hovering over action buttons and primary links, or on mount.
 */
export const AsciiDecodeText: React.FC<AsciiDecodeTextProps> = ({
  text,
  className = '',
  durationMs = 120,
  triggerOnHover = true,
  triggerOnMount = false,
}) => {
  const { calmMode } = usePreferences();
  const [displayText, setDisplayText] = useState<string>(text);
  const [prevText, setPrevText] = useState<string>(text);
  const isAnimatingRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  if (prevText !== text) {
    setPrevText(text);
    setDisplayText(text);
  }

  const triggerShuffle = useCallback(() => {
    if (
      calmMode ||
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    ) {
      setDisplayText(text);
      return;
    }

    if (isAnimatingRef.current) return;
    isAnimatingRef.current = true;

    const stepInterval = Math.max(20, Math.floor(durationMs / (GLYPH_STAGES.length + 1)));
    let currentStep = 0;

    if (timerRef.current) clearInterval(timerRef.current);

    timerRef.current = window.setInterval(() => {
      if (currentStep < GLYPH_STAGES.length) {
        const glyph = GLYPH_STAGES[currentStep];
        const scrambled = text
          .split('')
          .map((ch, idx) =>
            ch === ' '
              ? ' '
              : idx === 0
              ? glyph
              : GLYPH_STAGES[(currentStep + idx) % GLYPH_STAGES.length]
          )
          .join('');
        setDisplayText(scrambled);
        currentStep++;
      } else {
        setDisplayText(text);
        isAnimatingRef.current = false;
        if (timerRef.current) clearInterval(timerRef.current);
      }
    }, stepInterval);
  }, [text, durationMs, calmMode]);

  useEffect(() => {
    if (triggerOnMount) {
      const startTimer = window.setTimeout(() => {
        triggerShuffle();
      }, 280);
      return () => {
        clearTimeout(startTimer);
        if (timerRef.current) clearInterval(timerRef.current);
      };
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [triggerOnMount, triggerShuffle]);

  return (
    <span
      className={`inline-block font-mono transition-colors ${className}`}
      onMouseEnter={triggerOnHover ? triggerShuffle : undefined}
    >
      {displayText}
    </span>
  );
};

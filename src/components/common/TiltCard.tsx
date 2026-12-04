import React from 'react';

interface TiltCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  spotlightColor?: string;
  disabled?: boolean;
}

/**
 * Clean archival surface wrapper without jarring 3D perspective tilt.
 * Preserves border/hover transitions cleanly with zero transform wobble.
 */
export const TiltCard: React.FC<TiltCardProps> = ({
  children,
  className = '',
  maxTilt: _maxTilt,
  spotlightColor: _spotlightColor,
  disabled: _disabled,
  ...props
}) => {
  return (
    <div className={`relative ${className}`} {...props}>
      {children}
    </div>
  );
};

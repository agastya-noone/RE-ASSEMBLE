import React from 'react';
import type { AreaDiscoveryHudState } from '../game/types';

interface AreaDiscoveryOverlayProps {
  discovery: AreaDiscoveryHudState;
}

export const AreaDiscoveryOverlay: React.FC<AreaDiscoveryOverlayProps> = ({ discovery }) => (
  <div
    className="pointer-events-auto fixed inset-0 z-[70] flex items-center justify-center px-6 text-center"
    style={{
      backgroundColor: `rgba(0, 0, 0, ${discovery.screenOpacity})`,
      transition: 'background-color 60ms linear',
      paddingTop: 'max(1.5rem, env(safe-area-inset-top))',
      paddingRight: 'max(1.5rem, env(safe-area-inset-right))',
      paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
      paddingLeft: 'max(1.5rem, env(safe-area-inset-left))',
    }}
    role="status"
    aria-live="assertive"
    aria-atomic="true"
  >
    <div
      className="max-w-5xl"
      style={{
        opacity: discovery.titleOpacity,
        transform: `translateY(${(1 - discovery.titleOpacity) * 8}px)`,
        transition: 'opacity 60ms linear, transform 60ms ease-out',
      }}
    >
      <p className="font-mono-tabular text-[10px] font-semibold tracking-[0.32em] text-cyan-300 sm:text-xs">
        NEW LOCATION DISCOVERED
      </p>
      <h2 className="font-display mt-4 text-3xl font-bold tracking-[0.1em] text-slate-50 sm:mt-5 sm:text-5xl">
        {discovery.title}
      </h2>
      <p className="mt-3 text-xs tracking-[0.14em] text-slate-300 sm:text-sm">
        {discovery.subtitle}
      </p>
      <div className="mx-auto mt-6 h-px w-24 bg-cyan-300/70 sm:mt-8 sm:w-36" />
    </div>
  </div>
);

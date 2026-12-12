import React from 'react';
import type { LoadingHudState } from '../game/types';

interface LoadingOverlayProps {
  loading: LoadingHudState;
}

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({ loading }) => {
  const hasAssetCount = loading.assetsTotal > 0;
  const pct = hasAssetCount
    ? Math.min(100, Math.max(0, Math.round((loading.assetsCompleted / loading.assetsTotal) * 100)))
    : null;

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col items-center justify-center px-6"
      style={{ backgroundColor: 'rgba(9, 15, 22, 0.94)' }}
      aria-live="polite"
    >
      <div className="w-full max-w-md text-center">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-400/10">
          <svg
            viewBox="0 0 48 48"
            className="h-9 w-9 text-cyan-300"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            aria-hidden="true"
          >
            <polygon points="24,4 42,14 42,34 24,44 6,34 6,14" />
            <circle cx="24" cy="24" r="6" />
          </svg>
        </div>

        <h2 className="font-display text-3xl font-bold tracking-widest text-slate-50">
          RE:ASSEMBLE
        </h2>

        <p className="mt-3 text-sm text-cyan-200/90">{loading.message}</p>

        <div className="mt-6">
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-slate-800"
            role="progressbar"
            aria-label={hasAssetCount ? 'Optional model assets checked' : 'Preparing game'}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct ?? undefined}
          >
            <div
              className={`h-full rounded-full bg-cyan-400 ${
                hasAssetCount ? 'transition-transform duration-150 ease-out origin-left' : 'loading-indeterminate'
              }`}
              style={hasAssetCount ? { transform: `scaleX(${loading.progress})` } : undefined}
            />
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 text-xs text-slate-400 font-mono-tabular">
            <span>{hasAssetCount ? `Optional assets checked ${loading.assetsCompleted}/${loading.assetsTotal}` : 'Preparing sector systems'}</span>
            {pct !== null && <span>{pct}%</span>}
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
            Missing optional models use the built-in procedural fallbacks.
          </p>
        </div>
      </div>
    </div>
  );
};

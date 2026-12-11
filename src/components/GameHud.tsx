import React, { useState } from 'react';
import { RotateCcw, Volume2, VolumeX, ChevronDown, ChevronUp, X } from 'lucide-react';
import type { GameHudState } from '../game/types';

interface GameHudProps {
  hud: GameHudState;
  onRestart: () => void;
  onToggleSound: () => void;
  onDismissLog: () => void;
  onLockPointer: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onRestart,
  onToggleSound,
  onDismissLog,
  onLockPointer,
}) => {
  const [controlsCollapsed, setControlsCollapsed] = useState(false);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-6 select-none">
      {/* Top Bar: Minimal Title + Objective on left, Utility actions on right */}
      <header className="flex items-start justify-between gap-4">
        <div
          className="pointer-events-auto rounded-xl border border-white/12 px-4 py-3"
          style={{ backgroundColor: 'rgba(13, 19, 26, 0.82)' }}
        >
          <h1 className="font-display text-lg sm:text-xl font-bold tracking-wider text-slate-50 leading-none">
            RE:ASSEMBLE
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-300 leading-snug">
            Explore the forgotten world.
          </p>
          <div className="mt-1.5 flex items-center gap-2 text-xs text-cyan-300/90 font-mono-tabular">
            <span>Beacons scanned</span>
            <span aria-hidden="true">·</span>
            <span>
              {hud.discoveredCount}/{hud.totalInteractables}
            </span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={hud.soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            title={hud.soundEnabled ? 'Mute sound' : 'Unmute sound'}
            className="flex h-10 items-center gap-2 rounded-lg border border-white/12 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 cursor-pointer whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'rgba(13, 19, 26, 0.82)' }}
          >
            {hud.soundEnabled ? <Volume2 className="h-4 w-4 text-cyan-300" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
            <span className="hidden sm:inline">{hud.soundEnabled ? 'Audio On' : 'Audio Off'}</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="flex h-10 items-center gap-2 rounded-lg border border-white/12 px-3.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 cursor-pointer whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'rgba(13, 19, 26, 0.82)' }}
          >
            <RotateCcw className="h-3.5 w-3.5 text-cyan-300" />
            <span>Restart</span>
          </button>
        </div>
      </header>

      {/* Center-bottom non-blocking prompts: WebGL error, Out-of-bounds respawn, Interaction prompt, Active log */}
      <div className="flex flex-col items-center justify-end gap-3">
        {hud.webglError && (
          <div
            className="pointer-events-auto max-w-md rounded-xl border border-amber-400/40 px-5 py-4 text-center"
            style={{ backgroundColor: 'rgba(18, 22, 28, 0.94)' }}
          >
            <p className="font-display text-sm font-semibold text-amber-300">Graphics Notice</p>
            <p className="mt-1 text-xs text-slate-200">{hud.webglError}</p>
          </div>
        )}

        {hud.outOfBounds && (
          <div
            className="pointer-events-auto flex flex-col items-center rounded-xl border border-amber-400/45 px-6 py-4 text-center shadow-lg"
            style={{ backgroundColor: 'rgba(13, 19, 26, 0.92)' }}
          >
            <p className="font-display text-base font-semibold tracking-wide text-amber-300">
              Signal Lost Beyond Sector Perimeter
            </p>
            <p className="mt-1 text-xs text-slate-300">
              Return Unit R-07 to the Awakening Pad to resume exploration.
            </p>
            <button
              type="button"
              onClick={onRestart}
              className="mt-3 flex h-10 items-center gap-2 rounded-lg bg-cyan-400 px-5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restart at Awakening Pad (R)</span>
            </button>
          </div>
        )}

        {hud.activeLog && !hud.outOfBounds && (
          <div
            className="pointer-events-auto relative max-w-lg rounded-xl border border-cyan-400/35 px-4 py-3 pr-10"
            style={{ backgroundColor: 'rgba(13, 19, 26, 0.88)' }}
          >
            <button
              type="button"
              onClick={onDismissLog}
              aria-label="Close message"
              className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
            <p className="font-display text-xs font-semibold tracking-wider text-cyan-300">
              {hud.activeLog.title}
            </p>
            <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-200">
              {hud.activeLog.text}
            </p>
          </div>
        )}

        {hud.nearbyInteractable && !hud.outOfBounds && (
          <div
            className="rounded-lg border border-cyan-400/40 px-4 py-2 text-xs font-medium text-slate-100"
            style={{ backgroundColor: 'rgba(13, 19, 26, 0.86)' }}
          >
            <span className="mr-2 inline-block rounded border border-cyan-300/50 bg-cyan-400/15 px-1.5 py-0.5 font-mono-tabular text-[11px] font-semibold text-cyan-200">
              E
            </span>
            <span>{hud.nearbyInteractable.label}</span>
          </div>
        )}

        {/* Click-to-look hint when pointer is unlocked */}
        {!hud.pointerLocked && !hud.outOfBounds && (
          <button
            type="button"
            onClick={onLockPointer}
            className="pointer-events-auto rounded-lg border border-white/15 px-3.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white cursor-pointer"
            style={{ backgroundColor: 'rgba(13, 19, 26, 0.78)' }}
          >
            Click scene or drag mouse to rotate camera · ESC to release
          </button>
        )}

        {/* Compact Collapsible Bottom Controls Dock */}
        <div className="pointer-events-auto flex flex-col items-center">
          <button
            type="button"
            onClick={() => setControlsCollapsed((prev) => !prev)}
            className="flex h-7 items-center gap-1.5 rounded-t-lg border border-b-0 border-white/12 px-3 text-[11px] font-medium text-slate-300 transition-colors hover:text-white cursor-pointer"
            style={{ backgroundColor: 'rgba(13, 19, 26, 0.82)' }}
          >
            <span>{controlsCollapsed ? 'Show Controls' : 'Controls'}</span>
            {controlsCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {!controlsCollapsed && (
            <div
              className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 rounded-xl border border-white/12 px-4 py-2.5 text-xs text-slate-300"
              style={{ backgroundColor: 'rgba(13, 19, 26, 0.84)' }}
            >
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <kbd className="rounded border border-white/20 bg-white/8 px-1.5 py-0.5 font-mono-tabular text-[11px] text-slate-100">
                  W A S D
                </kbd>
                <span>Move</span>
              </span>
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <kbd className="rounded border border-white/20 bg-white/8 px-1.5 py-0.5 font-mono-tabular text-[11px] text-slate-100">
                  SPACE
                </kbd>
                <span>Jump</span>
              </span>
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <kbd className="rounded border border-white/20 bg-white/8 px-1.5 py-0.5 font-mono-tabular text-[11px] text-slate-100">
                  Mouse
                </kbd>
                <span>Camera</span>
              </span>
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <kbd className="rounded border border-white/20 bg-white/8 px-1.5 py-0.5 font-mono-tabular text-[11px] text-slate-100">
                  E
                </kbd>
                <span>Interact</span>
              </span>
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <kbd className="rounded border border-white/20 bg-white/8 px-1.5 py-0.5 font-mono-tabular text-[11px] text-slate-100">
                  ESC
                </kbd>
                <span>Release Pointer</span>
              </span>
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <kbd className="rounded border border-white/20 bg-white/8 px-1.5 py-0.5 font-mono-tabular text-[11px] text-slate-100">
                  R
                </kbd>
                <span>Restart</span>
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

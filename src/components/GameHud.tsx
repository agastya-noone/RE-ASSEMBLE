import React, { useState } from 'react';
import {
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
  X,
  Clock,
  Magnet,
  Zap,
  SkipForward,
  Map as MapIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ScanEye,
  Anchor,
  Link2,
} from 'lucide-react';
import type { GameHudState } from '../game/types';
import { formatDistance } from '../game/MapSystem';

interface GameHudProps {
  hud: GameHudState;
  touchActive: boolean;
  onRespawnCheckpoint: () => void;
  onToggleSound: () => void;
  onPause: () => void;
  onDismissLog: () => void;
  onLockPointer: () => void;
  onActivateChrono: () => void;
  onTriggerMagnet: () => void;
  onActivatePulse: () => void;
  onActivateScanner: () => void;
  onActivateAnchor: () => void;
  onActivateTether: () => void;
  onDismissScanInspection: () => void;
  onSkipTutorial: () => void;
  onPreviousTutorial: () => void;
  onNextTutorial: () => void;
  onSkipCinematic: () => void;
  onToggleMap: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  touchActive,
  onRespawnCheckpoint,
  onToggleSound,
  onPause,
  onDismissLog,
  onLockPointer,
  onActivateChrono,
  onTriggerMagnet,
  onActivatePulse,
  onActivateScanner,
  onActivateAnchor,
  onActivateTether,
  onDismissScanInspection,
  onSkipTutorial,
  onPreviousTutorial,
  onNextTutorial,
  onSkipCinematic,
  onToggleMap,
}) => {
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [objectiveExpanded, setObjectiveExpanded] = useState(false);

  const isPast = hud.timeState === 'past';

  if (hud.cinematic?.active) {
    if (
      hud.cinematic.kind === 'abilityUnlock' &&
      hud.cinematic.abilityPhase === 'animation'
    ) {
      return null;
    }

    if (
      hud.cinematic.kind === 'abilityUnlock' &&
      hud.cinematic.abilityPhase === 'announcement'
    ) {
      return (
        <div className="pointer-events-none fixed inset-0 z-20 select-none">
          <div
            className="absolute inset-x-0 flex justify-center px-3"
            style={{
              bottom: 'max(1rem, env(safe-area-inset-bottom))',
              opacity: hud.cinematic.opacity,
              transition: 'opacity 80ms linear',
            }}
          >
            <div
              className="flex max-w-md flex-col items-center rounded-xl border border-cyan-400/35 px-5 py-3 text-center shadow-2xl sm:px-7 sm:py-4"
              style={{ backgroundColor: 'rgba(11, 18, 25, 0.94)' }}
            >
              <p className="font-display text-xs font-bold tracking-[0.18em] text-cyan-300 uppercase">
                {hud.cinematic.title}
              </p>
              <p className="mt-1 font-display text-sm font-bold tracking-wider text-slate-100 sm:text-base">
                {hud.cinematic.subtitle}
              </p>
              <p className="mt-1 text-xs text-slate-300">{hud.cinematic.body}</p>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between select-none">
        <div className="h-14 w-full bg-black/85" />
        <div className="px-6 pb-2 flex flex-col items-center justify-end gap-3">
          <div
            className="pointer-events-auto flex flex-col items-center rounded-xl border border-cyan-400/35 px-6 py-3.5 text-center shadow-2xl"
            style={{ backgroundColor: 'rgba(11, 18, 25, 0.9)' }}
          >
            <p className="font-display text-sm font-bold tracking-wider text-cyan-200 uppercase">
              {hud.cinematic.title}
            </p>
            <p className="mt-1 whitespace-pre-line text-xs text-slate-300">{hud.cinematic.subtitle}</p>
            <button
              type="button"
              onClick={onSkipCinematic}
              className="mt-2.5 flex h-11 items-center gap-1.5 rounded-md border border-white/15 px-4 text-xs text-slate-300 hover:border-cyan-400/50 hover:text-white cursor-pointer"
            >
              <SkipForward className="h-3.5 w-3.5" />
              <span>{touchActive ? 'Skip' : 'Skip [Space]'}</span>
            </button>
          </div>
        </div>
        <div className="h-14 w-full bg-black/85" />
      </div>
    );
  }

  return (
    <div
      className={`game-hud-root pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-6 select-none ${
        touchActive ? 'game-hud-touch' : ''
      }`}
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
        paddingBottom: touchActive ? 'max(0.75rem, env(safe-area-inset-bottom))' : undefined,
      }}
    >
      {/* Subtle Golden Edge Vignette when exploring the Past timeline */}
      {isPast && (
        <div
          className="pointer-events-none fixed inset-0 border-4 border-amber-400/35"
          style={{
            boxShadow: 'inset 0 0 90px rgba(245, 158, 11, 0.16)',
          }}
        />
      )}

      {/* Top Bar: Objective Tracker on left, Timeline + Pause/Audio on right */}
      <header className="game-hud-header relative z-10 flex items-start justify-between gap-2 sm:gap-4">
        <div
          className="objective-card pointer-events-auto relative max-w-[calc(100vw-8.5rem)] sm:max-w-sm rounded-xl border border-white/12 px-3 py-2 sm:px-4 sm:py-3"
          style={{ backgroundColor: 'rgba(11, 18, 25, 0.84)' }}
          role="button"
          tabIndex={0}
          aria-expanded={objectiveExpanded}
          aria-controls="objective-details"
          aria-label={`${objectiveExpanded ? 'Collapse' : 'Expand'} objective: ${hud.objectiveTitle}`}
          onClick={() => setObjectiveExpanded((prev) => !prev)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              setObjectiveExpanded((prev) => !prev);
            }
          }}
        >
          <div className="objective-toggle flex min-h-11 w-full min-w-0 items-center justify-between gap-2 text-left cursor-pointer">
            <span className="truncate text-xs sm:text-sm font-semibold text-cyan-200 leading-snug">
              {hud.objectiveTitle}
            </span>
            <span className="shrink-0 text-slate-400" aria-hidden="true">
              {objectiveExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </span>
          </div>
          <div
            id="objective-details"
            aria-hidden={!objectiveExpanded}
            className={`objective-details ${
              objectiveExpanded ? 'objective-details-expanded' : 'objective-details-collapsed'
            }`}
          >
            <p className="text-[11px] text-cyan-300">{hud.levelLabel}</p>
            <p className="mt-1 text-xs text-slate-300 leading-relaxed">{hud.objectiveDetail}</p>
            <div className="mt-2 flex items-center gap-2 text-[10px] sm:text-[11px] text-slate-400 font-mono-tabular">
              <span>Puzzles {hud.puzzlesSolved}/{hud.totalPuzzles}</span>
              <span aria-hidden="true">·</span>
              <span>Logs {hud.discoveredCount}/{hud.totalInteractables}</span>
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          {hud.chronoUnlocked && !touchActive && (
            <button
              type="button"
              onClick={onActivateChrono}
              title="Toggle Chrono-Anchor timeline (R)"
              className={`hidden sm:flex h-11 items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isPast
                  ? 'border-amber-400/60 bg-amber-400/20 text-amber-200'
                  : 'border-cyan-400/40 bg-cyan-400/12 text-cyan-200'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>{isPast ? 'Timeline: Past' : 'Timeline: Present'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMap}
            aria-label={hud.mapOpen ? 'Close world map' : 'Open world map'}
            title={touchActive ? 'World map' : hud.mapOpen ? 'Close world map' : 'Open world map (M)'}
            className={`flex h-11 w-11 items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 ${
              hud.mapOpen
                ? 'border-cyan-300/70 bg-cyan-300/15 text-cyan-100'
                : 'border-white/12 text-slate-200 hover:border-cyan-400/50 hover:text-white'
            }`}
            style={{ backgroundColor: 'rgba(11, 18, 25, 0.84)' }}
          >
            <MapIcon className="h-4 w-4 text-cyan-300" />
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={hud.soundEnabled ? 'Mute all audio' : 'Enable all audio'}
            title={hud.soundEnabled ? 'Mute all audio' : 'Unmute all audio'}
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/12 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white cursor-pointer shrink-0"
            style={{ backgroundColor: 'rgba(11, 18, 25, 0.84)' }}
          >
            {hud.soundEnabled ? (
              <Volume2 className="h-4 w-4 text-cyan-300" />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-400" />
            )}
          </button>

          <button
            type="button"
            onClick={onPause}
            aria-label="Pause game"
            className="flex h-11 items-center gap-1.5 sm:gap-2 rounded-lg border border-white/12 px-3 sm:px-3.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'rgba(11, 18, 25, 0.84)' }}
          >
            <Pause className="h-4 w-4 text-cyan-300" />
            <span>Pause</span>
          </button>
        </div>
      </header>

      {hud.map?.objective && hud.map.navigation.distance !== null && (
        <div className="hud-navigation pointer-events-none fixed right-3 top-[4.25rem] z-10 w-[190px] rounded-lg border border-cyan-300/20 px-2.5 py-2 sm:right-6 sm:top-20 sm:w-[230px] sm:px-3.5"
          style={{ backgroundColor: 'rgba(8, 19, 29, 0.82)' }}>
          <p className="truncate text-[10px] font-semibold tracking-wide text-cyan-200 sm:text-xs">
            {hud.map.objective.name}
          </p>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            {hud.map.navigation.arrived ? (
              <span className="font-mono-tabular text-sm font-bold tracking-wide text-cyan-100">
                ARRIVED
              </span>
            ) : (
              <>
                <svg
                  aria-label="Direction to objective"
                  role="img"
                  viewBox="0 0 32 32"
                  className="h-8 w-8 shrink-0 text-cyan-200 transition-transform duration-150 ease-out"
                  style={{ transform: `rotate(${hud.objectiveDirectionDegrees ?? 0}deg)` }}
                >
                  <path
                    d="M16 2 L29 29 L16 22 L3 29 Z"
                    fill="currentColor"
                    stroke="#083344"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="font-mono-tabular text-sm font-bold text-cyan-100">
                  {formatDistance(hud.map.navigation.distance)} m
                </span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Temporal Scanner Diagnostic Card (leaves center 3D viewport unobstructed) */}
      {hud.activeScanInspection && !hud.outOfBounds && (
        <aside
          aria-label="Temporal scanner diagnostic readout"
          className="pointer-events-auto fixed left-3 top-[5.25rem] z-10 max-h-[54vh] w-[min(22rem,calc(100vw-1.5rem))] overflow-y-auto rounded-xl border border-cyan-300/40 px-3.5 py-3 pr-10 shadow-2xl sm:left-6 sm:top-24 touch-scroll-panel"
          style={{ backgroundColor: 'rgba(8, 17, 26, 0.92)' }}
        >
          <button
            type="button"
            onClick={onDismissScanInspection}
            aria-label="Close temporal scan readout"
            className="absolute right-1.5 top-1.5 flex h-9 w-9 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-cyan-300 uppercase">
            <ScanEye className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{hud.activeScanInspection.era}</span>
          </div>
          <h3 className="mt-1 font-display text-xs sm:text-sm font-bold text-slate-50">
            {hud.activeScanInspection.title}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
            {hud.activeScanInspection.summary}
          </p>
          <div className="mt-2 rounded-lg border border-cyan-400/20 bg-cyan-400/8 px-2.5 py-2">
            <p className="text-[11px] font-medium leading-relaxed text-cyan-100">
              {hud.activeScanInspection.diagnosis}
            </p>
          </div>
          <p className="mt-2 text-[11px] font-medium text-amber-200">
            Next: {hud.activeScanInspection.nextAction}
          </p>
        </aside>
      )}

      {/* Interactive Tutorial Step Banner */}
      {hud.phase === 'tutorial' && hud.tutorial && !hud.outOfBounds && (
        <div
          className="game-hud-tutorial pointer-events-none fixed inset-0 z-30 flex items-center justify-center"
          style={{
            paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
            paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
            paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
            paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
          }}
        >
          <section
            aria-label="Unit calibration tutorial"
            className="game-hud-tutorial-panel pointer-events-auto w-full max-w-lg overflow-hidden rounded-xl border border-cyan-400/40 px-3.5 py-3 shadow-2xl sm:px-5 sm:py-4"
            style={{ backgroundColor: 'rgba(7, 14, 21, 0.96)' }}
          >
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs font-medium text-cyan-300 font-mono-tabular">
                Calibration {hud.tutorial.stepIndex + 1} / {hud.tutorial.totalSteps}
              </span>
              <button
                type="button"
                onClick={onSkipTutorial}
                className="flex min-h-11 items-center gap-1 px-2 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                <SkipForward className="h-3 w-3" />
                <span>Skip Tutorial</span>
              </button>
            </div>

            <div className="mt-2 flex items-center gap-3">
              {touchActive ? (
                <span className="rounded border border-cyan-300/45 bg-cyan-400/15 px-2.5 py-1 text-xs font-semibold text-cyan-200 whitespace-nowrap shrink-0">
                  {hud.tutorial.keyHint}
                </span>
              ) : (
                <kbd className="rounded border border-cyan-300/45 bg-cyan-400/15 px-2.5 py-1 font-mono-tabular text-xs font-semibold text-cyan-200 whitespace-nowrap shrink-0">
                  {hud.tutorial.keyHint}
                </kbd>
              )}
              <div className="min-w-0">
                <p className="font-display text-xs sm:text-sm font-bold text-slate-50">
                  {hud.tutorial.title}
                </p>
                <p className="text-[11px] leading-relaxed text-slate-300 sm:text-xs">
                  {hud.tutorial.instruction}
                </p>
              </div>
            </div>

            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-cyan-400 transition-transform duration-150 origin-left"
                style={{ transform: `scaleX(${Math.max(0.05, hud.tutorial.progressRatio)})` }}
              />
            </div>
            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {hud.tutorial.stepIndex > 0 && (
                  <button
                    type="button"
                    onClick={onPreviousTutorial}
                    className="flex min-h-11 items-center gap-1 rounded-md border border-white/15 px-3 text-xs font-medium text-slate-200 hover:border-cyan-300/50 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </button>
                )}
                {hud.tutorial.progressRatio >= 1 && hud.tutorial.stepIndex < hud.tutorial.totalSteps - 1 && (
                  <button
                    type="button"
                    onClick={onNextTutorial}
                    className="flex min-h-11 items-center gap-1 rounded-md bg-cyan-300 px-3 text-xs font-semibold text-slate-950 hover:bg-cyan-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </button>
                )}
              </div>
              <span className="text-[10px] text-slate-500">
                {hud.tutorial.progressRatio >= 1 || hud.tutorial.step === 'pause'
                  ? 'Calibration sequence'
                  : 'Complete this step to continue'}
              </span>
            </div>
          </section>
        </div>
      )}

      {/* Center-bottom non-blocking prompts, abilities, logs, and controls */}
      <div
        className={`hud-center-stack relative z-10 flex flex-col items-center justify-end gap-2.5 ${
          touchActive && !hud.outOfBounds ? 'pb-32 md:pb-36' : ''
        }`}
      >
        {hud.checkpointNotice && !hud.outOfBounds && (
          <div
            className="gameplay-toast pointer-events-none flex items-center gap-2 rounded-lg border border-emerald-300/35 px-3.5 py-2 text-xs text-emerald-100 shadow-lg"
            style={{ backgroundColor: 'rgba(7, 24, 23, 0.92)' }}
            role="status"
            aria-live="polite"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
            <span className="font-semibold">Checkpoint saved</span>
            <span className="text-emerald-100/70">· {hud.checkpointNotice}</span>
          </div>
        )}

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
            style={{ backgroundColor: 'rgba(11, 18, 25, 0.94)' }}
          >
            <p className="font-display text-base font-semibold tracking-wide text-amber-300">
              Signal Lost Beyond Sector Perimeter
            </p>
            <p className="mt-1 text-xs text-slate-300">
              Respawn Unit R-07 at checkpoint: {hud.checkpointLabel}
            </p>
            <button
              type="button"
              onClick={onRespawnCheckpoint}
              className="mt-3 flex h-11 items-center gap-2 rounded-lg bg-cyan-400 px-5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-300 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Respawn at Checkpoint</span>
            </button>
          </div>
        )}

        {hud.activeTemporalAnchor && !hud.outOfBounds && (
          <div
            className="pointer-events-none flex min-w-[230px] max-w-sm flex-col gap-1 rounded-xl border border-cyan-300/45 px-3.5 py-2 text-xs shadow-lg"
            style={{ backgroundColor: 'rgba(8, 22, 32, 0.9)' }}
            role="status"
            aria-live="polite"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 font-semibold text-cyan-200">
                <Anchor className="h-3.5 w-3.5 text-cyan-300" />
                <span>Anchored · {hud.activeTemporalAnchor.label}</span>
              </span>
              <span className="font-mono-tabular font-bold text-cyan-100">
                {hud.activeTemporalAnchor.remaining.toFixed(1)}s
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-cyan-300 transition-transform duration-100 origin-left"
                style={{
                  transform: `scaleX(${Math.max(
                    0.02,
                    Math.min(1, hud.activeTemporalAnchor.remaining / hud.activeTemporalAnchor.duration)
                  )})`,
                }}
              />
            </div>
          </div>
        )}

        {hud.activeLog && !hud.outOfBounds && (
          <div
            key={hud.activeLog.title}
            className="gameplay-toast touch-scroll-panel pointer-events-auto relative max-h-32 sm:max-h-44 w-full max-w-sm sm:max-w-lg overflow-y-auto rounded-xl border border-cyan-400/35 px-4 py-3 pr-11"
            style={{ backgroundColor: 'rgba(11, 18, 25, 0.9)' }}
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            <button
              type="button"
              onClick={onDismissLog}
              aria-label="Close message"
              className="absolute right-1.5 top-1.5 flex h-9 w-9 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <p className="font-display text-xs font-semibold tracking-wider text-cyan-300">
              {hud.activeLog.title}
            </p>
            <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-200">
              {hud.activeLog.text}
            </p>
          </div>
        )}

        {touchActive &&
          !hud.hasInteractedOnce &&
          !hud.activeLog &&
          !hud.outOfBounds &&
          hud.phase === 'gameplay' && (
            <div
              className="rounded-lg border border-white/12 px-3 py-1 text-[11px] text-slate-200"
              style={{ backgroundColor: 'rgba(11, 18, 25, 0.78)' }}
            >
              Swipe open screen to rotate camera
            </div>
          )}

        {/* Desktop Contextual Action Prompts (hidden when touch thumb controls are active) */}
        {!touchActive &&
          !hud.outOfBounds &&
          (hud.nearbyInteractable ||
            hud.carryingMagnetObject ||
            hud.nearbyMagnetTarget ||
            (hud.magneticTetherUnlocked && hud.nearbyTetherTarget)) && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {hud.nearbyInteractable && (
                <div
                  className="rounded-lg border border-cyan-400/45 px-4 py-2 text-xs font-medium text-slate-100"
                  style={{ backgroundColor: 'rgba(11, 18, 25, 0.88)' }}
                >
                  <kbd className="mr-2 inline-block rounded border border-cyan-300/50 bg-cyan-400/15 px-1.5 py-0.5 font-mono-tabular text-[11px] font-semibold text-cyan-200">
                    E
                  </kbd>
                  <span>{hud.nearbyInteractable.label}</span>
                </div>
              )}

              {hud.magneticArmUnlocked && (hud.carryingMagnetObject || hud.nearbyMagnetTarget) && (
                <div
                  className="rounded-lg border border-cyan-400/45 px-4 py-2 text-xs font-medium text-slate-100"
                  style={{ backgroundColor: 'rgba(11, 18, 25, 0.88)' }}
                >
                  <kbd className="mr-2 inline-block rounded border border-cyan-300/50 bg-cyan-400/15 px-1.5 py-0.5 font-mono-tabular text-[11px] font-semibold text-cyan-200">
                    F
                  </kbd>
                  <span>
                    {hud.carryingMagnetObject
                      ? `Release ${hud.carryingMagnetObject}`
                      : `Magnet Grab ${hud.nearbyMagnetTarget}`}
                  </span>
                </div>
              )}

              {hud.magneticTetherUnlocked && hud.nearbyTetherTarget && (
                <div
                  className={`rounded-lg border px-4 py-2 text-xs font-medium ${
                    hud.nearbyTetherTarget.inRange && !hud.nearbyTetherTarget.blocked
                      ? 'border-cyan-300/60 text-cyan-50'
                      : hud.nearbyTetherTarget.inRange && hud.nearbyTetherTarget.blocked
                        ? 'border-amber-400/45 text-amber-200'
                        : 'border-white/18 text-slate-300'
                  }`}
                  style={{ backgroundColor: 'rgba(11, 18, 25, 0.88)' }}
                >
                  <kbd className="mr-2 inline-block rounded border border-cyan-300/50 bg-cyan-400/15 px-1.5 py-0.5 font-mono-tabular text-[11px] font-semibold text-cyan-200">
                    G
                  </kbd>
                  <span>
                    {hud.nearbyTetherTarget.inRange && !hud.nearbyTetherTarget.blocked
                      ? `Tether · ${hud.nearbyTetherTarget.label}`
                      : hud.nearbyTetherTarget.inRange && hud.nearbyTetherTarget.blocked
                        ? 'Tether Blocked · Clear Line of Sight'
                        : `Out of Tether Range (${hud.nearbyTetherTarget.distance.toFixed(1)}m)`}
                  </span>
                </div>
              )}
            </div>
          )}

        {/* Desktop Unlocked Ability Bar */}
        {!touchActive &&
          (hud.chronoUnlocked ||
            hud.magneticArmUnlocked ||
            hud.energyPulseUnlocked ||
            hud.temporalScannerUnlocked ||
            hud.temporalAnchorUnlocked ||
            hud.magneticTetherUnlocked) &&
          !hud.outOfBounds && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
            {hud.chronoUnlocked && (
              <button
                type="button"
                onClick={onActivateChrono}
                className={`flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer ${
                  isPast
                    ? 'border-amber-400/55 bg-amber-400/18 text-amber-200'
                    : 'border-cyan-400/40 bg-[#0b1219]/85 text-cyan-200 hover:border-cyan-300'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>Chrono-Anchor</span>
                <kbd className="rounded border border-white/20 px-1.5 py-0.5 font-mono-tabular text-[10px]">
                  R
                </kbd>
              </button>
            )}

            {hud.magneticArmUnlocked && (
              <button
                type="button"
                onClick={onTriggerMagnet}
                className={`flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer ${
                  hud.carryingMagnetObject
                    ? 'border-cyan-300 bg-cyan-400/22 text-cyan-100'
                    : 'border-cyan-400/40 bg-[#0b1219]/85 text-cyan-200 hover:border-cyan-300'
                }`}
              >
                <Magnet className="h-3.5 w-3.5" />
                <span>{hud.carryingMagnetObject ? 'Carrying Metal' : 'Magnetic Arm'}</span>
                <kbd className="rounded border border-white/20 px-1.5 py-0.5 font-mono-tabular text-[10px]">
                  F
                </kbd>
              </button>
            )}

            {hud.energyPulseUnlocked && (
              <button
                type="button"
                onClick={onActivatePulse}
                className={`flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer ${
                  hud.energyPulseCooldown > 0
                    ? 'border-cyan-400/25 bg-[#0b1219]/75 text-cyan-300/65'
                    : 'border-cyan-300/55 bg-[#0b1219]/85 text-cyan-100 hover:border-cyan-200'
                }`}
              >
                <Zap className="h-3.5 w-3.5 text-cyan-300" />
                <span>
                  {hud.energyPulseCooldown > 0
                    ? `Energy Pulse (${hud.energyPulseCooldown.toFixed(1)}s)`
                    : 'Energy Pulse'}
                </span>
                <kbd className="rounded border border-white/20 px-1.5 py-0.5 font-mono-tabular text-[10px]">
                  Q
                </kbd>
              </button>
            )}

            {hud.temporalScannerUnlocked && (
              <button
                type="button"
                onClick={onActivateScanner}
                className={`flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer ${
                  hud.temporalScannerCooldown > 0
                    ? 'border-cyan-400/25 bg-[#0b1219]/75 text-cyan-300/65'
                    : 'border-cyan-300/55 bg-[#0b1219]/85 text-cyan-100 hover:border-cyan-200'
                }`}
              >
                <ScanEye className="h-3.5 w-3.5 text-cyan-300" />
                <span>
                  {hud.temporalScannerCooldown > 0
                    ? `Scanner (${hud.temporalScannerCooldown.toFixed(1)}s)`
                    : 'Temporal Scanner'}
                </span>
                <kbd className="rounded border border-white/20 px-1.5 py-0.5 font-mono-tabular text-[10px]">
                  V
                </kbd>
              </button>
            )}

            {hud.temporalAnchorUnlocked && (
              <button
                type="button"
                onClick={onActivateAnchor}
                className={`flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer ${
                  hud.activeTemporalAnchor
                    ? 'border-cyan-200 bg-cyan-400/25 text-cyan-50'
                    : hud.temporalAnchorCooldown > 0
                      ? 'border-cyan-400/25 bg-[#0b1219]/75 text-cyan-300/65'
                      : 'border-cyan-300/55 bg-[#0b1219]/85 text-cyan-100 hover:border-cyan-200'
                }`}
              >
                <Anchor className="h-3.5 w-3.5 text-cyan-300" />
                <span>
                  {hud.activeTemporalAnchor
                    ? `Anchor (${hud.activeTemporalAnchor.remaining.toFixed(1)}s)`
                    : hud.temporalAnchorCooldown > 0
                      ? `Anchor (${hud.temporalAnchorCooldown.toFixed(1)}s)`
                      : 'Temporal Anchor'}
                </span>
                <kbd className="rounded border border-white/20 px-1.5 py-0.5 font-mono-tabular text-[10px]">
                  T
                </kbd>
              </button>
            )}

            {hud.magneticTetherUnlocked && (
              <button
                type="button"
                onClick={onActivateTether}
                className={`flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer ${
                  hud.activeTetherPull
                    ? 'border-cyan-200 bg-cyan-400/25 text-cyan-50'
                    : hud.magneticTetherCooldown > 0
                      ? 'border-cyan-400/25 bg-[#0b1219]/75 text-cyan-300/65'
                      : hud.nearbyTetherTarget && hud.nearbyTetherTarget.inRange && !hud.nearbyTetherTarget.blocked
                        ? 'border-cyan-200 bg-cyan-400/18 text-cyan-50 hover:border-cyan-100'
                        : 'border-cyan-300/55 bg-[#0b1219]/85 text-cyan-100 hover:border-cyan-200'
                }`}
              >
                <Link2 className="h-3.5 w-3.5 text-cyan-300" />
                <span>
                  {hud.activeTetherPull
                    ? 'Tethering...'
                    : hud.magneticTetherCooldown > 0
                      ? `Tether (${hud.magneticTetherCooldown.toFixed(1)}s)`
                      : 'Magnetic Tether'}
                </span>
                <kbd className="rounded border border-white/20 px-1.5 py-0.5 font-mono-tabular text-[10px]">
                  G
                </kbd>
              </button>
            )}
          </div>
        )}

        {/* Desktop Click-to-look hint when pointer is unlocked */}
        {!touchActive && !hud.pointerLocked && !hud.outOfBounds && (
          <button
            type="button"
            onClick={onLockPointer}
            className="pointer-events-auto rounded-lg border border-white/15 px-3.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white cursor-pointer"
            style={{ backgroundColor: 'rgba(11, 18, 25, 0.8)' }}
          >
            Click scene or drag mouse to rotate camera · ESC to pause
          </button>
        )}

        {/* Desktop Compact Collapsible Bottom Controls Dock */}
        {!touchActive && (
          <div className="pointer-events-auto flex flex-col items-center">
            <button
              type="button"
              onClick={() => setControlsCollapsed((prev) => !prev)}
              className="flex h-7 items-center gap-1.5 rounded-t-lg border border-b-0 border-white/12 px-3 text-[11px] font-medium text-slate-300 transition-colors hover:text-white cursor-pointer"
              style={{ backgroundColor: 'rgba(11, 18, 25, 0.84)' }}
            >
              <span>{controlsCollapsed ? 'Show Controls' : 'Controls'}</span>
              {controlsCollapsed ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            {!controlsCollapsed && (
              <div
                className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 rounded-xl border border-white/12 px-4 py-2 text-xs text-slate-300"
                style={{ backgroundColor: 'rgba(11, 18, 25, 0.86)' }}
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
                    E
                  </kbd>
                  <span>Interact</span>
                </span>
                {hud.chronoUnlocked && (
                  <span className="flex items-center gap-1.5 whitespace-nowrap">
                    <kbd className="rounded border border-white/20 bg-white/8 px-1.5 py-0.5 font-mono-tabular text-[11px] text-slate-100">
                      R
                    </kbd>
                    <span>Chrono-Anchor</span>
                  </span>
                )}
                {hud.magneticArmUnlocked && (
                  <span className="flex items-center gap-1.5 whitespace-nowrap">
                    <kbd className="rounded border border-white/20 bg-white/8 px-1.5 py-0.5 font-mono-tabular text-[11px] text-slate-100">
                      F
                    </kbd>
                    <span>Magnetic Arm</span>
                  </span>
                )}
                {hud.energyPulseUnlocked && (
                  <span className="flex items-center gap-1.5 whitespace-nowrap">
                    <kbd className="rounded border border-white/20 bg-white/8 px-1.5 py-0.5 font-mono-tabular text-[11px] text-slate-100">
                      Q
                    </kbd>
                    <span>Energy Pulse</span>
                  </span>
                )}
                {hud.temporalScannerUnlocked && (
                  <span className="flex items-center gap-1.5 whitespace-nowrap">
                    <kbd className="rounded border border-white/20 bg-white/8 px-1.5 py-0.5 font-mono-tabular text-[11px] text-slate-100">
                      V
                    </kbd>
                    <span>Temporal Scanner</span>
                  </span>
                )}
                {hud.temporalAnchorUnlocked && (
                  <span className="flex items-center gap-1.5 whitespace-nowrap">
                    <kbd className="rounded border border-white/20 bg-white/8 px-1.5 py-0.5 font-mono-tabular text-[11px] text-slate-100">
                      T
                    </kbd>
                    <span>Temporal Anchor</span>
                  </span>
                )}
                {hud.magneticTetherUnlocked && (
                  <span className="flex items-center gap-1.5 whitespace-nowrap">
                    <kbd className="rounded border border-white/20 bg-white/8 px-1.5 py-0.5 font-mono-tabular text-[11px] text-slate-100">
                      G
                    </kbd>
                    <span>Magnetic Tether</span>
                  </span>
                )}
                <span className="flex items-center gap-1.5 whitespace-nowrap">
                  <kbd className="rounded border border-white/20 bg-white/8 px-1.5 py-0.5 font-mono-tabular text-[11px] text-slate-100">
                    ESC
                  </kbd>
                  <span>Pause</span>
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

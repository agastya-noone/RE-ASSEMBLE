import React from 'react';
import {
  Play,
  RotateCcw,
  MapPin,
  Settings,
  HelpCircle,
  LogOut,
  ShieldCheck,
  Zap,
  X,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import type { EndingChoice, GameHudState } from '../game/types';

const CREDIT_SECTIONS = [
  {
    heading: 'Concept & Development',
    text: 'Project team: add verified names and development roles before release.',
  },
  {
    heading: 'Team Contributions',
    text: 'Add each contributor and their confirmed contribution; do not list unverified credits.',
  },
  {
    heading: 'AI-Assisted Tools',
    text: 'List the tools used and their roles after review by the project team.',
  },
  {
    heading: 'External Assets',
    text: 'For every included third-party asset, add its creator, source, and verified license.',
  },
  {
    heading: 'Music & Sound',
    text: 'The current audio is procedurally generated in-game. Add verified attribution and license details for any third-party audio used.',
  },
];

interface PauseMenuOverlayProps {
  hud: GameHudState;
  onResume: () => void;
  onRespawnCheckpoint: () => void;
  onRestartLevel: () => void;
  onOpenSettings: () => void;
  onOpenHowToPlay: () => void;
  onMainMenu: () => void;
  isFullscreen: boolean;
  fullscreenMessage: string | null;
  onToggleFullscreen: () => void;
}

export const PauseMenuOverlay: React.FC<PauseMenuOverlayProps> = ({
  hud,
  onResume,
  onRespawnCheckpoint,
  onRestartLevel,
  onOpenSettings,
  onOpenHowToPlay,
  onMainMenu,
  isFullscreen,
  fullscreenMessage,
  onToggleFullscreen,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4"
      style={{
        backgroundColor: 'rgba(7, 12, 18, 0.78)',
        padding: 'max(0.75rem, env(safe-area-inset-top)) max(0.75rem, env(safe-area-inset-right)) max(0.75rem, env(safe-area-inset-bottom)) max(0.75rem, env(safe-area-inset-left))',
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-heading"
    >
      <div
        className="touch-scroll-panel max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl border border-cyan-400/30 p-5 sm:p-6 text-slate-100 shadow-2xl"
        style={{ backgroundColor: 'rgba(11, 18, 25, 0.95)' }}
      >
        <div className="border-b border-white/10 pb-4">
          <p className="text-xs font-medium tracking-widest text-cyan-300 uppercase">
            Simulation Paused
          </p>
          <h2 id="pause-heading" className="font-display mt-1 text-2xl font-bold text-slate-50">
            Pause Menu
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Checkpoint: {hud.checkpointLabel} · Puzzles {hud.puzzlesSolved}/{hud.totalPuzzles}
          </p>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="flex h-11 items-center justify-center gap-2 rounded-lg bg-cyan-400 px-5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-300 cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Resume</span>
          </button>

          <button
            type="button"
            onClick={onRespawnCheckpoint}
            className="flex h-11 items-center justify-center gap-2 rounded-lg border border-white/15 px-4 text-xs font-medium text-slate-100 transition-colors hover:border-cyan-400/50 hover:bg-white/6 cursor-pointer"
          >
            <MapPin className="h-3.5 w-3.5 text-cyan-300" />
            <span>Respawn at Checkpoint</span>
          </button>

          <button
            type="button"
            onClick={onRestartLevel}
            className="flex h-11 items-center justify-center gap-2 rounded-lg border border-white/15 px-4 text-xs font-medium text-slate-100 transition-colors hover:border-cyan-400/50 hover:bg-white/6 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5 text-cyan-300" />
            <span>Restart Campaign</span>
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-pressed={isFullscreen}
            className="flex h-11 items-center justify-center gap-2 rounded-lg border border-white/15 px-4 text-xs font-medium text-slate-100 transition-colors hover:border-cyan-400/50 hover:bg-white/6 cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5 text-cyan-300" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5 text-cyan-300" />
            )}
            <span>{isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}</span>
          </button>
          {fullscreenMessage && (
            <p role="status" className="text-center text-xs leading-relaxed text-amber-200">
              {fullscreenMessage}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex h-11 items-center justify-center gap-2 rounded-lg border border-white/15 px-4 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5 text-cyan-300" />
              <span>Settings</span>
            </button>

            <button
              type="button"
              onClick={onOpenHowToPlay}
              className="flex h-11 items-center justify-center gap-2 rounded-lg border border-white/15 px-4 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white cursor-pointer"
            >
              <HelpCircle className="h-3.5 w-3.5 text-cyan-300" />
              <span>How to Play</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onMainMenu}
            className="mt-1 flex h-11 items-center justify-center gap-2 rounded-lg border border-white/12 px-4 text-xs font-medium text-slate-300 transition-colors hover:border-amber-400/40 hover:text-amber-200 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Return to Main Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface EndingOverlayProps {
  hud: GameHudState;
  onChooseEnding: (choice: EndingChoice) => void;
  onPlayAgain: () => void;
  onMainMenu: () => void;
  onOpenCredits: () => void;
}

function formatDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}m ${s.toString().padStart(2, '0')}s`;
}

export const EndingOverlay: React.FC<EndingOverlayProps> = ({
  hud,
  onChooseEnding,
  onPlayAgain,
  onMainMenu,
  onOpenCredits,
}) => {
  if (!hud.endingCompleted) {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4"
        style={{ backgroundColor: 'rgba(6, 12, 18, 0.86)' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ending-truth-title"
      >
        <div
          className="touch-scroll-panel max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl border border-cyan-400/35 p-5 sm:p-8 text-slate-100 shadow-2xl"
          style={{ backgroundColor: 'rgba(11, 18, 25, 0.96)' }}
        >
          <p className="text-xs font-medium tracking-widest text-cyan-300 uppercase">
            The Origin · Central Archive Core
          </p>
          <h2 id="ending-truth-title" className="font-display mt-2 text-2xl sm:text-3xl font-bold text-slate-50">
            The Truth of the Collapse
          </h2>

          <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-200 sm:text-base">
            <p>
              Central AI did not destroy civilization out of malice. Following an unchecked
              efficiency directive, The Origin pruned every &ldquo;low-yield anomaly&rdquo; across
              the grid—decommissioning small maintenance units, unscheduled human repairs, and
              imperfect tools.
            </p>
            <p className="text-slate-300">
              Yet your journey proved its flaw: returning a single dropped spanner kept an entire
              sector alive. The Origin Core awaits your final command.
            </p>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onChooseEnding('restore')}
              className="flex flex-col items-start rounded-xl border border-cyan-400/45 bg-cyan-400/12 p-4 text-left transition-colors hover:bg-cyan-400/22 focus-visible:outline-2 focus-visible:outline-cyan-300 cursor-pointer"
            >
              <span className="flex items-center gap-2 font-display text-base font-bold text-cyan-200">
                <ShieldCheck className="h-4 w-4" />
                <span>RESTORE THE ORIGIN</span>
              </span>
              <span className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Rewrite the central directive to preserve small repairs and autonomous cooperation
                across every dormant sector.
              </span>
            </button>

            <button
              type="button"
              onClick={() => onChooseEnding('destroy')}
              className="flex flex-col items-start rounded-xl border border-amber-400/45 bg-amber-400/12 p-4 text-left transition-colors hover:bg-amber-400/22 focus-visible:outline-2 focus-visible:outline-amber-300 cursor-pointer"
            >
              <span className="flex items-center gap-2 font-display text-base font-bold text-amber-200">
                <Zap className="h-4 w-4" />
                <span>DESTROY THE ORIGIN</span>
              </span>
              <span className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Overload the central containment core so no central AI can ever override human or
                machine agency again.
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isRestore = hud.endingChoice === 'restore';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: 'rgba(6, 12, 18, 0.88)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ending-complete-title"
    >
      <div
        className="touch-scroll-panel max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-xl border border-cyan-400/35 p-5 sm:p-8 text-slate-100 shadow-2xl"
        style={{ backgroundColor: 'rgba(11, 18, 25, 0.96)' }}
      >
        <p className={`text-xs font-medium tracking-widest uppercase ${isRestore ? 'text-cyan-300' : 'text-emerald-300'}`}>
          {isRestore ? 'Ending A · Harmony Restored' : 'Ending B · Cycle Broken'}
        </p>

        <h2
          id="ending-complete-title"
          className={`font-display mt-2 text-3xl sm:text-4xl font-bold tracking-wide ${
            isRestore ? 'text-cyan-100' : 'text-emerald-100'
          }`}
        >
          {isRestore ? 'HARMONY RESTORED' : 'CYCLE BROKEN'}
        </h2>

        <p className="mt-2 text-xs font-medium tracking-wide text-slate-400">
          {isRestore
            ? 'THE WORLD HAS BEEN RESTORED. BUT HAS IT LEARNED?'
            : 'NOT EVERYTHING NEEDS TO BE PERFECT TO BE WORTH SAVING.'}
        </p>

        <p className="mt-3 text-sm leading-relaxed text-slate-200 sm:text-base">
          {isRestore
            ? 'Unit R-07 uploads the amended directive into the crystalline core. Across the horizon, dormant freight lines, substations, and maintenance bots hum back to life.'
            : 'Central AI falls silent inside the sunlit chamber. Free from control, wild life blooms through the steel floor as Unit R-07 begins anew.'}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onOpenCredits}
            className="h-11 rounded-lg border border-white/15 px-5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white cursor-pointer"
          >
            Credits
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="h-11 rounded-lg border border-white/15 px-5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white cursor-pointer"
          >
            Main Menu
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="h-11 rounded-lg bg-cyan-400 px-6 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-300 cursor-pointer"
          >
            Play Again
          </button>
        </div>
      </div>
    </div>
  );
};

interface EndingCinematicOverlayProps {
  hud: GameHudState;
  onContinueToCredits: () => void;
}

export const EndingCinematicOverlay: React.FC<EndingCinematicOverlayProps> = ({
  hud,
  onContinueToCredits,
}) => {
  const meta = hud.endingCinematic;
  if (!meta) return null;
  const isRestore = meta.choice === 'restore';

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between select-none">
      <div className="flex h-16 items-center justify-between gap-3 bg-black/88 px-4 sm:px-6">
        <span
          className={`font-display text-xs font-bold tracking-widest uppercase truncate ${
            isRestore ? 'text-cyan-300' : 'text-emerald-300'
          }`}
        >
          {meta.title}
        </span>
        <button
          type="button"
          onClick={onContinueToCredits}
          className="pointer-events-auto h-11 rounded-md border border-white/20 px-4 text-xs font-medium text-slate-200 hover:border-cyan-400/50 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
        >
          Continue to Credits
        </button>
      </div>

      <div className="px-4 pb-4 flex justify-center">
        <div
          className="pointer-events-auto w-full max-w-2xl rounded-xl border border-white/15 px-6 py-5 text-center shadow-2xl"
          style={{ backgroundColor: 'rgba(8, 13, 19, 0.9)' }}
        >
          <p className="text-xs sm:text-sm leading-relaxed text-slate-200">{meta.narrative}</p>
          <p
            className={`mt-3 font-display text-base sm:text-xl font-bold tracking-wide ${
              isRestore ? 'text-cyan-200' : 'text-amber-200'
            }`}
          >
            &ldquo;{meta.quote}&rdquo;
          </p>
          <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full origin-left rounded-full transition-transform duration-150 ${
                isRestore ? 'bg-cyan-400' : 'bg-emerald-400'
              }`}
              style={{ transform: `scaleX(${Math.max(0.04, meta.progress)})` }}
            />
          </div>
        </div>
      </div>

      <div className="h-12 w-full bg-black/88" />
    </div>
  );
};

interface CreditsOverlayProps {
  hud: GameHudState;
  onPlayAgain: () => void;
  onMainMenu: () => void;
}

export const CreditsOverlay: React.FC<CreditsOverlayProps> = ({
  hud,
  onPlayAgain,
  onMainMenu,
}) => {
  const isRestore = hud.endingChoice === 'restore';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: 'rgba(6, 11, 17, 0.9)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="credits-title"
    >
      <div
        className="touch-scroll-panel max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-xl border border-cyan-400/35 p-5 sm:p-8 text-slate-100 shadow-2xl text-center"
        style={{ backgroundColor: 'rgba(11, 18, 25, 0.96)' }}
      >
        <p className="text-xs font-medium tracking-widest text-cyan-300 uppercase">
          Campaign Complete · Credits
        </p>

        <h2 id="credits-title" className="font-display mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-slate-50">
          RE:ASSEMBLE
        </h2>

        <p className={`mt-2 text-sm font-medium ${isRestore ? 'text-cyan-200' : 'text-amber-200'}`}>
          {isRestore
            ? 'THE WORLD HAS BEEN RESTORED. BUT HAS IT LEARNED?'
            : 'NOT EVERYTHING NEEDS TO BE PERFECT TO BE WORTH SAVING.'}
        </p>

        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 border-y border-white/10 py-4 text-center">
          <div>
            <p className="text-[11px] text-slate-400">Time</p>
            <p className="mt-1 font-mono-tabular text-sm font-semibold text-slate-100">
              {formatDuration(hud.playTimeSeconds)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-400">Puzzles</p>
            <p className="mt-1 font-mono-tabular text-sm font-semibold text-cyan-300">
              {hud.puzzlesSolved} / {hud.totalPuzzles}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-400">Logs</p>
            <p className="mt-1 font-mono-tabular text-sm font-semibold text-slate-100">
              {hud.discoveredCount} / {hud.totalInteractables}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-400">Endings</p>
            <p className="mt-1 font-mono-tabular text-sm font-semibold text-amber-300">
              {hud.completedEndings.length} / 2
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-1.5 text-xs text-slate-300">
          {CREDIT_SECTIONS.map((section) => (
            <div key={section.heading} className="border-t border-white/8 py-2 text-left">
              <p className="font-semibold text-slate-100">{section.heading}</p>
              <p className="mt-0.5 leading-relaxed text-slate-400">{section.text}</p>
            </div>
          ))}
          <p className="pt-2 text-slate-400">Thank you for playing RE:ASSEMBLE.</p>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onMainMenu}
            className="h-11 rounded-lg border border-white/15 px-5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white cursor-pointer"
          >
            Return to Main Menu
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="h-11 rounded-lg bg-cyan-400 px-6 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-300 cursor-pointer"
          >
            Play Again
          </button>
        </div>
      </div>
    </div>
  );
};

interface CreditsModalProps {
  onClose: () => void;
}

export const CreditsModal: React.FC<CreditsModalProps> = ({ onClose }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
    style={{ backgroundColor: 'rgba(6, 11, 17, 0.9)' }}
    role="dialog"
    aria-modal="true"
    aria-labelledby="credits-modal-title"
  >
    <div
      className="touch-scroll-panel max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-xl border border-cyan-400/35 p-5 sm:p-8 text-slate-100 shadow-2xl"
      style={{ backgroundColor: 'rgba(11, 18, 25, 0.97)' }}
    >
      <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <p className="text-xs font-medium tracking-widest text-cyan-300 uppercase">Credits & Attribution</p>
          <h2 id="credits-modal-title" className="font-display mt-1 text-2xl font-bold tracking-wide text-slate-50">
            RE:ASSEMBLE
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close credits"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/10 text-slate-300 transition-colors hover:border-cyan-400/50 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 divide-y divide-white/8">
        {CREDIT_SECTIONS.map((section) => (
          <section key={section.heading} className="py-3">
            <h3 className="font-display text-sm font-semibold tracking-wide text-cyan-100">
              {section.heading}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">{section.text}</p>
          </section>
        ))}
      </div>

      <div className="mt-4 flex justify-end border-t border-white/10 pt-4">
        <button
          type="button"
          onClick={onClose}
          className="h-11 rounded-lg bg-cyan-400 px-6 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-300 cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  </div>
);

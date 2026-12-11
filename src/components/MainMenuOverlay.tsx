import React from 'react';
import { AlertTriangle, Play, RotateCcw, HelpCircle, Settings } from 'lucide-react';
import type { GameHudState } from '../game/types';

interface MainMenuOverlayProps {
  hud: GameHudState;
  onNewGame: () => void;
  onContinue: () => void;
  onOpenHowToPlay: () => void;
  onOpenSettings: () => void;
}

export const MainMenuOverlay: React.FC<MainMenuOverlayProps> = ({
  hud,
  onNewGame,
  onContinue,
  onOpenHowToPlay,
  onOpenSettings,
}) => {
  return (
    <div
      className="touch-scroll-panel fixed inset-0 z-20 flex items-center overflow-y-auto bg-gradient-to-r from-[#091119]/92 via-[#0b151f]/75 to-transparent px-5 py-8 sm:px-14 lg:px-24"
      style={{
        paddingTop: 'max(2rem, env(safe-area-inset-top))',
        paddingBottom: 'max(2rem, env(safe-area-inset-bottom))',
      }}
    >
      <div className="my-auto w-full max-w-xl">
        <p className="text-xs font-medium tracking-widest text-cyan-300 uppercase">
          3D Third-Person Sci-Fi Adventure
        </p>

        <h1 className="font-display mt-3 text-4xl font-bold tracking-wider text-slate-50 sm:text-6xl">
          RE:ASSEMBLE
        </h1>

        <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300 sm:text-base">
          Awaken in a silent automated world. Mend forgotten moments in time, restore power to the
          sector, and uncover why The Origin shut everything down.
        </p>

        {hud.webglError && (
          <div
            role="alert"
            className="mt-5 flex max-w-md items-start gap-2.5 rounded-lg border border-amber-400/50 bg-amber-950/75 px-4 py-3 text-xs leading-relaxed text-amber-100"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <span>{hud.webglError}</span>
          </div>
        )}

        <div className="mt-8 flex flex-col gap-3 sm:max-w-sm">
          {hud.hasSaveData ? (
            <>
              <button
                type="button"
                onClick={onContinue}
                className="flex h-12 items-center justify-between rounded-lg bg-cyan-400 px-5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Play className="h-4 w-4 fill-current" />
                  <span>Continue Journey</span>
                </span>
                {hud.saveCheckpointLabel && (
                  <span className="text-xs font-medium text-slate-800 truncate max-w-44">
                    {hud.saveCheckpointLabel}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={onNewGame}
                className="flex h-11 items-center gap-2.5 rounded-lg border border-white/18 px-5 text-sm font-medium text-slate-100 transition-colors hover:border-cyan-400/60 hover:bg-white/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 cursor-pointer"
                style={{ backgroundColor: 'rgba(13, 21, 30, 0.78)' }}
              >
                <RotateCcw className="h-4 w-4 text-cyan-300" />
                <span>New Game</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onNewGame}
              className="flex h-12 items-center justify-center gap-2.5 rounded-lg bg-cyan-400 px-6 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>New Game</span>
            </button>
          )}

          <div className="mt-1 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onOpenHowToPlay}
              className="flex h-11 items-center justify-center gap-2 rounded-lg border border-white/15 px-4 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: 'rgba(13, 21, 30, 0.78)' }}
            >
              <HelpCircle className="h-4 w-4 text-cyan-300" />
              <span>How to Play</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="flex h-11 items-center justify-center gap-2 rounded-lg border border-white/15 px-4 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: 'rgba(13, 21, 30, 0.78)' }}
            >
              <Settings className="h-4 w-4 text-cyan-300" />
              <span>Settings</span>
            </button>
          </div>
        </div>

        <p className="mt-8 text-xs text-slate-400">
          Touch controls &amp; keyboard/mouse supported · Saves automatically at checkpoints
        </p>
      </div>
    </div>
  );
};

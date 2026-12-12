import React from 'react';
import {
  AlertTriangle,
  Play,
  RotateCcw,
  HelpCircle,
  Settings,
  FileText,
  Maximize2,
  Minimize2,
  Download,
} from 'lucide-react';
import type { GameHudState } from '../game/types';

interface MainMenuOverlayProps {
  hud: GameHudState;
  onUserInteraction: () => void;
  isFullscreen: boolean;
  fullscreenSupported: boolean;
  fullscreenMessage: string | null;
  onToggleFullscreen: () => void;
  onNewGame: () => void;
  onContinue: () => void;
  onOpenHowToPlay: () => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
  isInstalled: boolean;
  canInstall: boolean;
  installMessage: string | null;
  onInstall: () => void;
}

export const MainMenuOverlay: React.FC<MainMenuOverlayProps> = ({
  hud,
  onUserInteraction,
  isFullscreen,
  fullscreenSupported,
  fullscreenMessage,
  onToggleFullscreen,
  onNewGame,
  onContinue,
  onOpenHowToPlay,
  onOpenSettings,
  onOpenCredits,
  isInstalled,
  canInstall,
  installMessage,
  onInstall,
}) => {
  return (
    <div
      onPointerDown={onUserInteraction}
      className="main-menu-overlay touch-scroll-panel fixed inset-0 z-20 flex items-center overflow-y-auto bg-gradient-to-r from-[#091119]/92 via-[#0b151f]/75 to-transparent px-5 py-8 sm:px-14 lg:px-24"
      style={{
        paddingTop: 'max(2rem, env(safe-area-inset-top))',
        paddingBottom: 'max(2rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1.25rem, env(safe-area-inset-left))',
        paddingRight: 'max(1.25rem, env(safe-area-inset-right))',
      }}
    >
      <div className="main-menu-content relative my-auto w-full max-w-xl">
        <p className="flex items-center gap-2 text-[10px] font-semibold tracking-[0.24em] text-cyan-300 uppercase sm:text-xs">
          <span className="h-px w-8 bg-cyan-300/70" aria-hidden="true" />
          A Science-Fiction Adventure
        </p>

        <h1 className="main-menu-title font-display mt-3 text-4xl font-bold tracking-[0.12em] text-slate-50 sm:text-6xl">
          RE:ASSEMBLE
        </h1>

        <div className="mt-4 h-px w-32 bg-gradient-to-r from-cyan-300/80 to-transparent" aria-hidden="true" />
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
                className="flex min-h-12 items-center justify-between gap-2 rounded-lg bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 cursor-pointer sm:px-5"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Play className="h-4 w-4 fill-current" />
                  <span className="whitespace-nowrap">Continue Journey</span>
                </span>
                {hud.saveCheckpointLabel && (
                  <span className="max-w-20 truncate text-xs font-medium text-slate-800 sm:max-w-44">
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

          {canInstall && !isInstalled && (
            <button
              type="button"
              onClick={onInstall}
              className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-cyan-300/50 bg-cyan-950/50 px-5 py-2 text-sm font-semibold text-cyan-100 transition-colors hover:border-cyan-200 hover:bg-cyan-900/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Install RE:ASSEMBLE</span>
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

            <button
              type="button"
              onClick={onOpenCredits}
              className="flex h-11 items-center justify-center gap-2 rounded-lg border border-white/15 px-4 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: 'rgba(13, 21, 30, 0.78)' }}
            >
              <FileText className="h-4 w-4 text-cyan-300" />
              <span>Credits</span>
            </button>

            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              aria-pressed={isFullscreen}
              className="flex h-11 items-center justify-center gap-2 rounded-lg border border-white/15 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: 'rgba(13, 21, 30, 0.78)' }}
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4 text-cyan-300" />
              ) : (
                <Maximize2 className="h-4 w-4 text-cyan-300" />
              )}
              <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
            </button>
          </div>
        </div>

        {fullscreenMessage && (
          <p role="status" className="mt-4 max-w-md text-xs leading-relaxed text-amber-200">
            {fullscreenMessage}
          </p>
        )}
        {!fullscreenSupported && (
          <p className="mt-3 max-w-md text-xs leading-relaxed text-slate-400">
            In-page fullscreen is not available in this browser.
          </p>
        )}

        {isInstalled && (
          <p className="mt-3 max-w-md text-xs font-medium text-cyan-200">
            RE:ASSEMBLE is installed on this device.
          </p>
        )}

        {installMessage && (
          <p role="status" className="mt-3 max-w-md text-xs leading-relaxed text-amber-200">
            {installMessage}
          </p>
        )}

        {!isInstalled && !canInstall && (
          <p className="mt-3 max-w-md text-xs leading-relaxed text-slate-400">
            {hud.touchDeviceDetected ? (
              <>
                Install from your browser menu for an app-like launch: Chrome on Android: menu →{' '}
                <span className="text-slate-200">Install app</span> or{' '}
                <span className="text-slate-200">Add to Home screen</span>; Safari on iPhone: Share →{' '}
                <span className="text-slate-200">Add to Home Screen</span>.
              </>
            ) : (
              <>If your browser supports installation, choose Install or Add to Home screen from its menu.</>
            )}
          </p>
        )}

        <p className="mt-8 text-xs text-slate-400">
          Touch controls &amp; keyboard/mouse supported · Progress saves at checkpoints
        </p>
      </div>
    </div>
  );
};

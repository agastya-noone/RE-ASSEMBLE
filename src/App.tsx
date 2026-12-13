import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { AreaDiscoveryOverlay } from './components/AreaDiscoveryOverlay';
import { CreditsOverlay } from './components/CreditsOverlay';
import { IntroVideoOverlay } from './components/IntroVideoOverlay';
import { LandscapePrompt } from './components/LandscapePrompt';
import { LoadingOverlay } from './components/LoadingOverlay';
import { MainMenuOverlay } from './components/MainMenuOverlay';
import {
  CampaignCompleteOverlay,
  EndingCinematicOverlay,
  EndingOverlay,
  PauseMenuOverlay,
} from './components/PauseAndEndingOverlays';
import { HowToPlayModal, SettingsModal } from './components/SettingsAndHelpModals';
import { MobileTouchControls } from './components/MobileTouchControls';
import { StartupSplashOverlay } from './components/StartupSplashOverlay';
import { StoryIntroOverlay } from './components/StoryIntroOverlay';
import { WorldMapOverlay } from './components/WorldMapOverlay';
import { GameEngine } from './game/GameEngine';
import { DEFAULT_SETTINGS } from './game/storage';
import type { EndingChoice, GameHudState, GameSettings } from './game/types';
import { isInstalledApp, registerServiceWorker } from './pwa';
import type { InstallPromptEvent } from './pwa';

const INITIAL_HUD_STATE: GameHudState = {
  phase: 'menu',
  previousActivePhase: 'tutorial',
  hasSaveData: false,
  saveCheckpointLabel: null,
  loading: {
    progress: 0,
    assetsCompleted: 0,
    assetsTotal: 0,
    message: 'Restoring memory...',
    ready: false,
  },
  intro: {
    speaker: 'System Archive',
    heading: 'Awakening in Silence',
    body: '',
    index: 0,
    total: 3,
  },
  tutorial: null,
  levelId: 'level1',
  levelLabel: 'Level 1 · The Awakening',
  areaDiscovery: null,
  cinematic: null,
  timeState: 'present',
  chronoCooldown: 0,
  chronoUnlocked: false,
  magneticArmUnlocked: false,
  energyPulseUnlocked: false,
  energyPulseCooldown: 0,
  temporalScannerUnlocked: false,
  temporalScannerCooldown: 0,
  temporalAnchorUnlocked: false,
  temporalAnchorCooldown: 0,
  activeTemporalAnchor: null,
  magneticTetherUnlocked: false,
  magneticTetherCooldown: 0,
  nearbyTetherTarget: null,
  activeTetherPull: false,
  carryingMagnetObject: null,
  nearbyMagnetTarget: null,
  checkpoint: 'awakening',
  checkpointLabel: 'Level 1 · The Awakening',
  checkpointNotice: null,
  objectiveTitle: 'Awakening Pad',
  objectiveDetail: 'Explore the forgotten world.',
  objectiveDirectionDegrees: null,
  puzzlesSolved: 0,
  totalPuzzles: 27,
  pointerLocked: false,
  hasInteractedOnce: false,
  outOfBounds: false,
  nearbyInteractable: null,
  activeLog: null,
  activeScanInspection: null,
  discoveredCount: 0,
  totalInteractables: 20,
  endingChoice: null,
  endingCompleted: false,
  endingCinematic: null,
  completedEndings: [],
  playTimeSeconds: 0,
  settings: { ...DEFAULT_SETTINGS },
  soundEnabled: true,
  vibrationSupported: typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function',
  touchDeviceDetected:
    typeof window !== 'undefined' &&
    ('ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia?.('(pointer: coarse)').matches ||
      window.innerWidth < 768 ||
      (window.innerWidth <= 960 && window.innerHeight <= 520)),
  webglError: null,
  mapOpen: false,
  map: null,
};

function isTouchDevice(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia?.('(pointer: coarse)').matches === true)
  );
}

function isMobilePortrait(): boolean {
  if (!isTouchDevice()) return false;
  return window.matchMedia?.('(orientation: portrait)').matches ?? window.innerHeight > window.innerWidth;
}

export default function App() {
  const appShellRef = useRef<HTMLElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<GameHudState>(INITIAL_HUD_STATE);
  const [modal, setModal] = useState<'none' | 'settings' | 'howtoplay' | 'credits'>('none');
  const [showStartupSplash, setShowStartupSplash] = useState(true);
  const [startupEngineReady, setStartupEngineReady] = useState(false);
  const [showStartupIntro, setShowStartupIntro] = useState(true);
  const [mobilePortrait, setMobilePortrait] = useState(isMobilePortrait);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenSupported, setFullscreenSupported] = useState(false);
  const [fullscreenMessage, setFullscreenMessage] = useState<string | null>(null);
  const [isInstalled, setIsInstalled] = useState(isInstalledApp);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installMessage, setInstallMessage] = useState<string | null>(null);
  const [waitingServiceWorker, setWaitingServiceWorker] = useState<ServiceWorker | null>(null);
  const updateRequestedRef = useRef(false);

  const initEngine = useCallback((): GameEngine | null => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return null;
    if (engineRef.current) return engineRef.current;

    try {
      const engine = new GameEngine(mountEl, (nextState) => {
        setHud(nextState);
      });
      engineRef.current = engine;
      return engine;
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      console.error('[RE:ASSEMBLE] Unable to initialize 3D engine:', err);
      setHud((prev) => ({
        ...prev,
        webglError:
          detail ||
          'Unable to initialize the 3D WebGL viewport in this browser. Enable WebGL / hardware acceleration and reload.',
      }));
      return null;
    }
  }, []);

  useEffect(() => {
    const engine = initEngine();
    setStartupEngineReady(true);
    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
  }, [initEngine]);

  useEffect(() => registerServiceWorker(setWaitingServiceWorker), []);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const handleControllerChange = () => {
      if (updateRequestedRef.current) window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
    return () => navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
  }, []);

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      if (isInstalledApp()) return;
      event.preventDefault();
      setInstallMessage(null);
      setInstallPrompt(event as InstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      setInstallMessage(null);
    };
    const displayModeQueries = [
      window.matchMedia('(display-mode: standalone)'),
      window.matchMedia('(display-mode: fullscreen)'),
    ];
    const handleDisplayModeChange = () => {
      if (isInstalledApp()) handleAppInstalled();
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    displayModeQueries.forEach((query) => query.addEventListener('change', handleDisplayModeChange));
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      displayModeQueries.forEach((query) => query.removeEventListener('change', handleDisplayModeChange));
    };
  }, []);

  useEffect(() => {
    const updateFullscreenState = () => {
      setIsFullscreen(document.fullscreenElement === appShellRef.current);
      setFullscreenSupported(
        Boolean(document.fullscreenEnabled && appShellRef.current?.requestFullscreen)
      );
      setFullscreenMessage(null);
    };
    const handleFullscreenError = () => {
      setFullscreenMessage('Fullscreen could not be opened. Try Chrome’s Add to Home screen option.');
    };

    updateFullscreenState();
    document.addEventListener('fullscreenchange', updateFullscreenState);
    document.addEventListener('fullscreenerror', handleFullscreenError);
    return () => {
      document.removeEventListener('fullscreenchange', updateFullscreenState);
      document.removeEventListener('fullscreenerror', handleFullscreenError);
    };
  }, []);

  useEffect(() => {
    const updateOrientation = () => setMobilePortrait(isMobilePortrait());
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    window.visualViewport?.addEventListener('resize', updateOrientation);
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
      window.visualViewport?.removeEventListener('resize', updateOrientation);
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setMobilePortraitBlocked(mobilePortrait);
  }, [mobilePortrait]);

  useEffect(() => {
    if (modal === 'none') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.stopImmediatePropagation();
        e.preventDefault();
        setModal('none');
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [modal]);

  // Handlers
  const handleNewGame = useCallback(() => {
    setModal('none');
    const engine = engineRef.current ?? initEngine();
    if (!engine) return;
    try {
      engine.startNewGame();
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      console.error('[RE:ASSEMBLE] Failed to start new game:', err);
      setHud((prev) => ({
        ...prev,
        webglError: `Unable to start game: ${detail}`,
      }));
    }
  }, [initEngine]);

  const handleMenuInteraction = useCallback(() => {
    engineRef.current?.unlockAudio();
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }

      const shell = appShellRef.current;
      if (!document.fullscreenEnabled || !shell?.requestFullscreen) {
        setFullscreenMessage('In-page fullscreen is not supported by this browser.');
        return;
      }

      await shell.requestFullscreen();
    } catch {
      setFullscreenMessage('Fullscreen could not be opened. Try Chrome’s Add to Home screen option.');
    }
  }, []);

  const handleInstall = useCallback(async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallPrompt(null);
      setInstallMessage(null);
      if (choice.outcome === 'accepted') setIsInstalled(true);
    } catch (error) {
      console.error('[RE:ASSEMBLE] Installation prompt failed:', error);
      setInstallMessage('The installation prompt could not be opened. Use your browser menu to install the game.');
      setInstallPrompt(null);
    }
  }, [installPrompt]);

  const handleApplyUpdate = useCallback(() => {
    if (!waitingServiceWorker) return;
    updateRequestedRef.current = true;
    waitingServiceWorker.postMessage({ type: 'SKIP_WAITING' });
  }, [waitingServiceWorker]);

  const handleAttachIntroVideo = useCallback((video: HTMLVideoElement) => {
    engineRef.current?.attachIntroVideo(video);
  }, []);

  const handleDetachIntroVideo = useCallback((video: HTMLVideoElement) => {
    engineRef.current?.detachIntroVideo(video);
  }, []);

  const handleFinishStartupIntro = useCallback(() => {
    engineRef.current?.completeStartupIntro();
  }, []);

  const handleFinishStartupSplash = useCallback(() => {
    setShowStartupSplash(false);
  }, []);

  const handleDismissStartupIntro = useCallback(() => {
    setShowStartupIntro(false);
  }, []);

  const handleContinue = useCallback(() => {
    setModal('none');
    const engine = engineRef.current ?? initEngine();
    if (!engine) return;
    try {
      engine.continueSavedGame();
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      console.error('[RE:ASSEMBLE] Failed to continue saved game:', err);
      setHud((prev) => ({
        ...prev,
        webglError: `Unable to resume saved game: ${detail}`,
      }));
    }
  }, [initEngine]);

  const handleSkipIntro = useCallback(() => {
    engineRef.current?.skipIntro();
  }, []);

  const handleNextIntro = useCallback(() => {
    engineRef.current?.nextIntroSlide();
  }, []);

  const handleSkipTutorial = useCallback(() => {
    engineRef.current?.skipTutorial();
  }, []);

  const handlePreviousTutorial = useCallback(() => {
    engineRef.current?.previousTutorialStep();
  }, []);

  const handleNextTutorial = useCallback(() => {
    engineRef.current?.nextTutorialStep();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);

  const handleToggleMap = useCallback(() => {
    engineRef.current?.toggleMap();
  }, []);

  const handleCloseMap = useCallback(() => {
    engineRef.current?.closeMap();
  }, []);

  const handleResume = useCallback(() => {
    setModal('none');
    engineRef.current?.resumeGame();
  }, []);

  const handleRespawnCheckpoint = useCallback(() => {
    setModal('none');
    engineRef.current?.respawnAtCheckpoint();
  }, []);

  const handleRestartLevel = useCallback(() => {
    setModal('none');
    engineRef.current?.restartLevel();
  }, []);

  const handleMainMenu = useCallback(() => {
    setModal('none');
    engineRef.current?.returnToMainMenu();
  }, []);

  const handleToggleSound = useCallback(() => {
    engineRef.current?.toggleSound();
  }, []);

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    engineRef.current?.applySettings(next);
  }, []);

  const handleClearSave = useCallback(() => {
    engineRef.current?.clearSavedProgress();
  }, []);

  const handleDismissLog = useCallback(() => {
    engineRef.current?.dismissLog();
  }, []);

  const handleLockPointer = useCallback(() => {
    engineRef.current?.requestPointerLock();
  }, []);

  const handleActivateChrono = useCallback(() => {
    engineRef.current?.activateChronoAnchor();
  }, []);

  const handleTriggerMagnet = useCallback(() => {
    engineRef.current?.triggerMagneticArm();
  }, []);

  const handleActivatePulse = useCallback(() => {
    engineRef.current?.activateEnergyPulse();
  }, []);

  const handleActivateScanner = useCallback(() => {
    engineRef.current?.activateTemporalScanner();
  }, []);

  const handleActivateAnchor = useCallback(() => {
    engineRef.current?.activateTemporalAnchor();
  }, []);

  const handleActivateTether = useCallback(() => {
    engineRef.current?.activateMagneticTether();
  }, []);

  const handleDismissScanInspection = useCallback(() => {
    engineRef.current?.dismissScanInspection();
  }, []);

  const handleChooseEnding = useCallback((choice: EndingChoice) => {
    engineRef.current?.chooseEnding(choice);
  }, []);

  const handleFinishEndingCinematic = useCallback(() => {
    engineRef.current?.finishEndingCinematic();
  }, []);

  const handleSkipCinematic = useCallback(() => {
    engineRef.current?.skipCinematicShot();
  }, []);

  const handleTouchMove = useCallback((right: number, forward: number) => {
    engineRef.current?.setTouchMove(right, forward);
  }, []);

  const handleJump = useCallback(() => {
    engineRef.current?.triggerJump();
  }, []);

  const handleTouchInteract = useCallback(() => {
    engineRef.current?.triggerTouchInteract();
  }, []);

  const showGameplayHud = hud.phase === 'tutorial' || hud.phase === 'gameplay';
  const touchActive =
    hud.settings.touchControls === 'on' ||
    (hud.settings.touchControls === 'auto' && hud.touchDeviceDetected);

  return (
    <main ref={appShellRef} className="app-shell bg-[#101820]">
      {/* Dedicated WebGL mount container isolated from React HUD overlays */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="RE:ASSEMBLE 3D Game Viewport"
      />

      {hud.phase === 'menu' && (
        <MainMenuOverlay
          hud={hud}
          onUserInteraction={handleMenuInteraction}
          isFullscreen={isFullscreen}
          fullscreenSupported={fullscreenSupported}
          fullscreenMessage={fullscreenMessage}
          onToggleFullscreen={handleToggleFullscreen}
          onNewGame={handleNewGame}
          onContinue={handleContinue}
          onOpenHowToPlay={() => setModal('howtoplay')}
          onOpenSettings={() => setModal('settings')}
          onOpenCredits={() => setModal('credits')}
          isInstalled={isInstalled}
          canInstall={Boolean(installPrompt)}
          installMessage={installMessage}
          onInstall={handleInstall}
        />
      )}

      {!showStartupSplash && showStartupIntro && (
        <IntroVideoOverlay
          onAttachVideo={handleAttachIntroVideo}
          onDetachVideo={handleDetachIntroVideo}
          onUserInteraction={handleMenuInteraction}
          onIntroFinished={handleFinishStartupIntro}
          onDismiss={handleDismissStartupIntro}
        />
      )}

      {hud.phase === 'loading' && <LoadingOverlay loading={hud.loading} />}

      {hud.phase === 'intro' && (
        <StoryIntroOverlay
          intro={hud.intro}
          onNext={handleNextIntro}
          onSkip={handleSkipIntro}
        />
      )}

      {showGameplayHud && (
        <GameHud
          hud={hud}
          touchActive={touchActive}
          onRespawnCheckpoint={handleRespawnCheckpoint}
          onToggleSound={handleToggleSound}
          onPause={handlePause}
          onDismissLog={handleDismissLog}
          onLockPointer={handleLockPointer}
          onActivateChrono={handleActivateChrono}
          onTriggerMagnet={handleTriggerMagnet}
          onActivatePulse={handleActivatePulse}
          onActivateScanner={handleActivateScanner}
          onActivateAnchor={handleActivateAnchor}
          onActivateTether={handleActivateTether}
          onDismissScanInspection={handleDismissScanInspection}
          onSkipTutorial={handleSkipTutorial}
          onPreviousTutorial={handlePreviousTutorial}
          onNextTutorial={handleNextTutorial}
          onSkipCinematic={handleSkipCinematic}
          onToggleMap={handleToggleMap}
        />
      )}

      {showGameplayHud && touchActive && !mobilePortrait && !hud.outOfBounds && !hud.cinematic?.active && !hud.mapOpen && (
        <MobileTouchControls
          hud={hud}
          onMoveStick={handleTouchMove}
          onJump={handleJump}
          onInteract={handleTouchInteract}
          onActivateChrono={handleActivateChrono}
          onTriggerMagnet={handleTriggerMagnet}
          onActivatePulse={handleActivatePulse}
          onActivateScanner={handleActivateScanner}
          onActivateAnchor={handleActivateAnchor}
          onActivateTether={handleActivateTether}
        />
      )}

      {showGameplayHud && hud.mapOpen && hud.map && (
        <WorldMapOverlay map={hud.map} onClose={handleCloseMap} />
      )}

      {hud.phase === 'paused' && (
        <PauseMenuOverlay
          hud={hud}
          onResume={handleResume}
          onRespawnCheckpoint={handleRespawnCheckpoint}
          onRestartLevel={handleRestartLevel}
          onOpenSettings={() => setModal('settings')}
          onOpenHowToPlay={() => setModal('howtoplay')}
          onMainMenu={handleMainMenu}
          isFullscreen={isFullscreen}
          fullscreenMessage={fullscreenMessage}
          onToggleFullscreen={handleToggleFullscreen}
        />
      )}

      {hud.phase === 'ending' && (
        <EndingOverlay
          hud={hud}
          onChooseEnding={handleChooseEnding}
          onPlayAgain={handleNewGame}
          onMainMenu={handleMainMenu}
        />
      )}

      {hud.phase === 'ending_cinematic' && (
        <EndingCinematicOverlay
          hud={hud}
          onContinue={handleFinishEndingCinematic}
        />
      )}

      {hud.phase === 'campaign_complete' && (
        <CampaignCompleteOverlay
          hud={hud}
          onPlayAgain={handleNewGame}
          onMainMenu={handleMainMenu}
        />
      )}

      {modal === 'settings' && (
        <SettingsModal
          settings={hud.settings}
          vibrationSupported={hud.vibrationSupported}
          hasSaveData={hud.hasSaveData}
          onUpdateSettings={handleUpdateSettings}
          onClearSave={handleClearSave}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'howtoplay' && (
        <HowToPlayModal touchActive={touchActive} onClose={() => setModal('none')} />
      )}

      {modal === 'credits' && <CreditsOverlay onBackToMenu={() => setModal('none')} />}

      {hud.phase === 'gameplay' && hud.areaDiscovery && (
        <AreaDiscoveryOverlay discovery={hud.areaDiscovery} />
      )}

      {waitingServiceWorker && !hud.areaDiscovery && (
        <aside
          role="status"
          aria-live="polite"
          className="fixed z-[80] flex max-w-[calc(100vw-2rem)] flex-wrap items-center gap-3 rounded-xl border border-cyan-300/30 bg-slate-950/95 px-4 py-3 text-sm text-slate-100 shadow-2xl backdrop-blur"
          style={{
            right: 'max(1rem, env(safe-area-inset-right))',
            bottom: 'max(1rem, env(safe-area-inset-bottom))',
          }}
        >
          <span className="mr-auto">A RE:ASSEMBLE update is ready.</span>
          <button
            type="button"
            onClick={handleApplyUpdate}
            className="rounded-md bg-cyan-300 px-3 py-2 font-semibold text-slate-950 hover:bg-cyan-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200"
          >
            Reload to update
          </button>
          <button
            type="button"
            onClick={() => setWaitingServiceWorker(null)}
            className="rounded-md px-2 py-2 text-slate-300 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200"
          >
            Later
          </button>
        </aside>
      )}

      {mobilePortrait && <LandscapePrompt />}

      {showStartupSplash && (
        <StartupSplashOverlay
          ready={startupEngineReady}
          onComplete={handleFinishStartupSplash}
        />
      )}
    </main>
  );
}

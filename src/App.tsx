import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { GameEngine } from './game/GameEngine';
import type { GameHudState } from './game/types';

const INITIAL_HUD_STATE: GameHudState = {
  pointerLocked: false,
  hasInteractedOnce: false,
  outOfBounds: false,
  nearbyInteractable: null,
  activeLog: null,
  discoveredCount: 0,
  totalInteractables: 4,
  soundEnabled: true,
  webglError: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<GameHudState>(INITIAL_HUD_STATE);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    let engine: GameEngine | null = null;
    try {
      engine = new GameEngine(mountEl, (nextState) => {
        setHud(nextState);
      });
      engineRef.current = engine;
    } catch {
      setHud((prev) => ({
        ...prev,
        webglError: 'Unable to initialize 3D WebGL context in this browser.',
      }));
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleRestart = useCallback(() => {
    engineRef.current?.restartPlayer();
  }, []);

  const handleToggleSound = useCallback(() => {
    engineRef.current?.toggleSound();
  }, []);

  const handleDismissLog = useCallback(() => {
    engineRef.current?.dismissLog();
  }, []);

  const handleLockPointer = useCallback(() => {
    engineRef.current?.requestPointerLock();
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#101820]">
      {/* Dedicated WebGL mount container isolated from React HUD overlays */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="RE:ASSEMBLE 3D Game Viewport"
      />

      {/* Minimal HUD overlay */}
      <GameHud
        hud={hud}
        onRestart={handleRestart}
        onToggleSound={handleToggleSound}
        onDismissLog={handleDismissLog}
        onLockPointer={handleLockPointer}
      />
    </main>
  );
}

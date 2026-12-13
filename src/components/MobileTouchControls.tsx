import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Anchor, ArrowUp, Clock, Hand, Link2, Magnet, ScanEye, Zap } from 'lucide-react';
import type { GameHudState } from '../game/types';

interface MobileTouchControlsProps {
  hud: GameHudState;
  onMoveStick: (right: number, forward: number) => void;
  onJump: () => void;
  onInteract: () => void;
  onActivateChrono: () => void;
  onTriggerMagnet: () => void;
  onActivatePulse: () => void;
  onActivateScanner: () => void;
  onActivateAnchor: () => void;
  onActivateTether: () => void;
}

const STICK_RADIUS = 42;

export const MobileTouchControls: React.FC<MobileTouchControlsProps> = ({
  hud,
  onMoveStick,
  onJump,
  onInteract,
  onActivateChrono,
  onTriggerMagnet,
  onActivatePulse,
  onActivateScanner,
  onActivateAnchor,
  onActivateTether,
}) => {
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);

  const resetStick = useCallback(() => {
    activePointerId.current = null;
    setStickActive(false);
    setKnobOffset({ x: 0, y: 0 });
    onMoveStick(0, 0);
  }, [onMoveStick]);

  useEffect(() => {
    return () => {
      onMoveStick(0, 0);
    };
  }, [onMoveStick]);

  const updateStickFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const el = stickBaseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > STICK_RADIUS && dist > 0) {
        const scale = STICK_RADIUS / dist;
        dx *= scale;
        dy *= scale;
      }

      setKnobOffset({ x: dx, y: dy });

      const normX = dx / STICK_RADIUS;
      const normY = -dy / STICK_RADIUS; // Upward drag = positive forward
      const mag = Math.hypot(normX, normY);
      if (mag < 0.1) {
        onMoveStick(0, 0);
      } else {
        onMoveStick(normX, normY);
      }
    },
    [onMoveStick]
  );

  const handleStickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    activePointerId.current = e.pointerId;
    setStickActive(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Fallback handled by pointer listeners
    }
    updateStickFromClient(e.clientX, e.clientY);
  };

  const handleStickPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateStickFromClient(e.clientX, e.clientY);
  };

  const handleStickPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture already released
    }
    resetStick();
  };

  const isPast = hud.timeState === 'past';
  const hasInteractPrompt = Boolean(hud.nearbyInteractable || hud.carryingMagnetObject);
  const canMagnet = Boolean(hud.carryingMagnetObject || hud.nearbyMagnetTarget);

  return (
    <div
      className="mobile-controls-root pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-3 pb-3 md:px-6 md:pb-6 select-none"
      style={{
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
      }}
    >
      {/* Left Thumbstick (360-degree analog movement) */}
      <div className="pointer-events-auto flex flex-col items-center gap-1.5">
        <div
          ref={stickBaseRef}
          onPointerDown={handleStickPointerDown}
          onPointerMove={handleStickPointerMove}
          onPointerUp={handleStickPointerUp}
          onPointerCancel={handleStickPointerUp}
          role="application"
          aria-label="Movement thumbstick"
          className={`mobile-controls-stick relative flex h-28 w-28 md:h-32 md:w-32 touch-none items-center justify-center rounded-full border transition-colors ${
            stickActive
              ? 'border-cyan-300/75 bg-[#09131d]/72'
              : 'border-white/20 bg-[#09131d]/52'
          }`}
        >
          {/* Directional guide notches */}
          <span className="pointer-events-none absolute top-2 h-1.5 w-1.5 rounded-full bg-white/30" />
          <span className="pointer-events-none absolute bottom-2 h-1.5 w-1.5 rounded-full bg-white/30" />
          <span className="pointer-events-none absolute left-2 h-1.5 w-1.5 rounded-full bg-white/30" />
          <span className="pointer-events-none absolute right-2 h-1.5 w-1.5 rounded-full bg-white/30" />

          {/* Center ring */}
          <div className="pointer-events-none h-11 w-11 rounded-full border border-white/15" />

          {/* Tactile thumb knob */}
          <div
            className={`pointer-events-none absolute flex h-12 w-12 items-center justify-center rounded-full border shadow-lg transition-colors ${
              stickActive
                ? 'border-cyan-200 bg-cyan-400/85 text-slate-950'
                : 'border-cyan-300/50 bg-[#142536]/90 text-cyan-200'
            }`}
            style={{
              transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
            }}
          >
            <div className="h-3 w-3 rounded-full bg-current opacity-85" />
          </div>
        </div>
      </div>

      {/* Right Thumb Action Cluster */}
      <div className="mobile-controls-actions pointer-events-auto flex flex-col items-end gap-2.5">
        {/* Contextual quick action label */}
        {hud.magneticTetherUnlocked && hud.nearbyTetherTarget && (
          <div
            className={`mobile-controls-context max-w-[220px] truncate rounded-lg border px-2.5 py-1 text-[11px] font-medium shadow-lg ${
              hud.nearbyTetherTarget.inRange && !hud.nearbyTetherTarget.blocked
                ? 'border-cyan-300/60 text-cyan-100'
                : hud.nearbyTetherTarget.inRange && hud.nearbyTetherTarget.blocked
                  ? 'border-amber-400/50 text-amber-200'
                  : 'border-white/20 text-slate-300'
            }`}
            style={{ backgroundColor: 'rgba(9, 16, 24, 0.86)' }}
          >
            {hud.nearbyTetherTarget.inRange && !hud.nearbyTetherTarget.blocked
              ? `Tether · ${hud.nearbyTetherTarget.label}`
              : hud.nearbyTetherTarget.inRange && hud.nearbyTetherTarget.blocked
                ? 'Tether Blocked'
                : `Tether ${hud.nearbyTetherTarget.distance.toFixed(1)}m`}
          </div>
        )}

        {(hud.nearbyInteractable || hud.carryingMagnetObject || hud.nearbyMagnetTarget) && (
          <div
            className="mobile-controls-context max-w-[200px] truncate rounded-lg border border-cyan-400/45 px-2.5 py-1 text-[11px] font-medium text-cyan-100 shadow-lg"
            style={{ backgroundColor: 'rgba(9, 16, 24, 0.86)' }}
          >
            {hud.nearbyInteractable?.label ??
              (hud.carryingMagnetObject
                ? `Carrying ${hud.carryingMagnetObject}`
                : `Grab ${hud.nearbyMagnetTarget}`)}
          </div>
        )}

        <div className="flex items-end gap-2.5">
          {/* Secondary abilities grid */}
          {(hud.chronoUnlocked ||
            hud.magneticArmUnlocked ||
            hud.energyPulseUnlocked ||
            hud.temporalScannerUnlocked ||
            hud.temporalAnchorUnlocked ||
            hud.magneticTetherUnlocked) && (
            <div className="mobile-controls-abilities flex max-w-[10.5rem] flex-wrap-reverse justify-end gap-2">
              {hud.magneticTetherUnlocked && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onActivateTether();
                  }}
                  aria-label="Activate Magnetic Tether"
                  className={`flex h-12 w-12 touch-manipulation flex-col items-center justify-center rounded-full border text-[10px] font-semibold transition-transform active:scale-92 cursor-pointer ${
                    hud.activeTetherPull
                      ? 'border-cyan-200 bg-cyan-400/45 text-cyan-50 shadow-lg'
                      : hud.magneticTetherCooldown > 0
                        ? 'border-cyan-400/30 bg-[#0b151f]/70 text-cyan-300/65'
                        : hud.nearbyTetherTarget && hud.nearbyTetherTarget.inRange && !hud.nearbyTetherTarget.blocked
                          ? 'border-cyan-200 bg-cyan-400/35 text-cyan-50 shadow-lg'
                          : 'border-cyan-300/70 bg-[#0b151f]/80 text-cyan-100 shadow-lg'
                  }`}
                >
                  <Link2 className="h-4 w-4" />
                  <span className="mt-0.5 leading-none">
                    {hud.activeTetherPull
                      ? 'Pull'
                      : hud.magneticTetherCooldown > 0
                        ? `${hud.magneticTetherCooldown.toFixed(1)}s`
                        : 'Tether'}
                  </span>
                </button>
              )}

              {hud.temporalAnchorUnlocked && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onActivateAnchor();
                  }}
                  aria-label="Activate Temporal Anchor"
                  className={`flex h-12 w-12 touch-manipulation flex-col items-center justify-center rounded-full border text-[10px] font-semibold transition-transform active:scale-92 cursor-pointer ${
                    hud.activeTemporalAnchor
                      ? 'border-cyan-200 bg-cyan-400/40 text-cyan-50 shadow-lg'
                      : hud.temporalAnchorCooldown > 0
                        ? 'border-cyan-400/30 bg-[#0b151f]/70 text-cyan-300/65'
                        : 'border-cyan-300 bg-cyan-400/28 text-cyan-100 shadow-lg'
                  }`}
                >
                  <Anchor className="h-4 w-4" />
                  <span className="mt-0.5 leading-none">
                    {hud.activeTemporalAnchor
                      ? `${hud.activeTemporalAnchor.remaining.toFixed(0)}s`
                      : hud.temporalAnchorCooldown > 0
                        ? `${hud.temporalAnchorCooldown.toFixed(1)}s`
                        : 'Anchor'}
                  </span>
                </button>
              )}

              {hud.temporalScannerUnlocked && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onActivateScanner();
                  }}
                  aria-label="Activate Temporal Scanner"
                  className={`flex h-12 w-12 touch-manipulation flex-col items-center justify-center rounded-full border text-[10px] font-semibold transition-transform active:scale-92 cursor-pointer ${
                    hud.temporalScannerCooldown > 0
                      ? 'border-cyan-400/30 bg-[#0b151f]/70 text-cyan-300/65'
                      : 'border-cyan-300 bg-cyan-400/28 text-cyan-100 shadow-lg'
                  }`}
                >
                  <ScanEye className="h-4 w-4" />
                  <span className="mt-0.5 leading-none">
                    {hud.temporalScannerCooldown > 0
                      ? `${hud.temporalScannerCooldown.toFixed(1)}s`
                      : 'Scan'}
                  </span>
                </button>
              )}

              {hud.energyPulseUnlocked && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onActivatePulse();
                  }}
                  aria-label="Emit Energy Pulse"
                  className={`flex h-12 w-12 touch-manipulation flex-col items-center justify-center rounded-full border text-[10px] font-semibold transition-transform active:scale-92 cursor-pointer ${
                    hud.energyPulseCooldown > 0
                      ? 'border-cyan-400/30 bg-[#0b151f]/70 text-cyan-300/65'
                      : 'border-cyan-300 bg-cyan-400/28 text-cyan-100 shadow-lg'
                  }`}
                >
                  <Zap className="h-4 w-4" />
                  <span className="mt-0.5 leading-none">
                    {hud.energyPulseCooldown > 0
                      ? `${hud.energyPulseCooldown.toFixed(1)}s`
                      : 'Pulse'}
                  </span>
                </button>
              )}

              {hud.magneticArmUnlocked && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onTriggerMagnet();
                  }}
                  aria-label={hud.carryingMagnetObject ? 'Release magnetized object' : 'Use Magnetic Arm'}
                  className={`flex h-12 w-12 touch-manipulation flex-col items-center justify-center rounded-full border text-[10px] font-semibold transition-transform active:scale-92 cursor-pointer ${
                    canMagnet
                      ? 'border-cyan-300 bg-cyan-400/30 text-cyan-100 shadow-lg'
                      : 'border-white/20 bg-[#0b151f]/75 text-slate-300'
                  }`}
                >
                  <Magnet className="h-4 w-4" />
                  <span className="mt-0.5 leading-none">
                    {hud.carryingMagnetObject ? 'Drop' : 'Magnet'}
                  </span>
                </button>
              )}

              {hud.chronoUnlocked && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onActivateChrono();
                  }}
                  aria-label="Toggle Chrono-Anchor timeline"
                  className={`flex h-12 w-12 touch-manipulation flex-col items-center justify-center rounded-full border text-[10px] font-semibold transition-transform active:scale-92 cursor-pointer ${
                    isPast
                      ? 'border-amber-300 bg-amber-400/30 text-amber-100 shadow-lg'
                      : 'border-cyan-400/55 bg-[#0b151f]/80 text-cyan-200'
                  }`}
                >
                  <Clock className="h-4 w-4" />
                  <span className="mt-0.5 leading-none">
                    {hud.chronoCooldown > 0
                      ? `${hud.chronoCooldown.toFixed(1)}s`
                      : isPast
                        ? 'Past'
                        : 'Chrono'}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Primary Right-Thumb Arc: Interact + Jump */}
          <div className="mobile-controls-primary flex items-end gap-2.5">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onInteract();
              }}
              aria-label={hud.nearbyInteractable?.label ?? 'Use'}
              className={`mb-2 flex h-14 w-14 touch-manipulation flex-col items-center justify-center rounded-full border text-[10px] font-semibold transition-transform active:scale-92 cursor-pointer ${
                hasInteractPrompt
                  ? 'border-cyan-200 bg-cyan-400 text-slate-950 shadow-xl'
                  : 'border-white/22 bg-[#0b151f]/75 text-slate-200'
              }`}
            >
              <Hand className="h-5 w-5" />
              <span className="mt-0.5 leading-none">
                {hud.carryingMagnetObject ? 'Slot' : 'Use'}
              </span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onJump();
              }}
              aria-label="Jump"
              className="flex h-16 w-16 touch-manipulation flex-col items-center justify-center rounded-full border border-cyan-300/65 bg-[#102233]/85 text-xs font-semibold text-cyan-100 shadow-xl transition-transform active:scale-92 active:bg-cyan-400 active:text-slate-950 cursor-pointer"
            >
              <ArrowUp className="h-6 w-6" />
              <span className="mt-0.5 text-[10px] leading-none">Jump</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { X, Volume2, VolumeX, Trash2 } from 'lucide-react';
import type { GameSettings, TouchControlsMode } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  hasSaveData: boolean;
  onUpdateSettings: (next: GameSettings) => void;
  onClearSave: () => void;
  onClose: () => void;
}

const TOUCH_MODES: Array<{ value: TouchControlsMode; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'on', label: 'Always On' },
  { value: 'off', label: 'Off' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  hasSaveData,
  onUpdateSettings,
  onClearSave,
  onClose,
}) => {
  const [confirmCleared, setConfirmCleared] = useState(false);

  const handleClear = () => {
    onClearSave();
    setConfirmCleared(true);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: 'rgba(6, 11, 16, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-heading"
    >
      <div
        className="touch-scroll-panel relative max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-cyan-400/30 p-5 sm:p-6 text-slate-100 shadow-2xl"
        style={{ backgroundColor: 'rgba(11, 18, 25, 0.96)' }}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <h2 id="settings-heading" className="font-display text-xl font-bold tracking-wide text-slate-50">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 text-slate-300 transition-colors hover:border-cyan-400/50 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Audio Toggle */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-100">Sound Effects</p>
              <p className="text-xs text-slate-400">Synthesized footsteps, Chrono-Anchor, and interface audio</p>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, soundEnabled: !settings.soundEnabled })}
              className={`flex h-11 min-w-28 items-center justify-center gap-2 rounded-lg border px-4 text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                settings.soundEnabled
                  ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                  : 'border-white/15 bg-white/5 text-slate-300'
              }`}
            >
              {settings.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              <span>{settings.soundEnabled ? 'Enabled' : 'Muted'}</span>
            </button>
          </div>

          {/* Master Volume */}
          <div>
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="vol-slider" className="font-medium text-slate-100">
                Master Volume
              </label>
              <span className="font-mono-tabular text-xs text-cyan-300">
                {Math.round(settings.soundVolume * 100)}%
              </span>
            </div>
            <input
              id="vol-slider"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.soundVolume}
              onChange={(e) =>
                onUpdateSettings({ ...settings, soundVolume: Number(e.target.value) })
              }
              className="mt-2 h-6 w-full cursor-pointer accent-cyan-400"
            />
          </div>

          {/* Camera Sensitivity */}
          <div>
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="sens-slider" className="font-medium text-slate-100">
                Camera Sensitivity
              </label>
              <span className="font-mono-tabular text-xs text-cyan-300">
                {settings.mouseSensitivity.toFixed(1)}x
              </span>
            </div>
            <input
              id="sens-slider"
              type="range"
              min={0.5}
              max={2.0}
              step={0.1}
              value={settings.mouseSensitivity}
              onChange={(e) =>
                onUpdateSettings({ ...settings, mouseSensitivity: Number(e.target.value) })
              }
              className="mt-2 h-6 w-full cursor-pointer accent-cyan-400"
            />
          </div>

          {/* Touch Controls Mode */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-slate-100">Touch Controls</p>
              <p className="text-xs text-slate-400">On-screen thumbstick and action buttons</p>
            </div>
            <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-white/12 bg-white/4 p-1 shrink-0">
              {TOUCH_MODES.map((mode) => {
                const selected = settings.touchControls === mode.value;
                return (
                  <button
                    key={mode.value}
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, touchControls: mode.value })}
                    className={`h-10 rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      selected
                        ? 'bg-cyan-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Invert Y-Axis */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-100">Invert Camera Y-Axis</p>
              <p className="text-xs text-slate-400">Reverse vertical look direction</p>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, invertY: !settings.invertY })}
              className={`h-11 min-w-24 rounded-lg border px-4 text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                settings.invertY
                  ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                  : 'border-white/15 bg-white/5 text-slate-300'
              }`}
            >
              {settings.invertY ? 'Inverted' : 'Standard'}
            </button>
          </div>

          {/* Dynamic Shadows */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-100">Dynamic Shadows</p>
              <p className="text-xs text-slate-400">Disable to boost framerate on mobile or integrated GPUs</p>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ ...settings, shadowsEnabled: !settings.shadowsEnabled })
              }
              className={`h-11 min-w-24 rounded-lg border px-4 text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                settings.shadowsEnabled
                  ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                  : 'border-white/15 bg-white/5 text-slate-300'
              }`}
            >
              {settings.shadowsEnabled ? 'On' : 'Off'}
            </button>
          </div>

          {/* Saved Progress Reset */}
          <div className="border-t border-white/10 pt-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-100">Saved Progress</p>
                <p className="text-xs text-slate-400">
                  {confirmCleared
                    ? 'Saved checkpoint data cleared.'
                    : hasSaveData
                      ? 'Checkpoint data stored locally in this browser.'
                      : 'No active saved checkpoint found.'}
                </p>
              </div>
              <button
                type="button"
                disabled={!hasSaveData || confirmCleared}
                onClick={handleClear}
                className="flex h-11 items-center gap-2 rounded-lg border border-amber-400/35 px-3.5 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-400/15 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear Save</span>
              </button>
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end border-t border-white/10 pt-4">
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
};

interface HowToPlayModalProps {
  touchActive?: boolean;
  onClose: () => void;
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({
  touchActive = false,
  onClose,
}) => {
  const [tab, setTab] = useState<'touch' | 'desktop'>(touchActive ? 'touch' : 'desktop');

  const desktopControls = [
    { key: 'W A S D', action: 'Move Unit R-07 relative to camera direction' },
    { key: 'Mouse', action: 'Click viewport to look around smoothly (or click-drag)' },
    { key: 'SPACE', action: 'Jump onto containers, walkways, and rail bridges' },
    { key: 'E', action: 'Inspect terminals, speak with echoes, pick up items, or slot cores' },
    { key: 'R', action: 'Activate Chrono-Anchor to shift between Present and Past timelines' },
    { key: 'F / Click', action: 'Use Magnetic Arm to grab, carry, and release steel crates or cores' },
    { key: 'ESC', action: 'Release pointer lock and open the Pause Menu' },
  ];

  const touchControls = [
    { key: 'Left Stick', action: 'Move Unit R-07 smoothly in 360° (walk or run)' },
    { key: 'Swipe Screen', action: 'Drag anywhere on the open screen to rotate the camera' },
    { key: 'Jump', action: 'Tap Jump to leap onto containers, walkways, and rail bridges' },
    { key: 'Use / Slot', action: 'Inspect terminals, speak with echoes, pick up & slot cores' },
    { key: 'Chrono', action: 'Shift between Present and Past timelines once unlocked' },
    { key: 'Magnet', action: 'Grab, carry, and drop magnetized steel crates or cores' },
    { key: 'Pause', action: 'Open the Pause Menu, Settings, or checkpoint respawn' },
  ];

  const controls = tab === 'touch' ? touchControls : desktopControls;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: 'rgba(6, 11, 16, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="howtoplay-heading"
    >
      <div
        className="touch-scroll-panel relative max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-xl border border-cyan-400/30 p-5 sm:p-6 text-slate-100 shadow-2xl"
        style={{ backgroundColor: 'rgba(11, 18, 25, 0.96)' }}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <h2 id="howtoplay-heading" className="font-display text-xl font-bold tracking-wide text-slate-50">
            How to Play
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close How to Play"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 text-slate-300 transition-colors hover:border-cyan-400/50 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-300">
          Guide maintenance robot Unit R-07 across the collapsed sector toward{' '}
          <strong className="font-semibold text-cyan-200">The Origin</strong>. Use the{' '}
          <strong className="font-semibold text-amber-200">Chrono-Anchor</strong> to repair pivotal
          moments in the past, unlock the <strong className="font-semibold text-cyan-200">Magnetic Arm</strong>,
          and restore power to open the northern gate.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-lg border border-white/12 bg-white/4 p-1">
          <button
            type="button"
            onClick={() => setTab('touch')}
            className={`h-11 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'touch' ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Mobile Touch
          </button>
          <button
            type="button"
            onClick={() => setTab('desktop')}
            className={`h-11 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'desktop' ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Keyboard &amp; Mouse
          </button>
        </div>

        <div className="mt-4 divide-y divide-white/8 border-y border-white/10">
          {controls.map((item) => (
            <div key={item.key} className="flex items-center justify-between gap-3 sm:gap-4 py-2.5 text-xs sm:text-sm">
              <kbd className="min-w-24 rounded border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 text-center font-mono-tabular text-xs font-semibold text-cyan-200 whitespace-nowrap shrink-0">
                {item.key}
              </kbd>
              <span className="flex-1 text-slate-200">{item.action}</span>
            </div>
          ))}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-lg bg-cyan-400 px-6 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-300 cursor-pointer"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};

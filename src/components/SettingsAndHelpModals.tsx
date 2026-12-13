import React, { useState } from 'react';
import { X, Volume2, VolumeX, Trash2 } from 'lucide-react';
import type { GameSettings, GraphicsQuality, TouchControlsMode } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  vibrationSupported: boolean;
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

const GRAPHICS_QUALITIES: Array<{ value: GraphicsQuality; label: string }> = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

const AudioToggle: React.FC<{
  label: string;
  description: string;
  enabled: boolean;
  disabled?: boolean;
  onChange: () => void;
}> = ({ label, description, enabled, disabled = false, onChange }) => (
  <div className="flex items-center justify-between gap-4">
    <div>
      <p className="text-sm font-medium text-slate-100">{label}</p>
      <p className="text-xs text-slate-400">{description}</p>
    </div>
    <button
      type="button"
      aria-label={`${label}: ${disabled ? 'Unavailable' : enabled ? 'On' : 'Off'}`}
      aria-pressed={enabled && !disabled}
      disabled={disabled}
      onClick={onChange}
      className={`flex h-11 min-w-24 items-center justify-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors shrink-0 ${
        disabled
          ? 'cursor-not-allowed border-white/10 bg-white/[0.03] text-slate-500'
          : enabled
            ? 'cursor-pointer border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
            : 'cursor-pointer border-white/15 bg-white/5 text-slate-300'
      }`}
    >
      {enabled && !disabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
      <span>{disabled ? 'Unavailable' : enabled ? 'On' : 'Off'}</span>
    </button>
  </div>
);

const VolumeSlider: React.FC<{
  id: string;
  label: string;
  value: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}> = ({ id, label, value, disabled = false, onChange }) => (
  <div className="mt-4 first:mt-0">
    <div className="flex items-center justify-between text-sm">
      <label htmlFor={id} className={`font-medium ${disabled ? 'text-slate-500' : 'text-slate-100'}`}>
        {label}
      </label>
      <span className="font-mono-tabular text-xs text-cyan-300">{Math.round(value * 100)}%</span>
    </div>
    <input
      id={id}
      type="range"
      min={0}
      max={1}
      step={0.05}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(Number(event.target.value))}
      className="mt-2 h-6 w-full cursor-pointer accent-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
    />
  </div>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  vibrationSupported,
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
      className="settings-modal-backdrop fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: 'rgba(6, 11, 16, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-heading"
    >
      <div
        className="settings-modal-panel touch-scroll-panel relative max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-cyan-400/30 p-5 sm:p-6 text-slate-100 shadow-2xl"
        style={{ backgroundColor: 'rgba(11, 18, 25, 0.96)' }}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 id="settings-heading" className="font-display text-xl font-bold tracking-wide text-slate-50">
              Settings
            </h2>
            <p className="mt-1 text-xs text-slate-400">Changes apply immediately and are saved locally.</p>
          </div>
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
          <div className="space-y-3 rounded-lg border border-white/8 bg-white/[0.025] p-3.5">
            <AudioToggle
              label="Master Sound"
              description="Mute or enable all game audio"
              enabled={settings.soundEnabled}
              onChange={() => onUpdateSettings({ ...settings, soundEnabled: !settings.soundEnabled })}
            />
            <AudioToggle
              label="Background Music"
              description="Custom RE:ASSEMBLE theme"
              enabled={settings.musicEnabled}
              onChange={() => onUpdateSettings({ ...settings, musicEnabled: !settings.musicEnabled })}
            />
            <AudioToggle
              label="Sound Effects"
              description="Footsteps, interaction, Chrono-Anchor, and machinery"
              enabled={settings.effectsEnabled}
              onChange={() => onUpdateSettings({ ...settings, effectsEnabled: !settings.effectsEnabled })}
            />
            <AudioToggle
              label="Vibration"
              description={vibrationSupported ? 'Brief feedback for important actions' : 'Unavailable in this browser or device'}
              enabled={vibrationSupported && settings.vibrationEnabled}
              disabled={!vibrationSupported}
              onChange={() => onUpdateSettings({ ...settings, vibrationEnabled: !settings.vibrationEnabled })}
            />
          </div>

          <div>
            <VolumeSlider
              id="master-volume"
              label="Master Volume"
              value={settings.soundVolume}
              onChange={(value) => onUpdateSettings({ ...settings, soundVolume: value })}
            />
            <VolumeSlider
              id="music-volume"
              label="Music Volume"
              value={settings.musicVolume}
              disabled={!settings.musicEnabled}
              onChange={(value) => onUpdateSettings({ ...settings, musicVolume: value })}
            />
            <VolumeSlider
              id="effects-volume"
              label="Sound Effects Volume"
              value={settings.effectsVolume}
              disabled={!settings.effectsEnabled}
              onChange={(value) => onUpdateSettings({ ...settings, effectsVolume: value })}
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
                    aria-pressed={selected}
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
              aria-label={`Invert Camera Y-Axis: ${settings.invertY ? 'On' : 'Off'}`}
              aria-pressed={settings.invertY}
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

          <div>
            <div className="mb-2">
              <p className="text-sm font-medium text-slate-100">Graphics Quality</p>
              <p className="text-xs text-slate-400">Adjusts render resolution and shadows immediately</p>
            </div>
            <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-white/12 bg-white/4 p-1">
              {GRAPHICS_QUALITIES.map((quality) => {
                const selected = settings.graphicsQuality === quality.value;
                return (
                  <button
                    key={quality.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onUpdateSettings({ ...settings, graphicsQuality: quality.value })}
                    className={`h-10 rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer ${
                      selected ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {quality.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dynamic Shadows */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-100">Dynamic Shadows</p>
              <p className="text-xs text-slate-400">
                {settings.graphicsQuality === 'low'
                  ? 'Disabled by Low quality'
                  : 'Disable to boost framerate on mobile or integrated GPUs'}
              </p>
            </div>
            <button
              type="button"
              aria-label={`Dynamic Shadows: ${
                settings.graphicsQuality === 'low' ? 'Off (Low quality)' : settings.shadowsEnabled ? 'On' : 'Off'
              }`}
              aria-pressed={settings.graphicsQuality !== 'low' && settings.shadowsEnabled}
              disabled={settings.graphicsQuality === 'low'}
              onClick={() =>
                onUpdateSettings({ ...settings, shadowsEnabled: !settings.shadowsEnabled })
              }
              className={`h-11 min-w-24 rounded-lg border px-4 text-xs font-semibold transition-colors shrink-0 ${
                settings.graphicsQuality === 'low'
                  ? 'cursor-not-allowed border-white/10 bg-white/[0.03] text-slate-500'
                  : settings.shadowsEnabled
                  ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                  : 'cursor-pointer border-white/15 bg-white/5 text-slate-300'
              }`}
            >
              {settings.graphicsQuality === 'low' ? 'Off · Low' : settings.shadowsEnabled ? 'On' : 'Off'}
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
    { key: 'Q', action: 'Emit Energy Pulse wave to activate compatible relays (once unlocked)' },
    { key: 'V', action: 'Trigger Temporal Scanner to inspect damaged archive machinery (once unlocked)' },
    { key: 'T', action: 'Activate Temporal Anchor to temporarily stabilize scanned mechanisms (once unlocked)' },
    { key: 'G', action: 'Fire Magnetic Tether to pull toward elevated cliffside anchors (once unlocked)' },
    { key: 'ESC', action: 'Release pointer lock and open the Pause Menu' },
  ];

  const touchControls = [
    { key: 'Left Stick', action: 'Move Unit R-07 smoothly in 360° (walk or run)' },
    { key: 'Swipe Screen', action: 'Drag anywhere on the open screen to rotate the camera' },
    { key: 'Jump', action: 'Tap Jump to leap onto containers, walkways, and rail bridges' },
    { key: 'Use / Slot', action: 'Inspect terminals, speak with echoes, pick up & slot cores' },
    { key: 'Chrono', action: 'Shift between Present and Past timelines once unlocked' },
    { key: 'Magnet', action: 'Grab, carry, and drop magnetized steel crates or cores' },
    { key: 'Pulse', action: 'Emit Energy Pulse wave to activate compatible relays (once unlocked)' },
    { key: 'Scan', action: 'Trigger Temporal Scanner to inspect damaged machinery (once unlocked)' },
    { key: 'Anchor', action: 'Cast Temporal Anchor to stabilize fractured mechanisms temporarily (once unlocked)' },
    { key: 'Tether', action: 'Pull Unit R-07 toward aimed cliffside tether anchors (once unlocked)' },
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
          moments in the past, unlock the <strong className="font-semibold text-cyan-200">Magnetic Arm</strong>,{' '}
          <strong className="font-semibold text-cyan-200">Energy Pulse</strong>,{' '}
          <strong className="font-semibold text-cyan-200">Temporal Scanner</strong>,{' '}
          <strong className="font-semibold text-cyan-200">Temporal Anchor</strong>, and{' '}
          <strong className="font-semibold text-cyan-200">Magnetic Tether</strong>,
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

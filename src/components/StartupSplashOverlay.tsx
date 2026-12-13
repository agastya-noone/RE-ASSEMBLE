import { useEffect, useState } from 'react';

interface StartupSplashOverlayProps {
  ready: boolean;
  onComplete: () => void;
}

const MINIMUM_DISPLAY_MS = 900;
const FADE_DURATION_MS = 700;
const SPLASH_IMAGE = '/assets/branding/splash-screen.png?v=6477740d31aa';

export function StartupSplashOverlay({ ready, onComplete }: StartupSplashOverlayProps) {
  const [imageReady, setImageReady] = useState(false);
  const [minimumDisplayElapsed, setMinimumDisplayElapsed] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setMinimumDisplayElapsed(true), MINIMUM_DISPLAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (ready && imageReady && minimumDisplayElapsed) {
      setFadingOut(true);
    }
  }, [ready, imageReady, minimumDisplayElapsed]);

  useEffect(() => {
    if (!fadingOut) return;
    const timer = window.setTimeout(onComplete, FADE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [fadingOut, onComplete]);

  const handleImageError = () => {
    console.error(`[RE:ASSEMBLE] Unable to load startup splash artwork: ${SPLASH_IMAGE}`);
    setImageReady(true);
  };

  return (
    <div
      role="status"
      aria-label="RE:ASSEMBLE is starting"
      className={`fixed inset-0 z-[120] overflow-hidden bg-[#101722] transition-opacity duration-700 ease-in-out motion-reduce:transition-none ${
        fadingOut ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <img
        src={SPLASH_IMAGE}
        alt=""
        aria-hidden="true"
        onLoad={() => setImageReady(true)}
        onError={handleImageError}
        className="startup-splash-art absolute inset-0 h-full w-full"
      />
      <h1 className="sr-only">RE:ASSEMBLE</h1>
      <div
        className="pointer-events-none absolute flex items-center gap-3 text-[10px] font-medium tracking-[0.2em] text-slate-200/80 sm:text-xs"
        style={{
          right: 'max(1.25rem, env(safe-area-inset-right))',
          bottom: 'max(1.25rem, env(safe-area-inset-bottom))',
        }}
      >
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-cyan-300"
        />
        INITIALIZING SYSTEMS
      </div>
    </div>
  );
}

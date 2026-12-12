import { useEffect, useRef, useState } from 'react';

interface IntroVideoOverlayProps {
  onAttachVideo: (video: HTMLVideoElement) => void;
  onDetachVideo: (video: HTMLVideoElement) => void;
  onUserInteraction: () => void;
  onIntroFinished: () => void;
  onDismiss: () => void;
}

export function IntroVideoOverlay({
  onAttachVideo,
  onDetachVideo,
  onUserInteraction,
  onIntroFinished,
  onDismiss,
}: IntroVideoOverlayProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const finishedRef = useRef(false);
  const finishIntroRef = useRef<() => void>(() => {});
  const [needsInteraction, setNeedsInteraction] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let dismissTimer: number | null = null;
    onAttachVideo(video);

    const finishIntro = () => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      video.pause();
      onIntroFinished();
      setFadingOut(true);
      dismissTimer = window.setTimeout(onDismiss, 450);
    };
    finishIntroRef.current = finishIntro;

    video.addEventListener('ended', finishIntro);
    video.addEventListener('error', finishIntro);

    video.play().catch(() => {
      if (!finishedRef.current) setNeedsInteraction(true);
    });

    return () => {
      if (dismissTimer !== null) window.clearTimeout(dismissTimer);
      video.removeEventListener('ended', finishIntro);
      video.removeEventListener('error', finishIntro);
      finishIntroRef.current = () => {};
      video.pause();
      video.removeAttribute('src');
      video.load();
      onDetachVideo(video);
    };
  }, [onAttachVideo, onDetachVideo, onDismiss, onIntroFinished]);

  const handlePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    onUserInteraction();
    setNeedsInteraction(false);
    video.play().catch(() => setNeedsInteraction(true));
  };

  const handleSkip = () => {
    onUserInteraction();
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    finishIntroRef.current();
  };

  return (
    <div
      className={`fixed inset-0 z-50 bg-black transition-opacity duration-500 ${
        fadingOut ? 'opacity-0' : 'opacity-100'
      }`}
      aria-label="RE:ASSEMBLE intro video"
    >
      <video
        ref={videoRef}
        src="/videos/reassemble-intro.mp4"
        autoPlay
        playsInline
        preload="auto"
        className="h-full w-full object-cover"
        aria-label="RE:ASSEMBLE intro"
      />

      {needsInteraction && !fadingOut && (
        <button
          type="button"
          onClick={handlePlay}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-md border border-white/40 bg-black/70 px-6 py-3 text-sm font-semibold tracking-widest text-white hover:bg-black/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          PLAY INTRO
        </button>
      )}

      {!fadingOut && (
        <button
          type="button"
          onClick={handleSkip}
          className="absolute bottom-6 right-6 rounded-md border border-white/50 bg-black/60 px-5 py-3 text-xs font-semibold tracking-[0.18em] text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:bottom-8 sm:right-8"
          style={{
            bottom: 'max(1.5rem, env(safe-area-inset-bottom))',
            right: 'max(1.5rem, env(safe-area-inset-right))',
          }}
        >
          SKIP INTRO
        </button>
      )}
    </div>
  );
}

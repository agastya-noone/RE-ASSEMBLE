export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function isInstalledApp(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const legacyNavigator = navigator as Navigator & { standalone?: boolean };
  const standaloneDisplayMode = window.matchMedia?.('(display-mode: standalone)').matches === true;
  const fullscreenDisplayMode =
    window.matchMedia?.('(display-mode: fullscreen)').matches === true
    && typeof document !== 'undefined'
    && !document.fullscreenElement;
  return (
    standaloneDisplayMode
    || fullscreenDisplayMode
    || legacyNavigator.standalone === true
  );
}

export function registerServiceWorker(onUpdateAvailable: (worker: ServiceWorker) => void): () => void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) {
    return () => {};
  }

  let disposed = false;
  let registration: ServiceWorkerRegistration | null = null;
  let installingWorker: ServiceWorker | null = null;

  const checkForWaitingUpdate = () => {
    if (!disposed && registration?.waiting && navigator.serviceWorker.controller) {
      onUpdateAvailable(registration.waiting);
    }
  };
  const handleInstallingStateChange = () => {
    if (installingWorker?.state === 'installed') checkForWaitingUpdate();
  };
  const handleUpdateFound = () => {
    installingWorker?.removeEventListener('statechange', handleInstallingStateChange);
    installingWorker = registration?.installing ?? null;
    installingWorker?.addEventListener('statechange', handleInstallingStateChange);
  };

  navigator.serviceWorker.register('/service-worker.js').then((nextRegistration) => {
    if (disposed) return;
    registration = nextRegistration;
    registration.addEventListener('updatefound', handleUpdateFound);
    if (registration.installing) handleUpdateFound();
    checkForWaitingUpdate();
  }).catch((error: unknown) => {
    if (!disposed) {
      console.error('[RE:ASSEMBLE] Service worker registration failed:', error);
    }
  });

  return () => {
    disposed = true;
    registration?.removeEventListener('updatefound', handleUpdateFound);
    installingWorker?.removeEventListener('statechange', handleInstallingStateChange);
  };
}

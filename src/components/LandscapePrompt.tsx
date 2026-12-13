import { RotateCw, Smartphone } from 'lucide-react';

export function LandscapePrompt() {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#07111a]/95 px-6 text-center backdrop-blur-md"
      style={{
        paddingTop: 'max(1.5rem, env(safe-area-inset-top))',
        paddingRight: 'max(1.5rem, env(safe-area-inset-right))',
        paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1.5rem, env(safe-area-inset-left))',
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="landscape-prompt-heading"
    >
      <div className="w-full max-w-sm rounded-2xl border border-cyan-300/20 bg-[#0c1a25]/90 px-7 py-9 shadow-2xl shadow-cyan-950/30">
        <div className="mx-auto flex h-20 w-24 items-center justify-center gap-3 text-cyan-200">
          <Smartphone className="h-11 w-11" strokeWidth={1.5} />
          <RotateCw className="h-7 w-7 animate-spin [animation-duration:3s]" strokeWidth={1.5} />
        </div>
        <h1
          id="landscape-prompt-heading"
          className="font-display mt-5 text-2xl font-bold tracking-wide text-slate-50"
        >
          Please rotate your device
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          RE:ASSEMBLE is designed for landscape play. Turn your phone sideways to continue.
        </p>
        <p className="mt-5 text-[11px] font-medium tracking-[0.2em] text-cyan-300/75 uppercase">
          Landscape · 16:9
        </p>
      </div>
    </div>
  );
}

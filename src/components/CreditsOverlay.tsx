import { ArrowLeft } from 'lucide-react';

interface CreditsOverlayProps {
  onBackToMenu: () => void;
}

const TECHNOLOGIES = [
  'React',
  'TypeScript',
  'Three.js',
  'WebGL',
  'HTML5',
  'CSS3',
  'JavaScript',
  'Vite',
  'Progressive Web App',
  'Web App Manifest',
  'Service Workers',
];

const AI_TOOLS = ['GitHub Copilot', 'Google Gemini', 'ChatGPT'];

export function CreditsOverlay({ onBackToMenu }: CreditsOverlayProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="credits-title"
      className="credits-screen-scroll touch-scroll-panel fixed inset-0 z-50 overflow-y-auto bg-[#070e15] text-slate-100"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
      }}
    >
      <div className="credits-screen-backdrop pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="relative mx-auto flex min-h-full w-full max-w-5xl flex-col px-3 sm:px-8">
        <header className="sticky top-0 z-10 -mx-3 flex items-center justify-between gap-4 border-b border-white/10 bg-[#07111b]/90 px-3 py-3 backdrop-blur-md sm:-mx-8 sm:px-8">
          <span className="font-mono-tabular text-[10px] tracking-[0.18em] text-cyan-200/80 sm:text-xs">
            RE:ASSEMBLE <span className="text-amber-200/80">/</span> CREDITS
          </span>
          <button
            type="button"
            onClick={onBackToMenu}
            className="flex min-h-11 shrink-0 items-center gap-2 rounded-md border border-cyan-200/25 px-3 text-[10px] font-semibold tracking-[0.12em] text-slate-100 transition-colors hover:border-cyan-200/70 hover:bg-cyan-200/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200 sm:px-4 sm:text-xs"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4 text-cyan-200" />
            BACK TO MENU
          </button>
        </header>

        <div className="credits-screen-content flex flex-1 flex-col items-center justify-center py-8 sm:py-12">
          <p className="text-[10px] font-semibold tracking-[0.3em] text-cyan-200/75 sm:text-xs">
            A SCIENCE-FICTION ADVENTURE
          </p>
          <h1
            id="credits-title"
            className="font-display mt-2 text-4xl font-bold tracking-[0.14em] text-slate-50 sm:text-6xl"
          >
            CREDITS
          </h1>
          <div className="mt-4 h-px w-28 bg-gradient-to-r from-transparent via-cyan-300/80 to-transparent" />

          <section className="credits-screen-section mt-8 w-full" aria-labelledby="credits-creators">
            <h2
              id="credits-creators"
              className="text-center text-[10px] font-semibold tracking-[0.24em] text-amber-200/90 sm:text-xs"
            >
              CREATED BY
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-5">
              <div className="rounded-lg border border-cyan-200/20 bg-slate-900/45 px-3 py-4 text-center sm:px-6 sm:py-5">
                <p className="font-display text-xs font-semibold tracking-[0.08em] text-slate-100 sm:text-lg sm:tracking-[0.12em]">
                  RITHESH JAMPANA
                </p>
              </div>
              <div className="rounded-lg border border-cyan-200/20 bg-slate-900/45 px-3 py-4 text-center sm:px-6 sm:py-5">
                <p className="font-display text-xs font-semibold tracking-[0.08em] text-slate-100 sm:text-lg sm:tracking-[0.12em]">
                  AGASTYA NOONE
                </p>
              </div>
            </div>
          </section>

          <div className="mt-8 grid w-full gap-7 md:grid-cols-2 md:gap-10">
            <section className="credits-screen-section" aria-labelledby="credits-technology">
              <h2
                id="credits-technology"
                className="text-[10px] font-semibold tracking-[0.2em] text-cyan-200 sm:text-xs"
              >
                TECHNOLOGY &amp; DEVELOPMENT
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {TECHNOLOGIES.map((technology) => (
                  <span
                    key={technology}
                    className="rounded-md border border-white/10 bg-slate-900/55 px-2.5 py-1.5 text-[10px] tracking-wide text-slate-200 sm:text-xs"
                  >
                    {technology}
                  </span>
                ))}
              </div>
            </section>

            <section className="credits-screen-section" aria-labelledby="credits-ai">
              <h2
                id="credits-ai"
                className="text-[10px] font-semibold tracking-[0.2em] text-cyan-200 sm:text-xs"
              >
                AI-ASSISTED DEVELOPMENT
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {AI_TOOLS.map((tool) => (
                  <span
                    key={tool}
                    className="rounded-md border border-amber-200/20 bg-amber-200/[0.04] px-3 py-2 text-xs font-medium tracking-wide text-amber-100/90 sm:text-sm"
                  >
                    {tool}
                  </span>
                ))}
              </div>
            </section>
          </div>

          <div className="mt-8 h-px w-full max-w-md bg-gradient-to-r from-transparent via-white/15 to-transparent" />
          <p className="font-display mt-4 text-xs font-semibold tracking-[0.28em] text-slate-400">
            RE:ASSEMBLE
          </p>
        </div>
      </div>
    </div>
  );
}

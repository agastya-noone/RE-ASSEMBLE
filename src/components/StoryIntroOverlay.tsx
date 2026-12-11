import React from 'react';
import { FastForward, ArrowRight } from 'lucide-react';
import type { IntroSubtitle } from '../game/types';

interface StoryIntroOverlayProps {
  intro: IntroSubtitle;
  onNext: () => void;
  onSkip: () => void;
}

export const StoryIntroOverlay: React.FC<StoryIntroOverlayProps> = ({
  intro,
  onNext,
  onSkip,
}) => {
  const isLast = intro.index + 1 >= intro.total;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Subtle cinematic top bar + Skip button */}
      <div className="flex items-center justify-between bg-gradient-to-b from-[#070d14]/85 to-transparent px-6 py-5 sm:px-10">
        <div className="text-xs font-medium tracking-widest text-slate-300 uppercase">
          RE:ASSEMBLE · Opening Sequence
        </div>
        <button
          type="button"
          onClick={onSkip}
          className="pointer-events-auto flex h-10 items-center gap-2 rounded-lg border border-white/15 px-4 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/60 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 cursor-pointer whitespace-nowrap shrink-0"
          style={{ backgroundColor: 'rgba(11, 18, 25, 0.8)' }}
        >
          <FastForward className="h-3.5 w-3.5 text-cyan-300" />
          <span>Skip</span>
        </button>
      </div>

      {/* Bottom subtitle / narration card */}
      <div className="flex justify-center bg-gradient-to-t from-[#070d14]/92 via-[#070d14]/70 to-transparent px-4 pb-8 pt-16 sm:px-8">
        <div
          className="pointer-events-auto w-full max-w-2xl rounded-xl border border-cyan-400/30 p-5 sm:p-6 shadow-2xl"
          style={{ backgroundColor: 'rgba(11, 18, 25, 0.9)' }}
        >
          <div className="flex items-center justify-between gap-4 text-xs text-cyan-300">
            <span className="font-medium tracking-wide">{intro.speaker}</span>
            <span className="font-mono-tabular text-slate-400">
              {intro.index + 1} / {intro.total}
            </span>
          </div>

          <h2 className="font-display mt-1.5 text-xl font-bold text-slate-50 sm:text-2xl">
            {intro.heading}
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-slate-200 sm:text-base">
            {intro.body}
          </p>

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={onNext}
              className="flex h-10 items-center gap-2 rounded-lg bg-cyan-400 px-5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-300 cursor-pointer whitespace-nowrap"
            >
              <span>{isLast ? 'Begin Calibration' : 'Continue'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

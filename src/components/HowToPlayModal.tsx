import { ArrowDown, ArrowUp, Check, Lightbulb, Minus, X, Zap } from 'lucide-react';
import { AttributeTile } from './AttributeTile';
import { CHARACTERS } from '../data/characters';
import { compareGuess } from '../game/comparator';
import { useModalAccessibility } from '../utils/useModalAccessibility';

interface HowToPlayModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const clueGuide = [
  { status: 'correct', title: 'Green — Exact match', description: 'This attribute matches the mystery character.', Icon: Check },
  { status: 'partial', title: 'Yellow — Partial match', description: 'This attribute is similar or partially correct. Examples include a shared team, related powers, alignments or species, and debuts one season apart.', Icon: Minus },
  { status: 'incorrect', title: 'Red — No match', description: 'This attribute does not match the mystery character.', Icon: X },
];

const wally = CHARACTERS.find((character) => character.id === 'wally-west')!;
const savitar = CHARACTERS.find((character) => character.id === 'savitar')!;
const example = compareGuess(wally, savitar);
const exampleClues = [
  { label: 'Gender', comparison: example.gender },
  { label: 'Power', comparison: example.power },
  { label: 'Debut', comparison: { ...example.firstSeason, value: `S${wally.firstSeason}` } },
  { label: 'Alignment', comparison: example.alignment },
];

export function HowToPlayModal({ isOpen, onClose }: HowToPlayModalProps) {
  const modalRef = useModalAccessibility(isOpen, onClose);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-2.5">
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="how-to-play-title"
        tabIndex={-1}
        className="relative max-h-[calc(100dvh-1.25rem)] w-full max-w-[36rem] overflow-y-auto overscroll-contain rounded-2xl border border-[#2c3349] bg-[#0d0f18] p-4 text-sm leading-snug text-zinc-100 font-normal custom-scrollbar motion-safe:animate-[how-to-play-enter_220ms_ease-out] sm:p-6"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="absolute right-2 top-2 grid size-11 cursor-pointer place-items-center rounded-lg text-slate-400 outline-none hover:bg-white/7 hover:text-white focus-visible:ring-1 focus-visible:ring-slate-400 motion-safe:transition-colors sm:right-3 sm:top-3"
        >
          <X aria-hidden="true" className="size-5" />
        </button>

        <header className="pr-8">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <Zap aria-hidden="true" className="size-6 shrink-0 fill-amber-300 text-amber-300 drop-shadow-[0_0_8px_#fbbf2466] sm:size-7" />
            <h2 id="how-to-play-title" className="font-heading text-[1.75rem] leading-none tracking-wide italic sm:text-4xl">
              HOW TO PLAY <span className="text-red-400">FLASHLE</span>
            </h2>
          </div>
          <p className="mt-1 text-slate-300">The ultimate Flash character guessing game.</p>
        </header>

        <p className="mt-2.5 text-slate-300">
          Guess the mystery character from The CW's <cite>The Flash</cite> (2014–2023) in <strong className="font-bold text-white">8 attempts</strong>. Each guess reveals clues that bring you closer to the correct answer.
        </p>

        <section aria-labelledby="clue-guide-title" className="mt-3 border-t border-[#252b3b] pt-2.5">
          <h3 id="clue-guide-title" className="font-heading text-xl leading-none tracking-wide italic">UNDERSTANDING YOUR CLUES</h3>
          <ul className="mt-2 space-y-2">
            {clueGuide.map(({ status, title, description, Icon }) => (
              <li key={status} className="flex items-start gap-3">
                <span className={`grid size-8 shrink-0 place-items-center rounded-lg border game-tile-${status}`}>
                  <Icon aria-hidden="true" className="match-symbol size-4" strokeWidth={3} />
                </span>
                <div>
                  <p className="font-bold text-white">{title}</p>
                  <p className="text-slate-300">{description}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-300">
            <span className="font-bold text-slate-200">Debut arrows</span>
            <span className="inline-flex items-center gap-1"><ArrowUp aria-hidden="true" className="size-3.5 text-amber-300" /> Later season</span>
            <span className="inline-flex items-center gap-1"><ArrowDown aria-hidden="true" className="size-3.5 text-amber-300" /> Earlier season</span>
          </p>
        </section>

        <section aria-label="Example guess" className="mt-3 border-t border-[#252b3b] pt-2.5">
          <div className="rounded-xl border border-[#252b3b] bg-[#111521] p-2.5 sm:p-3">
            <div className="mb-2 flex items-center gap-2.5">
              <img src={`/characters/${wally.id}.jpg`} alt="" width="40" height="40" className="size-10 shrink-0 rounded-lg object-cover object-[center_20%]" />
              <div className="min-w-0">
                <p className="text-base leading-tight font-bold text-white">{wally.name}</p>
                <p className="text-slate-300">{wally.aliases[0]}</p>
              </div>
              <span className="ml-auto shrink-0 text-xs font-bold text-slate-300 tabular-nums">Guess 1/8</span>
            </div>
            <div role="table" aria-label={`${wally.name}’s example clues`}>
              <div role="row" className="mb-1 grid grid-cols-4 gap-1 text-center text-xs font-semibold text-slate-300 sm:gap-2">
                {exampleClues.map(({ label }) => <div role="columnheader" key={label}>{label}</div>)}
              </div>
              <div role="row" className="grid grid-cols-4 gap-1 sm:gap-2">
                {exampleClues.map(({ label, comparison }, index) => (
                  <AttributeTile key={label} comparison={comparison} delayIndex={index} isNew compact />
                ))}
              </div>
            </div>
          </div>
          <p className="mt-2.5 text-slate-300">
            The mystery character is a male speedster who debuted in Season 3 but is not a hero.
          </p>
        </section>

        <footer className="mt-3 border-t border-[#252b3b] pt-2.5">
          <p className="flex items-center gap-2 text-slate-300">
            <Lightbulb aria-hidden="true" className="size-4 shrink-0 text-amber-300" />
            Use your previous guesses to narrow down your options.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-2.5 flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-red-700 px-4 py-2 text-base font-bold tracking-wide text-white outline-none hover:bg-red-600 focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d0f18] motion-safe:transition motion-safe:active:scale-[0.985]"
          >
            <Zap aria-hidden="true" className="size-4 fill-current" />
            LET'S PLAY!
          </button>
          <p className="mt-2 text-center text-xs text-slate-400">Think fast. Guess faster.</p>
        </footer>
      </div>
    </div>
  );
}

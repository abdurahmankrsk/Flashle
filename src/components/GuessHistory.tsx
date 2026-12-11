import { Check, Minus, X } from 'lucide-react';
import { CharacterAvatar } from './CharacterAvatar';
import type { GuessComparison } from '../types/character';
import { AttributeTile } from './AttributeTile';
import { FlashEmblem } from './FlashEmblem';

interface GuessHistoryProps {
  comparisons: GuessComparison[];
  newestGuessId?: string;
}

const columns = [
  ['Gender', 'gender'], ['Species', 'species'], ['Powers', 'power'],
  ['Alignment', 'alignment'], ['Debut', 'firstSeason'], ['Origin', 'earth'],
  ['Affiliation', 'teams'],
] as const;

export function GuessHistory({ comparisons, newestGuessId }: GuessHistoryProps) {
  if (comparisons.length === 0) {
    return (
      <div className="w-full max-w-2xl mx-auto px-4 py-6 sm:py-8 text-center">
        <div className="bg-[#0c0e18]/90 border-2 border-[#242a3e] rounded-lg p-5 sm:p-8 max-w-lg mx-auto shadow-2xl backdrop-blur-sm">
          <div className="flex justify-center mb-3">
            <FlashEmblem size={48} variant="emblem" />
          </div>
          <h3 className="font-heading text-2xl sm:text-4xl text-white tracking-wide uppercase italic mb-1">
            Can you guess the secret character?
          </h3>
          <p className="font-tech text-xs sm:text-sm md:text-base text-gray-300 uppercase tracking-wider mb-5">
            Type any character from The CW's <span className="text-white font-bold">The Flash</span> to receive attribute clues.
          </p>

          <div className="grid grid-cols-3 gap-2 sm:gap-2.5 text-center text-xs bg-[#080910] p-3 sm:p-3.5 rounded-md border border-[#1e2333] font-tech font-bold uppercase tracking-wider">
            <div className="flex flex-col items-center gap-1.5">
              <span className="game-tile-correct inline-grid size-5 place-items-center rounded border"><Check className="match-symbol size-3.5" aria-hidden="true" /></span>
              <span className="text-gray-200 text-[11px] sm:text-xs">Exact Match</span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <span className="game-tile-partial inline-grid size-5 place-items-center rounded border"><Minus className="match-symbol size-3.5" aria-hidden="true" /></span>
              <span className="text-gray-200 text-[11px] sm:text-xs">Partial / Close</span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <span className="game-tile-incorrect inline-grid size-5 place-items-center rounded border"><X className="match-symbol size-3.5" aria-hidden="true" /></span>
              <span className="text-gray-200 text-[11px] sm:text-xs">No Match</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="guess-history">
      <div role="region" aria-label="Scrollable guess history" tabIndex={0} className="guess-grid-scroll custom-scrollbar">
        <div role="table" aria-label="Guess comparison history" className="guess-square-table">
          <div role="row" className="guess-square-row guess-square-headings">
            <div role="columnheader">Character</div>
            {columns.map(([label]) => <div role="columnheader" key={label}>{label}</div>)}
          </div>
          {[...comparisons].reverse().map((guess, index) => {
            const { character } = guess;
            const isNew = character.id === newestGuessId;
            const alias = character.aliases.find((name) => name.toLowerCase() !== character.name.toLowerCase());
            return (
              <div role="row" aria-label={`Guess ${comparisons.length - index}: ${character.name}`} key={character.id} className="guess-square-row guess-square-data">
                <div role="cell">
                  <div className={`guess-square-portrait ${isNew ? 'tile-flip tile-delay-0' : ''}`} title={alias ? `${character.name} · ${alias}` : character.name}>
                    <div aria-hidden="true" className="guess-square-photo">
                      <CharacterAvatar character={character} className="guess-square-avatar" />
                    </div>
                    <div className="guess-square-caption">
                      <span>{character.name}</span>
                      {alias && <small>{alias}</small>}
                    </div>
                  </div>
                </div>
                {columns.map(([label, key], column) => (
                  <AttributeTile key={key} label={label} comparison={guess[key]} delayIndex={column + 1} isNew={isNew} />
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

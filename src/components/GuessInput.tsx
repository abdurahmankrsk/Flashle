import React, { useState, useRef, useMemo, useEffect, useLayoutEffect } from 'react';
import { Search } from 'lucide-react';
import { CHARACTERS } from '../data/characters';
import type { FlashCharacter } from '../types/character';
import { searchCharacters } from '../utils/search';
import {
  clampSelectedIndex,
  reduceComboboxKey,
  type ComboboxKey,
} from '../utils/guessInputSelection';

interface GuessInputProps {
  guessedCharacterIds: string[];
  disabled: boolean;
  onGuess: (character: FlashCharacter) => void;
  maxGuesses: number;
  isWon?: boolean;
  sessionKey?: string;
  mode?: 'daily' | 'practice' | 'archive';
}

export const GuessInput: React.FC<GuessInputProps> = ({
  guessedCharacterIds,
  disabled,
  onGuess,
  maxGuesses,
  isWon = false,
  sessionKey,
  mode = 'daily',
}) => {
  const [prevSessionKey, setPrevSessionKey] = useState(sessionKey);
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isSubmittingRef = useRef(false);
  const submitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (prevSessionKey !== sessionKey) {
    setPrevSessionKey(sessionKey);
    setQuery('');
    setIsOpen(false);
    setSelectedIndex(0);
  }

  useEffect(() => {
    return () => {
      if (submitTimerRef.current !== null) {
        clearTimeout(submitTimerRef.current);
      }
    };
  }, []);

  // An outside tap can dismiss the mobile keyboard while keeping the matches available.
  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' && !containerRef.current?.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  // Filter candidates using smart ranked search
  const searchResults = useMemo(() => {
    return searchCharacters(CHARACTERS, query, guessedCharacterIds, 8);
  }, [query, guessedCharacterIds]);

  const filteredCharacters = useMemo(() => {
    return searchResults.map((r) => r.character);
  }, [searchResults]);

  const activeIndex = clampSelectedIndex(selectedIndex, filteredCharacters.length);
  const activeCharacter = filteredCharacters[activeIndex];
  const showSuggestions = isOpen && filteredCharacters.length > 0 && !disabled && !isWon;

  useEffect(() => {
    if (!showSuggestions || !activeCharacter || !listRef.current) return;
    const activeOption = listRef.current.querySelector<HTMLElement>(
      `#character-option-${activeCharacter.id}`
    );
    activeOption?.scrollIntoView?.({ block: 'nearest' });
  }, [showSuggestions, activeCharacter]);

  useLayoutEffect(() => {
    const anchor = containerRef.current;
    const list = listRef.current;
    if (!showSuggestions || !anchor || !list) return;

    const viewport = window.visualViewport;
    const updatePlacement = () => {
      const rect = anchor.getBoundingClientRect();
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);
      // Leave room for the dropdown gap and the edge of the visible viewport.
      const below = viewportBottom - rect.bottom - 14;
      const above = rect.top - viewportTop - 14;
      const openAbove = below < Math.min(list.scrollHeight, 160) && above > below;
      list.dataset.placement = openAbove ? 'above' : 'below';
      list.style.setProperty('--suggestion-space', `${Math.max(0, openAbove ? above : below)}px`);
    };

    updatePlacement();
    viewport?.addEventListener('resize', updatePlacement);
    viewport?.addEventListener('scroll', updatePlacement);
    window.addEventListener('resize', updatePlacement);
    window.addEventListener('scroll', updatePlacement, { passive: true });
    return () => {
      viewport?.removeEventListener('resize', updatePlacement);
      viewport?.removeEventListener('scroll', updatePlacement);
      window.removeEventListener('resize', updatePlacement);
      window.removeEventListener('scroll', updatePlacement);
    };
  }, [showSuggestions, searchResults]);

  // Handle keyboard events
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled || isWon || isSubmittingRef.current) return;

    if (
      e.key !== 'ArrowDown' &&
      e.key !== 'ArrowUp' &&
      e.key !== 'Enter' &&
      e.key !== 'Escape'
    ) {
      return;
    }

    if (e.key !== 'Escape') {
      e.preventDefault();
    }

    const { nextState, submitIndex } = reduceComboboxKey(
      { isOpen, selectedIndex: activeIndex },
      e.key as ComboboxKey,
      filteredCharacters.length
    );

    setIsOpen(nextState.isOpen);
    setSelectedIndex(nextState.selectedIndex);

    if (submitIndex !== null && filteredCharacters[submitIndex]) {
      submitSelection(filteredCharacters[submitIndex]);
    }
  };

  const submitSelection = (character: FlashCharacter) => {
    if (disabled || isWon || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    inputRef.current?.blur();
    setQuery('');
    setIsOpen(false);
    setSelectedIndex(0);
    onGuess(character);
    if (submitTimerRef.current !== null) {
      clearTimeout(submitTimerRef.current);
    }
    submitTimerRef.current = setTimeout(() => {
      submitTimerRef.current = null;
      isSubmittingRef.current = false;
    }, 500);
  };

  const currentAttempt = disabled
    ? Math.max(1, Math.min(guessedCharacterIds.length, maxGuesses))
    : Math.min(guessedCharacterIds.length + 1, maxGuesses);

  return (
    <div className="w-full max-w-2xl mx-auto px-3 sm:px-4 my-3 sm:my-6">
      {/* Guesses indicator pills */}
      <div className="flex items-center justify-between mb-2 sm:mb-2.5 font-tech font-extrabold text-xs sm:text-sm uppercase tracking-wider text-gray-300">
        <span>
          Attempt <span className="text-white text-base sm:text-lg font-black">{currentAttempt}</span> / {maxGuesses}
        </span>
        <div className="flex items-center gap-1.5 sm:gap-2">
          {Array.from({ length: maxGuesses }).map((_, i) => {
            const isFilled = i < guessedCharacterIds.length;
            const isCurrent = !disabled && i === guessedCharacterIds.length;
            const isWinningDot = isWon && i === guessedCharacterIds.length - 1;
            return (
              <span
                key={i}
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-[3px] transition-all duration-300 ${
                  isWinningDot
                    ? 'game-tile-correct border'
                    : isFilled
                    ? 'game-tile-incorrect border'
                    : isCurrent
                    ? 'game-tile-partial border'
                    : 'bg-[#181a26] border border-[#2b3046]'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* Input container */}
      <div ref={containerRef} className="relative w-full">
        <div
          className={`flex items-center bg-[#0d0f17]/95 border-2 rounded-[8px] transition-all duration-150 shadow-xl min-h-[50px] sm:min-h-[54px] ${
            disabled
              ? 'opacity-50 border-[#232738] cursor-not-allowed'
              : isOpen && filteredCharacters.length > 0
              ? 'border-[#dc2626] ring-2 ring-[#dc2626]/40'
              : 'border-[#2a3044] hover:border-[#3e4763] focus-within:border-[#dc2626]'
          }`}
        >
          <div className="pl-3 sm:pl-4 pr-1.5 sm:pr-2 text-gray-400 shrink-0">
            <Search className="w-5 h-5 text-gray-400" />
          </div>

          <input
            ref={inputRef}
            id="character-search-input"
            role="combobox"
            aria-label="Search character by name, alias, or actor"
            aria-autocomplete="list"
            aria-expanded={showSuggestions}
            aria-controls="character-suggestions-list"
            aria-activedescendant={
              showSuggestions && activeCharacter
                ? `character-option-${activeCharacter.id}`
                : undefined
            }
            type="text"
            value={query}
            disabled={disabled}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
              setIsOpen(true);
            }}
            onFocus={() => {
              if (query.trim().length > 0) setIsOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              disabled
                ? mode === 'daily'
                  ? 'Game finished for today!'
                  : 'Puzzle finished!'
                : 'Search character, alias (e.g. Vibe, Zoom)...'
            }
            className="w-full py-3 px-2 bg-transparent text-white placeholder-gray-500 font-body font-semibold text-base sm:text-lg outline-none disabled:cursor-not-allowed leading-normal"
            autoComplete="off"
            spellCheck="false"
          />

          {filteredCharacters.length > 0 && query.trim() && (
            <button
              type="button"
              disabled={disabled || isWon}
              onClick={() => {
                if (activeCharacter && !disabled && !isWon && !isSubmittingRef.current) {
                  submitSelection(activeCharacter);
                }
              }}
              className="mr-2 px-3 sm:px-4 py-2 min-h-[44px] min-w-[64px] bg-[#dc2626] hover:bg-[#ef4444] text-white font-tech font-bold text-xs sm:text-sm uppercase tracking-wider rounded-[6px] transition-transform active:scale-95 shadow-md cursor-pointer shrink-0 flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>Guess</span>
            </button>
          )}
        </div>

        {/* Autocomplete Dropdown with clear readable layout */}
        {showSuggestions && (
          <ul
            ref={listRef}
            id="character-suggestions-list"
            role="listbox"
            aria-label="Character suggestions"
            className="absolute left-0 right-0 top-full mt-1.5 data-[placement=above]:top-auto data-[placement=above]:bottom-full data-[placement=above]:mt-0 data-[placement=above]:mb-1.5 bg-[#0e101a] border-2 border-[#2b3046] rounded-[6px] shadow-2xl z-50 max-h-[min(60dvh,var(--suggestion-space))] sm:max-h-[min(20rem,var(--suggestion-space))] overflow-x-hidden overflow-y-auto overscroll-y-contain custom-scrollbar divide-y divide-[#1b1e2c]"
          >
            {searchResults.map((match, index) => {
              const char = match.character;
              const isSelected = index === activeIndex;
              const subtitleAlias = match.matchedAlias || (char.aliases.length > 0 ? char.aliases[0] : null);
              return (
                <li
                  key={char.id}
                  id={`character-option-${char.id}`}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setSelectedIndex(index)}
                  onClick={() => {
                    if (!disabled && !isWon && !isSubmittingRef.current) {
                      submitSelection(char);
                    }
                  }}
                  className={`px-3 py-2.5 sm:py-3 flex items-center justify-between cursor-pointer transition-colors min-h-[50px] ${
                    isSelected
                      ? 'bg-[#1e2338] text-white ring-1 ring-inset ring-[#ef4444]/40'
                      : 'hover:bg-[#161825] text-gray-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
                    {/* Character Portrait - Large, crisp, and high-definition */}
                    <div className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 rounded-[8px] overflow-hidden border-2 border-[#384364] bg-[#121422] shadow-md relative">
                      <img
                        src={`/characters/${char.id}.jpg`}
                        alt={char.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover object-[center_20%] select-none"
                        onError={(e) => {
                          const target = e.currentTarget;
                          target.style.display = 'none';
                          if (target.nextElementSibling) {
                            (target.nextElementSibling as HTMLElement).style.display = 'flex';
                          }
                        }}
                      />
                      <div
                        style={{ display: 'none' }}
                        className="w-full h-full items-center justify-center font-bold uppercase text-gray-200 font-tech text-base bg-[#181a28]"
                      >
                        {char.name.charAt(0)}
                      </div>
                    </div>

                    {/* Character Identity */}
                    <div className="flex flex-col text-left min-w-0 flex-1">
                      <div className="flex items-baseline flex-wrap gap-x-1.5 gap-y-0.5 min-w-0">
                        <span className="font-tech font-bold text-white text-base sm:text-lg tracking-wide break-words">
                          {char.name}
                        </span>
                        {subtitleAlias && char.name.toLowerCase() !== subtitleAlias.toLowerCase() && (
                          <span className="text-xs sm:text-sm text-[#fbbf24] font-tech font-semibold">
                            ({subtitleAlias})
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-gray-400 font-body truncate mt-0.5">
                        {char.actor}
                      </span>
                    </div>
                  </div>

                  {isSelected && (
                    <div className="shrink-0 ml-3 text-[#fbbf24] font-bold text-base sm:text-lg pr-1">
                      ▶
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

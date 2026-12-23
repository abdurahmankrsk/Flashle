import { describe, it, expect } from 'vitest';
import { CHARACTERS } from '../../data/characters';
import { cleanText, compactText, searchCharacters } from '../search';

describe('Character Search Normalization & Multi-Token Matching', () => {
  it('finds Ramsey Deacon (Kilg%re) when searching "kilgore" or "kilg%re"', () => {
    const byPlainSpelling = searchCharacters(CHARACTERS, 'kilgore');
    expect(byPlainSpelling.length).toBeGreaterThan(0);
    expect(byPlainSpelling[0].character.id).toBe('kilgore');
    expect(byPlainSpelling[0].score).toBe(100);
    expect(byPlainSpelling[0].matchedAlias).toBe('Kilg%re');

    const byStylizedSpelling = searchCharacters(CHARACTERS, 'kilg%re');
    expect(byStylizedSpelling.length).toBeGreaterThan(0);
    expect(byStylizedSpelling[0].character.id).toBe('kilgore');
  });

  it('does not turn standalone "%" punctuation into the letter "o"', () => {
    expect(cleanText('%')).toBe('');
    expect(compactText('%')).toBe('');
    expect(searchCharacters(CHARACTERS, '%')).toEqual([]);
  });

  it('strips parentheses when tokenizing names and aliases for word/initials matching', () => {
    expect(cleanText('Nora Allen (Speed Force)')).toBe('nora allen speed force');
    expect(cleanText('The Atom (Successor)')).toBe('the atom successor');

    const bySuccessor = searchCharacters(CHARACTERS, 'successor');
    expect(bySuccessor.length).toBeGreaterThan(0);
    expect(bySuccessor[0].character.id).toBe('ryan-choi');
    expect(bySuccessor[0].score).toBe(95);

    const byInitials = searchCharacters(CHARACTERS, 'nasf');
    expect(byInitials.some((r) => r.character.id === 'nora-allen-speed-force')).toBe(true);
  });

  it('matches non-contiguous multi-word queries across name and alias tokens', () => {
    const originalWells = searchCharacters(CHARACTERS, 'original wells');
    expect(originalWells.length).toBeGreaterThan(0);
    expect(originalWells[0].character.id).toBe('original-wells');

    const noraSpeed = searchCharacters(CHARACTERS, 'nora speed');
    expect(noraSpeed.length).toBeGreaterThan(0);
    expect(noraSpeed[0].character.id).toBe('nora-allen-speed-force');

    const drLightEarth2 = searchCharacters(CHARACTERS, 'dr light earth 2');
    expect(drLightEarth2.length).toBeGreaterThan(0);
    expect(drLightEarth2[0].character.id).toBe('dr-light-earth-2');
    expect(drLightEarth2[0].matchedAlias).toBe('Linda Park of Earth-2');
  });
});

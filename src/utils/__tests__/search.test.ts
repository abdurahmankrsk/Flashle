import { describe, it, expect } from 'vitest';
import { CHARACTERS } from '../../data/characters';
import { cleanText, compactText, searchCharacters } from '../search';

describe('Character Search Normalization & Multi-Token Matching', () => {
  it('finds Kilg%re (Ramsey Deacon) when searching "kilgore", "kilg%re", or "ramsey deacon"', () => {
    const byPlainSpelling = searchCharacters(CHARACTERS, 'kilgore');
    expect(byPlainSpelling.length).toBeGreaterThan(0);
    expect(byPlainSpelling[0].character.id).toBe('kilgore');
    expect(byPlainSpelling[0].character.name).toBe('Kilg%re');
    expect(byPlainSpelling[0].score).toBe(100);
    expect(byPlainSpelling[0].matchedAlias).toBeUndefined();

    const byStylizedSpelling = searchCharacters(CHARACTERS, 'kilg%re');
    expect(byStylizedSpelling.length).toBeGreaterThan(0);
    expect(byStylizedSpelling[0].character.id).toBe('kilgore');

    const byCivilianName = searchCharacters(CHARACTERS, 'ramsey deacon');
    expect(byCivilianName.length).toBeGreaterThan(0);
    expect(byCivilianName[0].character.id).toBe('kilgore');
    expect(byCivilianName[0].matchedAlias).toBe('Ramsey Deacon');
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

  it('ranks leading-"The" primary names first and avoids redundant matchedAlias overrides', () => {
    const flash = searchCharacters(CHARACTERS, 'flash');
    expect(flash[0].character.id).toBe('barry-allen');
    expect(flash[0].character.name).toBe('The Flash');
    expect(flash[0].matchedAlias).toBeUndefined();

    const atom = searchCharacters(CHARACTERS, 'atom');
    expect(atom[0].character.id).toBe('ray-palmer');
    expect(atom[0].character.name).toBe('The Atom');
    expect(atom[0].matchedAlias).toBeUndefined();

    const redDeath = searchCharacters(CHARACTERS, 'red death');
    expect(redDeath[0].character.id).toBe('red-death');
    expect(redDeath[0].matchedAlias).toBeUndefined();
    expect(redDeath[0].character.aliases[0]).toBe('Ryan Wilder');

    const jay = searchCharacters(CHARACTERS, 'jay garrick');
    expect(jay[0].character.id).toBe('jay-garrick');
    expect(jay[0].matchedAlias).toBeUndefined();
    expect(jay[1].character.id).toBe('hunter-zolomon');
    expect(jay[1].matchedAlias).toBe('Jay Garrick');

    const oliver = searchCharacters(CHARACTERS, 'oliver queen');
    expect(oliver[0].character.id).toBe('oliver-queen');
    expect(oliver[0].character.name).toBe('Green Arrow');
    expect(oliver[0].matchedAlias).toBe('Oliver Queen');

    const drLight = searchCharacters(CHARACTERS, 'dr light');
    expect(drLight[0].character.id).toBe('dr-light-earth-2');
    expect(drLight[0].matchedAlias).toBeUndefined();
    expect(drLight[0].character.aliases[0]).toBe('Linda Park of Earth-2');
  });

  it('ranks primary civilian-name and leading-word alias matches ahead of secondary or qualified variants', () => {
    const barry = searchCharacters(CHARACTERS, 'barry');
    expect(barry[0].character.id).toBe('barry-allen');
    expect(barry[0].character.name).toBe('The Flash');
    expect(barry[0].matchedAlias).toBe('Barry Allen');

    const oliver = searchCharacters(CHARACTERS, 'oliver');
    expect(oliver[0].character.id).toBe('oliver-queen');
    expect(oliver[0].character.name).toBe('Green Arrow');
    expect(oliver[0].matchedAlias).toBe('Oliver Queen');

    const kara = searchCharacters(CHARACTERS, 'kara');
    expect(kara[0].character.id).toBe('kara-danvers');
    expect(kara[0].character.name).toBe('Supergirl');
    expect(kara[0].matchedAlias).toBe('Kara Danvers');

    const golden = searchCharacters(CHARACTERS, 'golden');
    expect(golden[0].character.id).toBe('lisa-snart');
    expect(golden[0].matchedAlias).toBe('Golden Glider');
  });
});

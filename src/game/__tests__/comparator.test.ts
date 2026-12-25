import { describe, it, expect } from 'vitest';
import { CHARACTERS } from '../../data/characters';
import { compareGuess } from '../comparator';

function getCharacter(id: string) {
  const char = CHARACTERS.find((c) => c.id === id);
  if (!char) {
    throw new Error(`Character not found: ${id}`);
  }
  return char;
}

describe('Power Category Partial Matching', () => {
  it('matches electromagnetic, electrical, and light-spectrum powers as partial energy matches', () => {
    const allegra = getCharacter('allegra-garcia'); // Electromagnetic Energy
    const ultraviolet = getCharacter('ultraviolet'); // Ultraviolet Laser Projection
    const blackLightning = getCharacter('jefferson-pierce'); // Electrokinesis
    const blackout = getCharacter('farooq-gibran'); // Electricity Absorption / Drain
    const drLight = getCharacter('dr-light-earth-2'); // Starlight Photokinesis

    expect(compareGuess(allegra, ultraviolet).power.status).toBe('partial');
    expect(compareGuess(blackLightning, blackout).power.status).toBe('partial');
    expect(compareGuess(allegra, drLight).power.status).toBe('partial');
  });

  it('matches hypnotic and psychic powers with telepathy as partial mind matches', () => {
    const musicMeister = getCharacter('music-meister'); // Hypnotic Dream Trap / Reality Warping
    const spin = getCharacter('spencer-young'); // Meta-Tech Hypnotic Phone App
    const psych = getCharacter('psych-meta'); // Psychic Fear Hallucinations / Sage Force
    const grodd = getCharacter('gorilla-grodd'); // Telepathy

    expect(compareGuess(musicMeister, spin).power.status).toBe('partial');
    expect(compareGuess(musicMeister, grodd).power.status).toBe('partial');
    expect(compareGuess(psych, grodd).power.status).toBe('partial');
  });

  it('matches mirror, gold, acoustic, gravity, and combat power families as partial', () => {
    // Mirror Masters
    expect(compareGuess(getCharacter('eva-mcculloch'), getCharacter('sam-scudder')).power.status).toBe('partial');

    // Gold transmutation
    expect(compareGuess(getCharacter('goldface'), getCharacter('lisa-snart')).power.status).toBe('partial');

    // Acoustic / Sonic vibrations
    expect(compareGuess(getCharacter('izzy-bowin'), getCharacter('black-siren')).power.status).toBe('partial');

    // Gravity manipulation
    expect(compareGuess(getCharacter('chester-p-runk'), getCharacter('null-meta')).power.status).toBe('partial');

    // Martial arts / Peak combat
    expect(compareGuess(getCharacter('oliver-queen'), getCharacter('sara-lance')).power.status).toBe('partial');
    expect(compareGuess(getCharacter('sara-lance'), getCharacter('kate-kane')).power.status).toBe('partial');
  });

  it('does not falsely match unrelated power categories', () => {
    const barry = getCharacter('barry-allen'); // Super Speed
    const allegra = getCharacter('allegra-garcia'); // Electromagnetic Energy
    const grodd = getCharacter('gorilla-grodd'); // Telepathy
    const eva = getCharacter('eva-mcculloch'); // Mirror / Quantum Refraction

    expect(compareGuess(barry, allegra).power.status).toBe('incorrect');
    expect(compareGuess(allegra, grodd).power.status).toBe('incorrect');
    expect(compareGuess(eva, grodd).power.status).toBe('incorrect');
  });
});

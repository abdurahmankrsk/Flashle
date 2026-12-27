import { describe, it, expect, beforeEach } from 'vitest';
import {
  computeStreakSignature,
  generateStreakLink,
  isTokenAlreadyUsed,
  markTokenAsUsed,
  parseStreakTokenFromSearch,
  verifyStreakToken,
} from '../streakToken';

class LocalStorageMock {
  private store: Record<string, string> = {};

  clear() {
    this.store = {};
  }

  getItem(key: string): string | null {
    return this.store[key] !== undefined ? this.store[key] : null;
  }

  setItem(key: string, value: string) {
    this.store[key] = String(value);
  }

  removeItem(key: string) {
    delete this.store[key];
  }
}

const mockStorage = new LocalStorageMock();
Object.defineProperty(globalThis, 'localStorage', {
  value: mockStorage,
  configurable: true,
  writable: true,
});

describe('streakToken parsing and used-token storage', () => {
  beforeEach(() => {
    mockStorage.clear();
  });

  it('self-heals corrupted or non-array used-token storage instead of allowing infinite token reuse', () => {
    const link = generateStreakLink(81, true, 48);
    const sig = new URL(link).searchParams.get('sig')!;

    // Case 1: malformed JSON string
    localStorage.setItem('flashle_used_streak_tokens', '{not-valid-json');
    markTokenAsUsed(sig);
    expect(isTokenAlreadyUsed(sig)).toBe(true);

    // Case 2: valid JSON but not an array
    const link2 = generateStreakLink(82, false, 48);
    const sig2 = new URL(link2).searchParams.get('sig')!;
    localStorage.setItem('flashle_used_streak_tokens', '{"foo":"bar"}');
    markTokenAsUsed(sig2);
    expect(isTokenAlreadyUsed(sig2)).toBe(true);
  });

  it('parses ?win=0 and ?win=false as hasWin=false instead of true', () => {
    const exp = Date.now() + 3600_000;
    const sig = computeStreakSignature(81, exp, false);

    const withWinZero = parseStreakTokenFromSearch(`?streak=81&exp=${exp}&sig=${sig}&win=0`);
    expect(withWinZero?.valid).toBe(true);
    expect(withWinZero?.hasWin).toBe(false);

    const withWinFalse = parseStreakTokenFromSearch(`?streak=81&exp=${exp}&sig=${sig}&win=false`);
    expect(withWinFalse?.valid).toBe(true);
    expect(withWinFalse?.hasWin).toBe(false);
  });

  it('parses ?win, ?win=1, and ?win=true as hasWin=true', () => {
    const exp = Date.now() + 3600_000;
    const sig = computeStreakSignature(81, exp, true);

    expect(parseStreakTokenFromSearch(`?streak=81&exp=${exp}&sig=${sig}&win`)?.valid).toBe(true);
    expect(parseStreakTokenFromSearch(`?streak=81&exp=${exp}&sig=${sig}&win=1`)?.valid).toBe(true);
    expect(parseStreakTokenFromSearch(`?streak=81&exp=${exp}&sig=${sig}&win=true`)?.valid).toBe(true);
  });

  it('rejects streak or exp query params with trailing non-digit characters', () => {
    const exp = Date.now() + 3600_000;
    const sig = computeStreakSignature(81, exp, false);

    expect(parseStreakTokenFromSearch(`?streak=81abc&exp=${exp}&sig=${sig}`)).toBeNull();
    expect(parseStreakTokenFromSearch(`?streak=81.5&exp=${exp}&sig=${sig}`)).toBeNull();
    expect(parseStreakTokenFromSearch(`?streak=81&exp=${exp}xyz&sig=${sig}`)).toBeNull();
  });

  it('rejects non-integer or negative streak values in verifyStreakToken', () => {
    const exp = Date.now() + 3600_000;
    const negSig = computeStreakSignature(-1, exp, false);
    expect(verifyStreakToken(-1, exp, false, negSig)).toEqual({
      valid: false,
      reason: 'invalid_signature',
    });

    const floatSig = computeStreakSignature(1.5, exp, false);
    expect(verifyStreakToken(1.5, exp, false, floatSig)).toEqual({
      valid: false,
      reason: 'invalid_signature',
    });
  });
});

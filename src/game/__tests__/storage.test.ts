import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  getAllStoredGameStates,
  saveArchiveState,
  saveDailyState,
} from '../storage';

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

  get length() {
    return Object.keys(this.store).length;
  }

  key(index: number): string | null {
    const keys = Object.keys(this.store);
    return keys[index] ?? null;
  }
}

const mockStorage = new LocalStorageMock();
Object.defineProperty(globalThis, 'localStorage', {
  value: mockStorage,
  configurable: true,
  writable: true,
});

describe('getAllStoredGameStates', () => {
  beforeEach(() => {
    mockStorage.clear();
    vi.restoreAllMocks();
  });

  it('prefers active daily state over a stale archive entry for the same date', () => {
    saveArchiveState({
      date: '2026-12-18',
      dayNumber: 72,
      guesses: ['barry-allen'],
      status: 'won',
      completedIn: 'daily',
    });

    saveDailyState({
      date: '2026-12-18',
      dayNumber: 72,
      guesses: ['cisco-ramon'],
      status: 'playing',
    });

    const states = getAllStoredGameStates();
    expect(states['2026-12-18']).toEqual({
      date: '2026-12-18',
      dayNumber: 72,
      guesses: ['cisco-ramon'],
      status: 'playing',
    });
  });

  it('continues loading valid archive and daily states when one archive entry is corrupted', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    localStorage.setItem('flashle_archive_2026-12-15', '{invalid json');
    saveArchiveState({
      date: '2026-12-16',
      dayNumber: 70,
      guesses: ['caitlin-snow'],
      status: 'won',
      completedIn: 'archive',
    });
    saveDailyState({
      date: '2026-12-18',
      dayNumber: 72,
      guesses: ['joe-west'],
      status: 'playing',
    });

    const states = getAllStoredGameStates();
    expect(states['2026-12-15']).toBeUndefined();
    expect(states['2026-12-16']?.status).toBe('won');
    expect(states['2026-12-18']?.status).toBe('playing');
    expect(errorSpy).toHaveBeenCalled();
  });

  it('loads valid archive states even if the active daily state is corrupted', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    saveArchiveState({
      date: '2026-12-17',
      dayNumber: 71,
      guesses: ['wally-west'],
      status: 'lost',
      completedIn: 'daily',
    });
    localStorage.setItem('flashle_daily_state_v3', 'not-valid-json');

    const states = getAllStoredGameStates();
    expect(states['2026-12-17']?.status).toBe('lost');
    expect(errorSpy).toHaveBeenCalled();
  });
});

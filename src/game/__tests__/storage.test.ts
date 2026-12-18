import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  getActiveStreak,
  getAllStoredGameStates,
  INITIAL_STATS,
  recordGameResult,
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

describe('stale streak recovery', () => {
  beforeEach(() => {
    mockStorage.clear();
    vi.restoreAllMocks();
  });

  it('does not resurrect a broken older streak when recovering a win from yesterday', () => {
    const staleStats = {
      ...INITIAL_STATS,
      gamesPlayed: 5,
      gamesWon: 5,
      currentStreak: 5,
      maxStreak: 5,
      lastCompletedDate: '2026-12-10',
    };
    localStorage.setItem('flashle_stats_v1', JSON.stringify(staleStats));

    saveArchiveState({
      date: '2026-12-18',
      dayNumber: 72,
      guesses: ['barry-allen'],
      status: 'won',
      completedIn: 'daily',
      completedAt: '2026-12-18T12:00:00Z',
    });

    expect(getActiveStreak(staleStats, '2026-12-19')).toBe(1);

    const updated = recordGameResult(true, 3, '2026-12-19');
    expect(updated.currentStreak).toBe(2);
    expect(updated.maxStreak).toBe(5);
  });
});

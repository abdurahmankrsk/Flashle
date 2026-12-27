import { describe, it, expect, beforeEach } from 'vitest';
import { CHARACTERS } from '../../data/characters';
import { compareGuess } from '../comparator';
import {
  getDailyCharacter,
  getDailyCharacterForDate,
  getHistoricalPuzzles,
  HISTORICAL_DAILY_CHARACTERS,
} from '../daily';
import { generateShareText } from '../share';
import {
  getDaysDifference,
  recordGameResult,
  getActiveStreak,
  restoreStreak,
  loadArchiveState,
  saveArchiveState,
  INITIAL_STATS,
} from '../storage';
import {
  trackPuzzleStart,
  trackPuzzleComplete,
  trackShare,
} from '../../utils/analytics';
import { searchCharacters } from '../../utils/search';
import {
  generateStreakLink,
  verifyStreakToken,
  computeStreakSignature,
  markTokenAsUsed,
  isTokenAlreadyUsed,
} from '../../utils/streakToken';

// Setup in-memory localStorage polyfill for Node test environment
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
    return keys[index] || null;
  }
}

const mockStorage = new LocalStorageMock();
Object.defineProperty(globalThis, 'localStorage', {
  value: mockStorage,
  writable: true,
});

describe('Flash Character Database', () => {
  it('contains at least 100 distinct canonical CW Flash characters', () => {
    expect(CHARACTERS.length).toBeGreaterThanOrEqual(100);
  });

  it('has unique IDs and unique display names for every character', () => {
    const ids = CHARACTERS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);

    const names = CHARACTERS.map((c) => c.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });

  it('uses each character’s most well-known name as primary and civilian/secondary name first in aliases', () => {
    const byId = (id: string) => CHARACTERS.find((c) => c.id === id);

    expect(byId('barry-allen')?.name).toBe('The Flash');
    expect(byId('barry-allen')?.aliases[0]).toBe('Barry Allen');

    expect(byId('oliver-queen')?.name).toBe('Green Arrow');
    expect(byId('oliver-queen')?.aliases[0]).toBe('Oliver Queen');

    expect(byId('joe-west')?.name).toBe('Joe West');
    expect(byId('joe-west')?.aliases[0]).toBe('Detective West');

    expect(byId('jay-garrick')?.name).toBe('Jay Garrick');
    expect(byId('jay-garrick')?.aliases[0]).toBe('The Flash of Earth-3');

    expect(byId('wally-west')?.name).toBe('Kid Flash');
    expect(byId('wally-west')?.aliases[0]).toBe('Wally West');

    expect(byId('cisco-ramon')?.name).toBe('Cisco Ramon');
    expect(byId('cisco-ramon')?.aliases[0]).toBe('Vibe');

    expect(byId('ralph-dibny')?.name).toBe('Ralph Dibny');
    expect(byId('ralph-dibny')?.aliases[0]).toBe('Elongated Man');

    expect(byId('jesse-wells')?.name).toBe('Jesse Quick');
    expect(byId('jesse-wells')?.aliases[0]).toBe('Jesse Wells');

    expect(byId('nora-west-allen')?.name).toBe('XS');
    expect(byId('nora-west-allen')?.aliases[0]).toBe('Nora West-Allen');

    expect(byId('bart-allen')?.name).toBe('Impulse');
    expect(byId('bart-allen')?.aliases[0]).toBe('Bart Allen');

    expect(byId('ray-palmer')?.name).toBe('The Atom');
    expect(byId('ray-palmer')?.aliases[0]).toBe('Ray Palmer');

    expect(byId('eva-mcculloch')?.name).toBe('Mirror Monarch');
    expect(byId('eva-mcculloch')?.aliases[0]).toBe('Eva McCulloch');

    expect(byId('mark-blaine')?.name).toBe('Chillblaine');
    expect(byId('mark-blaine')?.aliases[0]).toBe('Mark Blaine');

    expect(byId('lisa-snart')?.name).toBe('Lisa Snart');
    expect(byId('lisa-snart')?.aliases[0]).toBe('Golden Glider');

    expect(byId('julian-albert')?.name).toBe('Julian Albert');
    expect(byId('julian-albert')?.aliases[0]).toBe('Doctor Alchemy');
  });

  it('has valid seasons (between 1 and 9) for all characters', () => {
    CHARACTERS.forEach((char) => {
      expect(char.firstSeason).toBeGreaterThanOrEqual(1);
      expect(char.firstSeason).toBeLessThanOrEqual(9);
      expect(char.seasons.length).toBeGreaterThan(0);
      char.seasons.forEach((s) => {
        expect(s).toBeGreaterThanOrEqual(1);
        expect(s).toBeLessThanOrEqual(9);
      });
      expect(char.seasons).toContain(char.firstSeason);
    });
  });

  it('has valid alignments and species', () => {
    const validAlignments = ['Hero', 'Villain', 'Anti-Hero', 'Neutral'];
    const validSpecies = [
      'Human',
      'Metahuman',
      'Kryptonian',
      'Gorilla',
      'Shark-Human',
      'Artificial / AI',
      'Cosmic / Entity',
      'Avatar / Entity',
    ];
    CHARACTERS.forEach((char) => {
      expect(validAlignments).toContain(char.alignment);
      expect(validSpecies).toContain(char.species);
      expect(char.name.trim().length).toBeGreaterThan(0);
      expect(char.actor.trim().length).toBeGreaterThan(0);
      expect(char.role.trim().length).toBeGreaterThan(0);
    });
  });

  it('assigns every character a valid, balanced difficulty (Easy, Medium, Hard, Very Hard)', () => {
    const validDiffs = ['Easy', 'Medium', 'Hard', 'Very Hard'];
    CHARACTERS.forEach((char) => {
      expect(validDiffs).toContain(char.difficulty);
    });
    const easy = CHARACTERS.filter((c) => c.difficulty === 'Easy');
    const med = CHARACTERS.filter((c) => c.difficulty === 'Medium');
    const hard = CHARACTERS.filter((c) => c.difficulty === 'Hard');
    const veryHard = CHARACTERS.filter((c) => c.difficulty === 'Very Hard');

    // Verify healthy distribution across all difficulties
    expect(easy.length).toBeGreaterThanOrEqual(15);
    expect(med.length).toBeGreaterThanOrEqual(30);
    expect(hard.length).toBeGreaterThanOrEqual(40);
    expect(veryHard.length).toBe(7);
  });
});

describe('Attribute Comparator', () => {
  const barry = CHARACTERS.find((c) => c.id === 'barry-allen')!;
  const wally = CHARACTERS.find((c) => c.id === 'wally-west')!;
  const zoom = CHARACTERS.find((c) => c.id === 'hunter-zolomon')!;
  const iris = CHARACTERS.find((c) => c.id === 'iris-west-allen')!;
  const snart = CHARACTERS.find((c) => c.id === 'leonard-snart')!;
  const khione = CHARACTERS.find((c) => c.id === 'khione')!;

  it('returns all green when guessing the exact secret character', () => {
    const result = compareGuess(barry, barry);
    expect(result.isCorrect).toBe(true);
    expect(result.gender.status).toBe('correct');
    expect(result.species.status).toBe('correct');
    expect(result.alignment.status).toBe('correct');
    expect(result.speedster.status).toBe('correct');
    expect(result.firstSeason.status).toBe('correct');
    expect(result.firstSeason.direction).toBe('equal');
    expect(result.earth.status).toBe('correct');
    expect(result.teams.status).toBe('correct');
  });

  it('correctly compares Barry (S1 Hero Speedster) with Wally (S2 Hero Speedster)', () => {
    const result = compareGuess(wally, barry);
    expect(result.isCorrect).toBe(false);
    expect(result.gender.status).toBe('correct');
    expect(result.species.status).toBe('correct');
    expect(result.alignment.status).toBe('correct');
    expect(result.speedster.status).toBe('correct');
    expect(result.firstSeason.status).toBe('partial');
    expect(result.firstSeason.direction).toBe('lower');
  });

  it('correctly compares Barry (Hero Speedster) with Zoom (Villain Speedster S2)', () => {
    const result = compareGuess(zoom, barry);
    expect(result.isCorrect).toBe(false);
    expect(result.alignment.status).toBe('incorrect');
    expect(result.speedster.status).toBe('correct');
    expect(result.earth.status).toBe('incorrect');
    expect(zoom.teams).toContain("Zoom's Meta Army");
    expect(zoom.teams).not.toContain("Rogues");
  });

  it('correctly compares Barry with Iris (Non-speedster human)', () => {
    const result = compareGuess(iris, barry);
    expect(result.gender.status).toBe('incorrect');
    expect(result.speedster.status).toBe('incorrect');
    expect(result.species.status).toBe('incorrect');
    expect(result.firstSeason.status).toBe('correct');
  });

  it('handles Anti-Hero partial match with Hero', () => {
    const result = compareGuess(snart, barry);
    expect(result.alignment.status).toBe('partial');
  });

  it('indicates higher direction when secret debuted later', () => {
    const result = compareGuess(barry, khione);
    expect(result.firstSeason.direction).toBe('higher');
    expect(result.firstSeason.status).toBe('incorrect');
  });

  it('detects partial team matches when sharing a team', () => {
    const result1 = compareGuess(snart, barry);
    expect(result1.teams.status).toBe('incorrect');

    const result2 = compareGuess(wally, barry);
    expect(result2.teams.status).toBe('partial');
  });
});

describe('Daily Puzzle Determinism & Archive Mode', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns identical character for the same date', () => {
    const date1 = new Date('2026-10-08T08:00:00Z');
    const date2 = new Date('2026-10-08T18:00:00Z');
    const puzzle1 = getDailyCharacter(date1);
    const puzzle2 = getDailyCharacter(date2);

    expect(puzzle1.character.id).toBe(puzzle2.character.id);
    expect(puzzle1.dayNumber).toBe(puzzle2.dayNumber);
    expect(puzzle1.dateString).toBe(puzzle2.dateString);
  });

  it('reproduces historical puzzles accurately for any past date string', () => {
    const past = getDailyCharacterForDate('2026-10-08');
    expect(past.dayNumber).toBe(1);
    expect(past.dateString).toBe('2026-10-08');
    expect(past.character).toBeDefined();
    expect(past.character.name.length).toBeGreaterThan(0);
  });

  it('pins Days 46 through 57 canonically in historical mappings', () => {
    expect(HISTORICAL_DAILY_CHARACTERS[46]).toBe('hunter-zolomon');
    const puzzle46 = getDailyCharacter(new Date('2026-11-22T12:00:00Z'));
    expect(puzzle46.dayNumber).toBe(46);
    expect(puzzle46.character.id).toBe('hunter-zolomon');

    expect(HISTORICAL_DAILY_CHARACTERS[47]).toBe('cisco-ramon');
    const puzzle47 = getDailyCharacter(new Date('2026-11-23T12:00:00Z'));
    expect(puzzle47.dayNumber).toBe(47);
    expect(puzzle47.character.id).toBe('cisco-ramon');

    expect(HISTORICAL_DAILY_CHARACTERS[48]).toBe('jefferson-jackson');
    const puzzle48 = getDailyCharacter(new Date('2026-11-24T12:00:00Z'));
    expect(puzzle48.dayNumber).toBe(48);
    expect(puzzle48.character.id).toBe('jefferson-jackson');

    expect(HISTORICAL_DAILY_CHARACTERS[49]).toBe('null-meta');
    const puzzle49 = getDailyCharacter(new Date('2026-11-25T12:00:00Z'));
    expect(puzzle49.dayNumber).toBe(49);
    expect(puzzle49.character.id).toBe('null-meta');

    expect(HISTORICAL_DAILY_CHARACTERS[50]).toBe('kara-danvers');
    const puzzle50 = getDailyCharacter(new Date('2026-11-26T12:00:00Z'));
    expect(puzzle50.dayNumber).toBe(50);
    expect(puzzle50.character.id).toBe('kara-danvers');

    expect(HISTORICAL_DAILY_CHARACTERS[51]).toBe('jaco-birch');
    const puzzle51 = getDailyCharacter(new Date('2026-11-27T12:00:00Z'));
    expect(puzzle51.dayNumber).toBe(51);
    expect(puzzle51.character.id).toBe('jaco-birch');

    expect(HISTORICAL_DAILY_CHARACTERS[52]).toBe('caitlin-snow');
    const puzzle52 = getDailyCharacter(new Date('2026-11-28T12:00:00Z'));
    expect(puzzle52.dayNumber).toBe(52);
    expect(puzzle52.character.id).toBe('caitlin-snow');

    expect(HISTORICAL_DAILY_CHARACTERS[53]).toBe('mark-blaine');
    const puzzle53 = getDailyCharacter(new Date('2026-11-29T12:00:00Z'));
    expect(puzzle53.dayNumber).toBe(53);
    expect(puzzle53.character.id).toBe('mark-blaine');

    expect(HISTORICAL_DAILY_CHARACTERS[54]).toBe('deon-owens');
    const puzzle54 = getDailyCharacter(new Date('2026-11-30T12:00:00Z'));
    expect(puzzle54.dayNumber).toBe(54);
    expect(puzzle54.character.id).toBe('deon-owens');

    expect(HISTORICAL_DAILY_CHARACTERS[55]).toBe('nora-allen-speed-force');
    const puzzle55 = getDailyCharacter(new Date('2026-12-01T12:00:00Z'));
    expect(puzzle55.dayNumber).toBe(55);
    expect(puzzle55.character.id).toBe('nora-allen-speed-force');

    expect(HISTORICAL_DAILY_CHARACTERS[56]).toBe('rag-doll');
    const puzzle56 = getDailyCharacter(new Date('2026-12-02T12:00:00Z'));
    expect(puzzle56.dayNumber).toBe(56);
    expect(puzzle56.character.id).toBe('rag-doll');

    expect(HISTORICAL_DAILY_CHARACTERS[57]).toBe('killer-frost');
    const puzzle57 = getDailyCharacter(new Date('2026-12-03T12:00:00Z'));
    expect(puzzle57.dayNumber).toBe(57);
    expect(puzzle57.character.id).toBe('killer-frost');
  });

  it('generates reverse chronological historical puzzle list up to current date', () => {
    const currentDate = new Date('2026-10-10T12:00:00Z');
    const puzzles = getHistoricalPuzzles(currentDate);
    expect(puzzles.length).toBe(3); // Day 1, Day 2, Day 3
    expect(puzzles[0].dayNumber).toBe(3);
    expect(puzzles[1].dayNumber).toBe(2);
    expect(puzzles[2].dayNumber).toBe(1);
    expect(puzzles[0].isToday).toBe(true);
    expect(puzzles[1].isToday).toBe(false);
  });

  it('isolates archive state in localStorage without modifying daily state', () => {
    const testDate = '2026-10-08';
    const state = loadArchiveState(testDate, 1);
    expect(state.guesses).toEqual([]);
    expect(state.status).toBe('playing');

    saveArchiveState({
      date: testDate,
      dayNumber: 1,
      guesses: ['barry-allen'],
      status: 'won',
    });

    const loaded = loadArchiveState(testDate, 1);
    expect(loaded.status).toBe('won');
    expect(loaded.guesses).toContain('barry-allen');
  });
});

describe('Streak Tracking & Calendar Edge Cases', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('calculates calendar day differences accurately without timezone errors', () => {
    expect(getDaysDifference('2026-10-08', '2026-10-09')).toBe(1);
    expect(getDaysDifference('2026-10-08', '2026-10-10')).toBe(2);
    expect(getDaysDifference('2026-10-08', '2026-10-08')).toBe(0);
  });

  it('initializes streak to 1 on first daily puzzle win', () => {
    const stats = recordGameResult(true, 3, '2026-10-08');
    expect(stats.gamesPlayed).toBe(1);
    expect(stats.gamesWon).toBe(1);
    expect(stats.currentStreak).toBe(1);
    expect(stats.maxStreak).toBe(1);
    expect(stats.guessDistribution[3]).toBe(1);
  });

  it('does not increment streak twice when replaying on the same calendar day', () => {
    recordGameResult(true, 3, '2026-10-08');
    const repeated = recordGameResult(true, 2, '2026-10-08');
    expect(repeated.gamesPlayed).toBe(1);
    expect(repeated.currentStreak).toBe(1);
  });

  it('allows upgrading same-day result from a loss to a win when replaying', () => {
    // Player lost first attempt
    recordGameResult(false, 8, '2026-10-08');
    // Player resets and wins on retry
    const upgraded = recordGameResult(true, 4, '2026-10-08');
    expect(upgraded.currentStreak).toBe(1);
    expect(upgraded.gamesWon).toBe(1);
  });

  it('keeps a loss at zero the next day even with older wins', () => {
    recordGameResult(true, 3, '2026-10-08');
    const loss = recordGameResult(false, 8, '2026-10-09');

    expect(getActiveStreak(loss, '2026-10-10')).toBe(0);
    const nextWin = recordGameResult(true, 4, '2026-10-10');
    expect(nextWin.currentStreak).toBe(1);
    expect(nextWin.maxStreak).toBe(1);
  });

  it('counts a successful retry exactly once even with older wins', () => {
    recordGameResult(true, 3, '2026-10-08');
    recordGameResult(false, 8, '2026-10-09');
    const retry = recordGameResult(true, 4, '2026-10-09');

    expect(retry.gamesPlayed).toBe(2);
    expect(retry.gamesWon).toBe(2);
    expect(retry.guessDistribution[4]).toBe(1);
    expect(recordGameResult(true, 2, '2026-10-09')).toEqual(retry);
  });

  it('increments streak on consecutive calendar day win', () => {
    recordGameResult(true, 3, '2026-10-08');
    const day2 = recordGameResult(true, 4, '2026-10-09');
    expect(day2.gamesPlayed).toBe(2);
    expect(day2.gamesWon).toBe(2);
    expect(day2.currentStreak).toBe(2);
    expect(day2.maxStreak).toBe(2);

    const day3 = recordGameResult(true, 2, '2026-10-10');
    expect(day3.currentStreak).toBe(3);
    expect(day3.maxStreak).toBe(3);
  });

  it('resets current streak to 1 on win after missing a calendar day, while preserving maxStreak', () => {
    recordGameResult(true, 3, '2026-10-08');
    recordGameResult(true, 4, '2026-10-09'); // Streak = 2

    // Player skips 2026-10-10 and plays on 2026-10-11
    const day4 = recordGameResult(true, 2, '2026-10-11');
    expect(day4.currentStreak).toBe(1);
    expect(day4.maxStreak).toBe(2); // Best preserved!
  });

  it('resets current streak to 0 on a daily puzzle loss', () => {
    recordGameResult(true, 3, '2026-10-08');
    recordGameResult(true, 4, '2026-10-09'); // Streak = 2

    const lostDay = recordGameResult(false, 8, '2026-10-10');
    expect(lostDay.currentStreak).toBe(0);
    expect(lostDay.maxStreak).toBe(2);
    expect(lostDay.gamesWon).toBe(2);
    expect(lostDay.gamesPlayed).toBe(3);
    // Crucial: getActiveStreak must evaluate to 0, not resurrect to 2 because yesterday was won!
    expect(getActiveStreak(lostDay, '2026-10-10')).toBe(0);
  });

  it('evaluates active streak status accurately via getActiveStreak', () => {
    const stats = {
      ...INITIAL_STATS,
      gamesPlayed: 3,
      gamesWon: 3,
      currentStreak: 3,
      maxStreak: 3,
      lastCompletedDate: '2026-10-08',
    };

    // If today is same day or yesterday, streak is still alive
    expect(getActiveStreak(stats, '2026-10-08')).toBe(3);
    expect(getActiveStreak(stats, '2026-10-09')).toBe(3);

    // If today is 2 days later, streak has lapsed
    expect(getActiveStreak(stats, '2026-10-11')).toBe(0);
  });

  it('restores streak to specified count and ensures active streak continuity', () => {
    // Player lost streak (stats is empty or streak 0)
    const today = '2026-10-14';
    const restored = restoreStreak(7, today, false);

    expect(restored.currentStreak).toBe(7);
    expect(restored.maxStreak).toBe(7);
    expect(restored.gamesPlayed).toBeGreaterThanOrEqual(7);
    expect(restored.gamesWon).toBeGreaterThanOrEqual(7);
    expect(restored.lastCompletedDate).toBe('2026-10-13');

    // getActiveStreak returns 7 for today
    expect(getActiveStreak(restored, today)).toBe(7);

    // Winning today's game advances streak to 8
    const afterWin = recordGameResult(true, 3, today);
    expect(afterWin.currentStreak).toBe(8);
    expect(afterWin.maxStreak).toBe(8);
    expect(afterWin.lastCompletedDate).toBe(today);
  });

  it('restores streak when today was already won', () => {
    const today = '2026-10-14';
    const restored = restoreStreak(7, today, true);

    expect(restored.currentStreak).toBe(7);
    expect(restored.lastCompletedDate).toBe(today);
    expect(getActiveStreak(restored, today)).toBe(7);
  });

  it('preserves streak into next calendar day when restored with isTodayWon = true', () => {
    localStorage.clear();
    const today = '2026-10-22';
    const tomorrow = '2026-10-23';
    const restored = restoreStreak(14, today, true);

    expect(restored.currentStreak).toBe(14);
    expect(restored.lastCompletedDate).toBe(today);
    expect(getActiveStreak(restored, today)).toBe(14);

    // Tomorrow morning before playing:
    expect(getActiveStreak(restored, tomorrow)).toBe(14);

    // Tomorrow winning advances to 15:
    const tomorrowWin = recordGameResult(true, 2, tomorrow);
    expect(tomorrowWin.currentStreak).toBe(15);
  });

  it('resets active streak to 0 without fabricating a yesterday win', () => {
    const today = '2026-10-14';
    const yesterday = '2026-10-13';

    const reset = restoreStreak(0, today, false);

    expect(reset.currentStreak).toBe(0);
    expect(getActiveStreak(reset, today)).toBe(0);
    expect(loadArchiveState(yesterday, 0).status).toBe('playing');

    // Winning today starts a fresh 1-day streak rather than jumping to 2
    const afterWin = recordGameResult(true, 3, today);
    expect(afterWin.currentStreak).toBe(1);
  });

  it('resets active streak to 0 even when yesterday was previously won', () => {
    const today = '2026-10-14';
    const yesterday = '2026-10-13';

    // Simulate an existing daily win yesterday in both daily state and archive
    recordGameResult(true, 2, yesterday);
    saveArchiveState({
      date: yesterday,
      dayNumber: 6,
      guesses: ['barry-allen', 'clark-kent'],
      status: 'won',
      completedIn: 'daily',
      completedAt: '2026-10-13T12:00:00Z',
    });
    localStorage.setItem(
      'flashle_daily_state_v3',
      JSON.stringify({
        date: yesterday,
        dayNumber: 6,
        guesses: ['barry-allen', 'clark-kent'],
        status: 'won',
        completedIn: 'daily',
      })
    );

    const reset = restoreStreak(0, today, false);

    expect(reset.currentStreak).toBe(0);
    expect(getActiveStreak(reset, today)).toBe(0);
    // Yesterday's archive completion record is preserved without counting toward daily streak
    expect(loadArchiveState(yesterday, 6).status).toBe('won');
    expect(loadArchiveState(yesterday, 6).completedIn).toBe('archive');

    // Winning today starts at 1, not 2
    const afterWin = recordGameResult(true, 4, today);
    expect(afterWin.currentStreak).toBe(1);
  });

  it('restores a 1-day streak when today is won without inflating it to 2', () => {
    const today = '2026-10-14';
    const tomorrow = '2026-10-15';

    const restored = restoreStreak(1, today, true);

    expect(restored.currentStreak).toBe(1);
    expect(restored.lastCompletedDate).toBe(today);
    expect(getActiveStreak(restored, today)).toBe(1);
    expect(getActiveStreak(restored, tomorrow)).toBe(1);

    // Winning tomorrow advances from 1 to 2
    const tomorrowWin = recordGameResult(true, 3, tomorrow);
    expect(tomorrowWin.currentStreak).toBe(2);
  });

  it('preserves existing guess history when restoring streak on an already-won day', () => {
    const today = '2026-10-14';
    const existingGuesses = ['barry-allen', 'cisco-ramon', 'kristen-kramer'];
    saveArchiveState({
      date: today,
      dayNumber: 7,
      guesses: existingGuesses,
      status: 'won',
      completedIn: 'daily',
      completedAt: '2026-10-14T12:00:00Z',
    });

    const restored = restoreStreak(7, today, true);

    expect(restored.currentStreak).toBe(7);
    expect(getActiveStreak(restored, today)).toBe(7);
    expect(loadArchiveState(today, 7).guesses).toEqual(existingGuesses);
  });

  it.each(['daily', 'archive'] as const)('uses the saved %s mode for undated wins', (completedIn) => {
    saveArchiveState({
      date: '2026-10-08',
      dayNumber: 1,
      guesses: ['martin-stein'],
      status: 'won',
      completedIn,
    });

    expect(getActiveStreak(INITIAL_STATS, '2026-10-09')).toBe(completedIn === 'daily' ? 1 : 0);
  });

  it('keeps a late archive win out of the daily streak', () => {
    saveArchiveState({
      date: '2026-10-08',
      dayNumber: 1,
      guesses: ['martin-stein'],
      status: 'won',
      completedAt: '2026-10-08T22:00:00Z', // Midnight on Oct 9 in Sarajevo
    });

    expect(getActiveStreak(INITIAL_STATS, '2026-10-09')).toBe(0);
    expect(recordGameResult(true, 3, '2026-10-09').currentStreak).toBe(1);
  });

  it('does not bridge a missed day by solving it in the archive', () => {
    recordGameResult(true, 3, '2026-10-08');
    saveArchiveState({
      date: '2026-10-09',
      dayNumber: 2,
      guesses: ['rag-doll'],
      status: 'won',
      completedAt: '2026-10-10T12:00:00Z',
    });

    expect(recordGameResult(true, 3, '2026-10-10').currentStreak).toBe(1);
  });

  it('recovers an archived daily win made just after Sarajevo midnight', () => {
    saveArchiveState({
      date: '2026-10-09',
      dayNumber: 2,
      guesses: ['rag-doll'],
      status: 'won',
      completedAt: '2026-10-08T22:00:01Z',
    });

    expect(getActiveStreak(INITIAL_STATS, '2026-10-10')).toBe(1);
  });

  it('detects yesterday win and preserves active streak', () => {
    localStorage.clear();
    // Mock yesterday win in localStorage
    localStorage.setItem(
      'flashle_daily_state_v3',
      JSON.stringify({ date: '2026-10-08', status: 'won', guesses: ['barry-allen'] })
    );

    const initialStats = {
      gamesPlayed: 1,
      gamesWon: 1,
      currentStreak: 0,
      maxStreak: 0,
      guessDistribution: { 1: 1, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0 },
    };

    const streak = getActiveStreak(initialStats, '2026-10-09');
    expect(streak).toBe(1);

    // If won today as well, streak becomes 2
    const resultStats = recordGameResult(true, 3, '2026-10-09');
    expect(resultStats.currentStreak).toBe(2);
  });
});

describe('Analytics Event Dispatcher', () => {
  it('does not crash and handles events gracefully in all environments', () => {
    expect(() => {
      trackPuzzleStart('daily', 'Easy', 1);
      trackPuzzleStart('practice', 'Medium');
      trackPuzzleComplete('daily', true, 4, 'Easy', 1);
      trackShare('daily', 'clipboard', true);
    }).not.toThrow();
  });
});

describe('Share Results Formatter', () => {
  it('does not leak the character name in share text', () => {
    const barry = CHARACTERS.find((c) => c.id === 'barry-allen')!;
    const wally = CHARACTERS.find((c) => c.id === 'wally-west')!;
    const comp1 = compareGuess(wally, barry);
    const comp2 = compareGuess(barry, barry);

    const shareText = generateShareText(42, [comp1, comp2], true, 8, 'Medium');

    expect(shareText).toContain('⚡ Flashle #0042 [Medium] — 2/8');
    expect(shareText).not.toContain('Barry');
    expect(shareText).not.toContain('Wally');
    expect(shareText).toContain('🟩');
    expect(shareText).toContain('Tachyons synchronized in 2 guesses! ⚡');
    expect(shareText).toContain('Think you know The Flash?');
  });

  it('formats loss share text correctly without revealing secret', () => {
    const barry = CHARACTERS.find((c) => c.id === 'barry-allen')!;
    const wally = CHARACTERS.find((c) => c.id === 'wally-west')!;
    const comp = compareGuess(wally, barry);
    const lossShare = generateShareText(42, [comp], false, 8, 'Hard');

    expect(lossShare).toContain('⚡ Flashle #0042 [Hard] — X/8');
    expect(lossShare).not.toContain('Barry');
    expect(lossShare).toContain('Ran out of tachyons! 🥀');
    expect(lossShare).toContain('Think you know The Flash?');
  });

  it('formats archive mode share text with archive header', () => {
    const barry = CHARACTERS.find((c) => c.id === 'barry-allen')!;
    const comp = compareGuess(barry, barry);
    const archiveShare = generateShareText(25, [comp], true, 8, 'Medium', 'archive');

    expect(archiveShare).toContain('⚡ Flashle Archive #0025 [Medium] — 1/8');
    expect(archiveShare).toContain('Tachyons synchronized in 1 guess! ⚡');
  });

  it('formats practice mode share text with practice header', () => {
    const barry = CHARACTERS.find((c) => c.id === 'barry-allen')!;
    const comp = compareGuess(barry, barry);
    const practiceShare = generateShareText(0, [comp], true, 8, 'Hard', 'practice');

    expect(practiceShare).toContain('⚡ Flashle Practice [Hard] — 1/8');
    expect(practiceShare).toContain('Tachyons synchronized in 1 guess! ⚡');
  });
});

describe('Kristen Kramer Character Specification', () => {
    it('includes Kristen Kramer with Hard difficulty and accurate metahuman traits', () => {
      const kramer = CHARACTERS.find((c) => c.id === 'kristen-kramer');
      expect(kramer).toBeDefined();
      expect(kramer?.name).toBe('Kristen Kramer');
      expect(kramer?.difficulty).toBe('Hard');
      expect(kramer?.power).toBe('Power Mimicry');
      expect(kramer?.species).toBe('Metahuman');
      expect(kramer?.alignment).toBe('Hero');
      expect(kramer?.speedster).toBe(false);
      expect(kramer?.firstSeason).toBe(7);
      expect(kramer?.seasons).toEqual([7, 8, 9]);
      expect(kramer?.teams).toContain('CCPD');
      expect(kramer?.actor).toBe('Carmen Moore');
    });
  });

  describe('Search Matching & Ranking', () => {
    it('prominently returns H.R. Wells as top result when searching "hr"', () => {
      const results = searchCharacters(CHARACTERS, 'hr');
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].character.id).toBe('hr-wells');
      expect(results[0].character.name).toBe('H.R. Wells');
    });

    it('matches H.R. Wells when searching punctuated "h.r."', () => {
      const results = searchCharacters(CHARACTERS, 'h.r.');
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].character.id).toBe('hr-wells');
    });

    it('returns H.R. Wells among top Harrison variants when searching "harr"', () => {
      const results = searchCharacters(CHARACTERS, 'harr');
      const ids = results.map((r) => r.character.id);
      expect(ids).toContain('hr-wells');
      expect(ids).toContain('harry-wells');
    });

    it('finds Kristen Kramer when searching "kramer" or "captain kramer"', () => {
      const byLastName = searchCharacters(CHARACTERS, 'kramer');
      expect(byLastName.some((r) => r.character.id === 'kristen-kramer')).toBe(true);

      const byTitle = searchCharacters(CHARACTERS, 'captain kramer');
      expect(byTitle.length).toBeGreaterThan(0);
      expect(byTitle[0].character.id).toBe('kristen-kramer');
    });

    it('finds Red Death and Batwoman when searching "red death", "batwoman", or "ryan wilder"', () => {
      const byVillainName = searchCharacters(CHARACTERS, 'red death');
      expect(byVillainName.length).toBeGreaterThan(0);
      expect(byVillainName[0].character.id).toBe('red-death');

      const byRealName = searchCharacters(CHARACTERS, 'ryan wilder');
      expect(byRealName.length).toBeGreaterThan(0);
      const ryanIds = byRealName.map((m) => m.character.id);
      expect(ryanIds).toContain('red-death');
      expect(ryanIds).toContain('ryan-wilder');

      const byBatwoman = searchCharacters(CHARACTERS, 'batwoman');
      expect(byBatwoman.length).toBeGreaterThan(0);
      const batwomanIds = byBatwoman.map((m) => m.character.id);
      expect(batwomanIds).toContain('kate-kane');
      expect(batwomanIds).toContain('ryan-wilder');
    });

    it('seamlessly matches honorific variants like "doctor light", "doctor snow", and "prof stein"', () => {
      const docLight = searchCharacters(CHARACTERS, 'doctor light');
      expect(docLight.length).toBeGreaterThan(0);
      expect(docLight[0].character.id).toBe('dr-light-earth-2');

      const drLight = searchCharacters(CHARACTERS, 'dr light');
      expect(drLight.length).toBeGreaterThan(0);
      expect(drLight[0].character.id).toBe('dr-light-earth-2');

      const docSnow = searchCharacters(CHARACTERS, 'doctor snow');
      expect(docSnow.length).toBeGreaterThan(0);
      const snowIds = docSnow.map((m) => m.character.id);
      expect(snowIds).toContain('caitlin-snow');

      const profStein = searchCharacters(CHARACTERS, 'prof stein');
      expect(profStein.length).toBeGreaterThan(0);
      expect(profStein[0].character.id).toBe('martin-stein');
    });
  });

  describe('Red Death (Ryan Wilder) Character Specification', () => {
    it('includes Red Death as a Season 9 speedster villain from Multiverse', () => {
      const redDeath = CHARACTERS.find((c) => c.id === 'red-death');
      expect(redDeath).toBeDefined();
      expect(redDeath?.name).toBe('Red Death');
      expect(redDeath?.aliases[0]).toBe('Ryan Wilder');
      expect(redDeath?.actor).toBe('Javicia Leslie');
      expect(redDeath?.speedster).toBe(true);
      expect(redDeath?.power).toBe('Super Speed');
      expect(redDeath?.species).toBe('Metahuman');
      expect(redDeath?.alignment).toBe('Villain');
      expect(redDeath?.earth).toBe('Multiverse / Other');
      expect(redDeath?.firstSeason).toBe(9);
      expect(redDeath?.seasons).toEqual([9]);
      expect(redDeath?.teams).toContain('Rogues');
    });

    it('validates Kate Kane (Batwoman) and Ryan Wilder (Batwoman) entries', () => {
      const kate = CHARACTERS.find((c) => c.id === 'kate-kane');
      expect(kate).toBeDefined();
      expect(kate?.name).toBe('Kate Kane');
      expect(kate?.actor).toBe('Ruby Rose');
      expect(kate?.species).toBe('Human');
      expect(kate?.alignment).toBe('Hero');
      expect(kate?.earth).toBe('Earth-1 / Prime');
      expect(kate?.aliases).toContain('Batwoman');

      const ryan = CHARACTERS.find((c) => c.id === 'ryan-wilder');
      expect(ryan).toBeDefined();
      expect(ryan?.name).toBe('Ryan Wilder');
      expect(ryan?.actor).toBe('Javicia Leslie');
      expect(ryan?.species).toBe('Human');
      expect(ryan?.alignment).toBe('Hero');
      expect(ryan?.earth).toBe('Earth-1 / Prime');
      expect(ryan?.aliases).toContain('Batwoman');
    });
  });

  describe('Eobard Thawne (Reverse-Flash) Character Specification & Search', () => {
    const thawne = CHARACTERS.find((c) => c.id === 'eobard-thawne');

    it('identifies Reverse-Flash with Eobard Thawne as primary subtitle and not Professor Zoom', () => {
      expect(thawne).toBeDefined();
      expect(thawne?.name).toBe('Reverse-Flash');
      expect(thawne?.aliases[0]).toBe('Eobard Thawne');
      expect(thawne?.aliases).not.toContain('Professor Zoom');
    });

    it('finds Reverse-Flash when searching "reverse flash", "reverse-flash", or "eobard thawne"', () => {
      const resultsSpaced = searchCharacters(CHARACTERS, 'reverse flash');
      expect(resultsSpaced.length).toBeGreaterThan(0);
      expect(resultsSpaced[0].character.id).toBe('eobard-thawne');
      expect(resultsSpaced[0].matchedAlias).toBeUndefined();

      const resultsHyphen = searchCharacters(CHARACTERS, 'reverse-flash');
      expect(resultsHyphen.length).toBeGreaterThan(0);
      expect(resultsHyphen[0].character.id).toBe('eobard-thawne');

      const resultsCivilian = searchCharacters(CHARACTERS, 'eobard thawne');
      expect(resultsCivilian.length).toBeGreaterThan(0);
      expect(resultsCivilian[0].character.id).toBe('eobard-thawne');
      expect(resultsCivilian[0].matchedAlias).toBe('Eobard Thawne');
    });

    it('does not return Eobard Thawne under "Professor Zoom" when searching "zoom"', () => {
      const zoomResults = searchCharacters(CHARACTERS, 'zoom');
      const thawneMatch = zoomResults.find((r) => r.character.id === 'eobard-thawne');
      expect(thawneMatch).toBeUndefined();

      // Top result for "zoom" should be Hunter Zolomon
      expect(zoomResults[0].character.id).toBe('hunter-zolomon');
    });
  });

  describe('John Diggle (Spartan) Character Specification & Search', () => {
    const diggle = CHARACTERS.find((c) => c.id === 'john-diggle');

    it('identifies John Diggle as Spartan and not Green Lantern Candidate', () => {
      expect(diggle).toBeDefined();
      expect(diggle?.name).toBe('John Diggle');
      expect(diggle?.aliases).toContain('Spartan');
      expect(diggle?.aliases).not.toContain('Green Lantern Candidate');
    });

    it('finds John Diggle with Spartan alias when searching "spartan" or "diggle"', () => {
      const byAlias = searchCharacters(CHARACTERS, 'spartan');
      expect(byAlias.length).toBeGreaterThan(0);
      expect(byAlias[0].character.id).toBe('john-diggle');
      expect(byAlias[0].matchedAlias).toBe('Spartan');

      const byName = searchCharacters(CHARACTERS, 'diggle');
      expect(byName.length).toBeGreaterThan(0);
      expect(byName[0].character.id).toBe('john-diggle');
    });
  });

  describe('Clark Kent (Superman) Character Specification & Search', () => {
    const clark = CHARACTERS.find((c) => c.id === 'clark-kent');

    it('includes Superman (Clark Kent) as a Kryptonian hero from Earth-38', () => {
      expect(clark).toBeDefined();
      expect(clark?.name).toBe('Superman');
      expect(clark?.aliases[0]).toBe('Clark Kent');
      expect(clark?.aliases).toContain('Man of Steel');
      expect(clark?.actor).toBe('Tyler Hoechlin');
      expect(clark?.species).toBe('Kryptonian');
      expect(clark?.alignment).toBe('Hero');
      expect(clark?.power).toBe('Kryptonian Physiology');
      expect(clark?.speedster).toBe(false);
      expect(clark?.earth).toBe('Earth-38');
      expect(clark?.firstSeason).toBe(5);
      expect(clark?.seasons).toEqual([5, 6]);
      expect(clark?.teams).toContain('Justice League');
      expect(clark?.teams).toContain('Super Friends');
      expect(clark?.teams).toContain('DEO');
      expect(clark?.difficulty).toBe('Medium');
    });

    it('finds Superman when searching "superman", "clark", or "man of steel"', () => {
      const byHeroName = searchCharacters(CHARACTERS, 'superman');
      expect(byHeroName.length).toBeGreaterThan(0);
      expect(byHeroName[0].character.id).toBe('clark-kent');
      expect(byHeroName[0].matchedAlias).toBeUndefined();

      const byCivilianName = searchCharacters(CHARACTERS, 'clark');
      expect(byCivilianName.length).toBeGreaterThan(0);
      expect(byCivilianName[0].character.id).toBe('clark-kent');
      expect(byCivilianName[0].matchedAlias).toBe('Clark Kent');

      const byManOfSteel = searchCharacters(CHARACTERS, 'man of steel');
      expect(byManOfSteel.length).toBeGreaterThan(0);
      expect(byManOfSteel[0].character.id).toBe('clark-kent');
      expect(byManOfSteel[0].matchedAlias).toBe('Man of Steel');
    });
  });

  describe('Jefferson Jackson (Firestorm) Character Specification & Search', () => {
    const jax = CHARACTERS.find((c) => c.id === 'jefferson-jackson');

    it('includes Jefferson Jackson with accurate Firestorm attributes', () => {
      expect(jax).toBeDefined();
      expect(jax?.name).toBe('Jefferson Jackson');
      expect(jax?.aliases).toContain('Jax');
      expect(jax?.aliases).toContain('Firestorm');
      expect(jax?.actor).toBe('Franz Drameh');
      expect(jax?.species).toBe('Metahuman');
      expect(jax?.alignment).toBe('Hero');
      expect(jax?.power).toBe('Pyrokinesis / Nuclear');
      expect(jax?.speedster).toBe(false);
      expect(jax?.earth).toBe('Earth-1 / Prime');
      expect(jax?.firstSeason).toBe(2);
      expect(jax?.seasons).toEqual([2, 3, 4]);
      expect(jax?.teams).toContain('Team Flash');
      expect(jax?.teams).toContain('Legends of Tomorrow');
      expect(jax?.difficulty).toBe('Medium');
    });

    it('finds Jefferson Jackson when searching "jax" or "jefferson"', () => {
      const byAlias = searchCharacters(CHARACTERS, 'jax');
      expect(byAlias.length).toBeGreaterThan(0);
      expect(byAlias[0].character.id).toBe('jefferson-jackson');
      expect(byAlias[0].matchedAlias).toBe('Jax');

      const byFirstName = searchCharacters(CHARACTERS, 'jefferson');
      expect(byFirstName.length).toBeGreaterThan(0);
      expect(byFirstName[0].character.id).toBe('jefferson-jackson');
    });
  });

  describe('Thomas Snow (Icicle) Character Specification & Search', () => {
    const thomas = CHARACTERS.find((c) => c.id === 'thomas-snow');

    it('includes Icicle (Thomas Snow) with accurate Cryokinesis and Villain attributes', () => {
      expect(thomas).toBeDefined();
      expect(thomas?.name).toBe('Icicle');
      expect(thomas?.aliases[0]).toBe('Thomas Snow');
      expect(thomas?.aliases).toContain('Dr. Snow');
      expect(thomas?.actor).toBe('Kyle Secor');
      expect(thomas?.species).toBe('Metahuman');
      expect(thomas?.alignment).toBe('Villain');
      expect(thomas?.power).toBe('Cryokinesis');
      expect(thomas?.speedster).toBe(false);
      expect(thomas?.earth).toBe('Earth-1 / Prime');
      expect(thomas?.firstSeason).toBe(5);
      expect(thomas?.seasons).toEqual([5]);
      expect(thomas?.teams).toContain('Tannhauser Laboratories');
      expect(thomas?.difficulty).toBe('Hard');
    });

    it('finds Icicle when searching "icicle" or "thomas snow"', () => {
      const byHeroName = searchCharacters(CHARACTERS, 'icicle');
      expect(byHeroName.length).toBeGreaterThan(0);
      expect(byHeroName[0].character.id).toBe('thomas-snow');
      expect(byHeroName[0].matchedAlias).toBeUndefined();

      const byFullName = searchCharacters(CHARACTERS, 'thomas snow');
      expect(byFullName.length).toBeGreaterThan(0);
      expect(byFullName[0].character.id).toBe('thomas-snow');
      expect(byFullName[0].matchedAlias).toBe('Thomas Snow');
    });
  });

  describe('Tracy Brand Character Specification & Search', () => {
    const tracy = CHARACTERS.find((c) => c.id === 'tracy-brand');

    it('includes Tracy Brand with accurate Team Flash scientist attributes', () => {
      expect(tracy).toBeDefined();
      expect(tracy?.name).toBe('Tracy Brand');
      expect(tracy?.aliases).toContain('Dr. Brand');
      expect(tracy?.actor).toBe('Anne Dudek');
      expect(tracy?.species).toBe('Human');
      expect(tracy?.alignment).toBe('Hero');
      expect(tracy?.power).toBe('None');
      expect(tracy?.speedster).toBe(false);
      expect(tracy?.earth).toBe('Earth-1 / Prime');
      expect(tracy?.firstSeason).toBe(3);
      expect(tracy?.seasons).toEqual([3]);
      expect(tracy?.teams).toContain('Team Flash');
      expect(tracy?.difficulty).toBe('Hard');
    });

    it('finds Tracy Brand when searching "tracy" or "brand"', () => {
      const byFirstName = searchCharacters(CHARACTERS, 'tracy');
      expect(byFirstName.length).toBeGreaterThan(0);
      expect(byFirstName[0].character.id).toBe('tracy-brand');

      const byLastName = searchCharacters(CHARACTERS, 'brand');
      expect(byLastName.length).toBeGreaterThan(0);
      expect(byLastName[0].character.id).toBe('tracy-brand');
    });

    it('finds White Canary (Sara Lance) when searching "sara", "white canary", or "canary"', () => {
      const byHeroName = searchCharacters(CHARACTERS, 'white canary');
      expect(byHeroName.length).toBeGreaterThan(0);
      expect(byHeroName[0].character.id).toBe('sara-lance');
      expect(byHeroName[0].matchedAlias).toBeUndefined();

      const byFirstName = searchCharacters(CHARACTERS, 'sara');
      expect(byFirstName.length).toBeGreaterThan(0);
      expect(byFirstName[0].character.id).toBe('sara-lance');
      expect(byFirstName[0].matchedAlias).toBe('Sara Lance');
    });

    it('includes White Canary (Sara Lance) with accurate Legends and League attributes', () => {
      const sara = CHARACTERS.find((c) => c.id === 'sara-lance');
      expect(sara).toBeDefined();
      expect(sara?.name).toBe('White Canary');
      expect(sara?.aliases[0]).toBe('Sara Lance');
      expect(sara?.aliases).toContain('The Canary');
      expect(sara?.actor).toBe('Caity Lotz');
      expect(sara?.species).toBe('Human');
      expect(sara?.alignment).toBe('Hero');
      expect(sara?.power).toBe('Martial Arts / Peak Combat');
      expect(sara?.speedster).toBe(false);
      expect(sara?.earth).toBe('Earth-1 / Prime');
      expect(sara?.firstSeason).toBe(3);
      expect(sara?.seasons).toEqual([3, 4, 6]);
      expect(sara?.teams).toContain('Legends of Tomorrow');
      expect(sara?.teams).toContain('Justice League');
      expect(sara?.difficulty).toBe('Medium');
    });

    it('finds Black Lightning (Jefferson Pierce) when searching "black lightning" or "pierce"', () => {
      const byHeroName = searchCharacters(CHARACTERS, 'black lightning');
      expect(byHeroName.length).toBeGreaterThan(0);
      expect(byHeroName[0].character.id).toBe('jefferson-pierce');
      expect(byHeroName[0].matchedAlias).toBeUndefined();

      const byLastName = searchCharacters(CHARACTERS, 'pierce');
      expect(byLastName.length).toBeGreaterThan(0);
      expect(byLastName[0].character.id).toBe('jefferson-pierce');
      expect(byLastName[0].matchedAlias).toBe('Jefferson Pierce');
    });

    it('includes Black Lightning (Jefferson Pierce) with accurate Electrokinesis and Justice League attributes', () => {
      const jeff = CHARACTERS.find((c) => c.id === 'jefferson-pierce');
      expect(jeff).toBeDefined();
      expect(jeff?.name).toBe('Black Lightning');
      expect(jeff?.aliases[0]).toBe('Jefferson Pierce');
      expect(jeff?.actor).toBe('Cress Williams');
      expect(jeff?.species).toBe('Metahuman');
      expect(jeff?.alignment).toBe('Hero');
      expect(jeff?.power).toBe('Electrokinesis');
      expect(jeff?.speedster).toBe(false);
      expect(jeff?.earth).toBe('Earth-1 / Prime');
      expect(jeff?.firstSeason).toBe(6);
      expect(jeff?.seasons).toEqual([6, 8]);
      expect(jeff?.teams).toContain('Justice League');
      expect(jeff?.teams).toContain('The Outsiders');
      expect(jeff?.difficulty).toBe('Medium');
    });

    it('validates Earth-X villains entries, attributes, and comparisons', () => {
      const darkArrow = CHARACTERS.find((c) => c.id === 'dark-arrow');
      const overgirl = CHARACTERS.find((c) => c.id === 'overgirl');

      expect(darkArrow).toBeDefined();
      expect(darkArrow?.actor).toBe('Stephen Amell');
      expect(darkArrow?.earth).toBe('Earth-X');
      expect(darkArrow?.alignment).toBe('Villain');
      expect(darkArrow?.teams).toContain('New Reich');

      expect(overgirl).toBeDefined();
      expect(overgirl?.actor).toBe('Melissa Benoist');
      expect(overgirl?.species).toBe('Kryptonian');
      expect(overgirl?.earth).toBe('Earth-X');
      expect(overgirl?.alignment).toBe('Villain');

      // Earth-X vs Earth-X comparison
      const sameEarthComp = compareGuess(darkArrow!, overgirl!);
      expect(sameEarthComp.earth.status).toBe('correct');

      // Earth-X vs Earth-1 comparison
      const barry = CHARACTERS.find((c) => c.id === 'barry-allen')!;
      const diffEarthComp = compareGuess(darkArrow!, barry);
      expect(diffEarthComp.earth.status).toBe('incorrect');
    });
  });

  describe('Historical Daily Puzzles Stability & Day 19 Verification', () => {
    it('pins Day 19 to Dr. Harrison Wells (Original) and returns full green match', () => {
      const day19 = getDailyCharacterForDate('2026-10-26');
      expect(day19.dayNumber).toBe(19);
      expect(day19.character.id).toBe('original-wells');
      expect(day19.character.name).toBe('Dr. Harrison Wells (Original)');

      const comp = compareGuess(day19.character, day19.character);
      expect(comp.isCorrect).toBe(true);
      expect(comp.gender.status).toBe('correct');
      expect(comp.species.status).toBe('correct');
      expect(comp.power.status).toBe('correct');
      expect(comp.alignment.status).toBe('correct');
      expect(comp.firstSeason.status).toBe('correct');
      expect(comp.earth.status).toBe('correct');
      expect(comp.teams.status).toBe('correct');
    });

    it('ensures all historical mapped characters exist in CHARACTERS roster', () => {
      for (const [day, id] of Object.entries(HISTORICAL_DAILY_CHARACTERS)) {
        const found = CHARACTERS.find((c) => c.id === id);
        expect(found, `Day ${day} character (${id}) must exist`).toBeDefined();
      }
    });
  });

  describe('Signed Streak Restoration Token Security', () => {
    it('generates and verifies a valid 48-hour streak restoration token', () => {
      const link = generateStreakLink(15, false, 48);
      const url = new URL(link);
      const streak = parseInt(url.searchParams.get('streak')!, 10);
      const exp = parseInt(url.searchParams.get('exp')!, 10);
      const sig = url.searchParams.get('sig')!;
      const win = url.searchParams.has('win');

      expect(streak).toBe(15);
      expect(win).toBe(false);
      expect(exp).toBeGreaterThan(Date.now());

      const result = verifyStreakToken(streak, exp, win, sig);
      expect(result.valid).toBe(true);
    });

    it('rejects tampered streak values with invalid_signature', () => {
      const link = generateStreakLink(10, false, 48);
      const url = new URL(link);
      const exp = parseInt(url.searchParams.get('exp')!, 10);
      const sig = url.searchParams.get('sig')!;

      // Attacker changes streak from 10 to 999 in URL
      const tamperedResult = verifyStreakToken(999, exp, false, sig);
      expect(tamperedResult.valid).toBe(false);
      expect(tamperedResult.reason).toBe('invalid_signature');
    });

    it('rejects expired tokens', () => {
      const pastExp = Date.now() - 1000;
      const sig = computeStreakSignature(12, pastExp, false);
      const result = verifyStreakToken(12, pastExp, false, sig);
      expect(result.valid).toBe(false);
      expect(result.reason).toBe('expired');
    });

    it('prevents reuse after token signature is marked as used', () => {
      const link = generateStreakLink(20, true, 48);
      const url = new URL(link);
      const streak = parseInt(url.searchParams.get('streak')!, 10);
      const exp = parseInt(url.searchParams.get('exp')!, 10);
      const sig = url.searchParams.get('sig')!;

      expect(verifyStreakToken(streak, exp, true, sig).valid).toBe(true);

      markTokenAsUsed(sig);
      expect(isTokenAlreadyUsed(sig)).toBe(true);

      const secondAttempt = verifyStreakToken(streak, exp, true, sig);
      expect(secondAttempt.valid).toBe(false);
      expect(secondAttempt.reason).toBe('already_used');
    });
  });




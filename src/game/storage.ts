import { getDailyCharacterForDate, getTodayDateString } from './daily';

export interface DailyGameState {
  date: string;
  dayNumber: number;
  guesses: string[]; // Character IDs
  status: 'playing' | 'won' | 'lost';
  completedAt?: string;
  completedIn?: 'daily' | 'archive';
}

export interface PlayerStats {
  gamesPlayed: number;
  gamesWon: number;
  currentStreak: number;
  maxStreak: number;
  guessDistribution: { [guesses: number]: number }; // 1 to 8
  lastCompletedDate?: string;
}

const STORAGE_KEYS = {
  DAILY_STATE: 'flashle_daily_state_v3',
  STATS: 'flashle_stats_v1',
  SETTINGS: 'flashle_settings_v1',
  SEEN_RULES: 'flashle_seen_rules',
  ARCHIVE_PREFIX: 'flashle_archive_',
};

function isValidGameStatus(status: unknown): status is DailyGameState['status'] {
  return status === 'playing' || status === 'won' || status === 'lost';
}

function normalizeGameState(
  raw: unknown,
  expectedDate: string | null,
  fallbackDayNumber: number
): DailyGameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<DailyGameState>;
  if (typeof candidate.date !== 'string' || !candidate.date) return null;
  if (expectedDate !== null && candidate.date !== expectedDate) return null;
  if (!Array.isArray(candidate.guesses) || !isValidGameStatus(candidate.status)) {
    return null;
  }

  const normalized: DailyGameState = {
    date: candidate.date,
    dayNumber:
      typeof candidate.dayNumber === 'number' && Number.isFinite(candidate.dayNumber)
        ? candidate.dayNumber
        : fallbackDayNumber,
    guesses: candidate.guesses.filter((id): id is string => typeof id === 'string'),
    status: candidate.status,
  };

  if (typeof candidate.completedAt === 'string') {
    normalized.completedAt = candidate.completedAt;
  }
  if (candidate.completedIn === 'daily' || candidate.completedIn === 'archive') {
    normalized.completedIn = candidate.completedIn;
  }

  return normalized;
}

export function hasSeenRules(): boolean {
  try {
    return Boolean(localStorage.getItem(STORAGE_KEYS.SEEN_RULES));
  } catch {
    return false;
  }
}

export function markRulesAsSeen(): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SEEN_RULES, 'true');
  } catch {
    // Ignore storage errors in restricted browsing contexts
  }
}

export function clearDailyState(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.DAILY_STATE);
  } catch (e) {
    console.error('Failed to clear daily state', e);
  }
}

export const INITIAL_STATS: PlayerStats = {
  gamesPlayed: 0,
  gamesWon: 0,
  currentStreak: 0,
  maxStreak: 0,
  guessDistribution: {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
    6: 0,
    7: 0,
    8: 0,
  },
};

export interface GameSettings {
  soundEnabled: boolean;
  highContrast: boolean;
}

export const INITIAL_SETTINGS: GameSettings = {
  soundEnabled: true,
  highContrast: false,
};

/**
 * Calculates calendar day difference (dateStr2 - dateStr1).
 * Example: '2026-10-09' vs '2026-10-08' = 1 day
 */
export function getDaysDifference(dateStr1: string, dateStr2: string): number {
  if (!dateStr1 || !dateStr2) return 0;
  const d1 = new Date(`${dateStr1}T00:00:00Z`).getTime();
  const d2 = new Date(`${dateStr2}T00:00:00Z`).getTime();
  return Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
}

export function loadDailyState(currentDateString: string, dayNumber: number): DailyGameState {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DAILY_STATE);
    if (raw) {
      const parsed = JSON.parse(raw);
      // If it's the same day and structurally valid, restore it
      const sameDay = normalizeGameState(parsed, currentDateString, dayNumber);
      if (sameDay) {
        return sameDay;
      }
      // If previous day was finished and structurally valid, preserve it in archive
      const previousDay = normalizeGameState(parsed, null, 0);
      if (previousDay && previousDay.date !== currentDateString && previousDay.status !== 'playing') {
        saveArchiveState(previousDay);
      }
    }
  } catch (e) {
    console.error('Failed to parse daily state from localStorage', e);
  }

  // New day or first time
  return {
    date: currentDateString,
    dayNumber,
    guesses: [],
    status: 'playing',
  };
}

export function saveDailyState(state: DailyGameState): void {
  try {
    localStorage.setItem(STORAGE_KEYS.DAILY_STATE, JSON.stringify(state));
  } catch (e) {
    console.error('Failed to save daily state', e);
  }
}

/**
 * Load an individual archive puzzle state
 */
export function loadArchiveState(dateString: string, dayNumber: number): DailyGameState {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEYS.ARCHIVE_PREFIX}${dateString}`);
    if (raw) {
      const normalized = normalizeGameState(JSON.parse(raw), dateString, dayNumber);
      if (normalized) {
        return normalized;
      }
    }
  } catch (e) {
    console.error(`Failed to load archive state for ${dateString}`, e);
  }

  return {
    date: dateString,
    dayNumber,
    guesses: [],
    status: 'playing',
  };
}

/**
 * Save an individual archive puzzle state
 */
export function saveArchiveState(state: DailyGameState): void {
  try {
    localStorage.setItem(`${STORAGE_KEYS.ARCHIVE_PREFIX}${state.date}`, JSON.stringify(state));
  } catch (e) {
    console.error(`Failed to save archive state for ${state.date}`, e);
  }
}

/**
 * Retrieves all stored puzzle completions across daily and archive modes
 */
export function getAllStoredGameStates(): Record<string, DailyGameState> {
  const result: Record<string, DailyGameState> = {};
  try {
    // 1. Load archive states first, isolating parse errors per key
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(STORAGE_KEYS.ARCHIVE_PREFIX)) {
        const val = localStorage.getItem(key);
        if (val) {
          try {
            const parsed = JSON.parse(val) as DailyGameState;
            if (parsed?.date) {
              result[parsed.date] = parsed;
            }
          } catch (e) {
            console.error(`Failed to parse archive state for key ${key}`, e);
          }
        }
      }
    }

    // 2. Load active daily state second so it takes precedence over any older archive entry for the same date
    const dailyRaw = localStorage.getItem(STORAGE_KEYS.DAILY_STATE);
    if (dailyRaw) {
      try {
        const daily = JSON.parse(dailyRaw) as DailyGameState;
        if (daily?.date) {
          result[daily.date] = daily;
        }
      } catch (e) {
        console.error('Failed to parse daily state', e);
      }
    }
  } catch (e) {
    console.error('Failed to get all stored game states', e);
  }
  return result;
}

export function loadStats(): PlayerStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.STATS);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerStats> | null;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return {
          ...INITIAL_STATS,
          ...parsed,
          guessDistribution: {
            ...INITIAL_STATS.guessDistribution,
            ...(parsed.guessDistribution && typeof parsed.guessDistribution === 'object'
              ? parsed.guessDistribution
              : {}),
          },
        };
      }
    }
  } catch (e) {
    console.error('Failed to load stats', e);
  }
  return INITIAL_STATS;
}

function isArchivedDailyWin(state: DailyGameState): boolean {
  if (state.status !== 'won') return false;
  if (state.completedIn) return state.completedIn === 'daily';

  // Older saves shared one key for both modes. Keep undated legacy wins,
  // but exclude puzzles solved after their Sarajevo calendar day.
  if (!state.completedAt) return true;
  const completedAt = new Date(state.completedAt);
  return Number.isFinite(completedAt.getTime()) && getTodayDateString(completedAt) === state.date;
}

/**
 * Detects if a player won yesterday's daily puzzle across localStorage keys:
 * - flashle_daily_state_v3, flashle_daily_state_v2
 * - flashle_archive_{yesterdayDateString}
 * - flashle_stats_v1 with a positive streak ending yesterday
 */
export function detectYesterdayPlayedWin(todayDateString: string): boolean {
  try {
    if (typeof localStorage === 'undefined') {
      return false;
    }
    const yesterdayDate = new Date(`${todayDateString}T00:00:00Z`);
    if (!Number.isFinite(yesterdayDate.getTime())) {
      return false;
    }
    yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);
    const yesterdayStr = yesterdayDate.toISOString().split('T')[0];

    // 1. Check daily state storage keys, isolating parse errors per key so a single
    // corrupted legacy/current entry never aborts archive or stats fallback checks.
    const stateKeys = [STORAGE_KEYS.DAILY_STATE, 'flashle_daily_state_v2', 'flashle_daily_state_v1'];
    for (const key of stateKeys) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        if (
          parsed &&
          typeof parsed === 'object' &&
          parsed.completedIn !== 'archive' &&
          (parsed.date === yesterdayStr || getDaysDifference(parsed.date, todayDateString) === 1) &&
          parsed.status === 'won'
        ) {
          return true;
        }
      } catch (e) {
        console.error(`Failed to parse daily state key ${key}`, e);
      }
    }

    // 2. Only yesterday's archive entry can extend today's streak.
    const archived = loadArchiveState(yesterdayStr, 0);
    if (isArchivedDailyWin(archived)) {
      return true;
    }

    // 3. Check stats lastCompletedDate
    const statsRaw = localStorage.getItem(STORAGE_KEYS.STATS);
    if (statsRaw) {
      try {
        const parsedStats = JSON.parse(statsRaw);
        if (parsedStats && typeof parsedStats === 'object' && parsedStats.lastCompletedDate) {
          const diff = getDaysDifference(parsedStats.lastCompletedDate, todayDateString);
          if (diff === 1 && parsedStats.currentStreak > 0) {
            return true;
          }
        }
      } catch (e) {
        console.error('Failed to parse stats in detectYesterdayPlayedWin', e);
      }
    }
  } catch (e) {
    console.error('Error detecting yesterday play', e);
  }
  return false;
}

/**
 * Returns the currently active streak, checking if a player has missed a day.
 * If the player completed yesterday or today, the streak remains intact.
 * Automatically recovers streak if user played/won yesterday before the streak feature was added.
 */
export function getActiveStreak(stats: PlayerStats, todayDateString: string): number {
  // If today was already played and lost, streak is definitely 0
  if (stats.lastCompletedDate === todayDateString && stats.currentStreak === 0) {
    return 0;
  }

  try {
    if (typeof localStorage !== 'undefined') {
      const dailyRaw = localStorage.getItem(STORAGE_KEYS.DAILY_STATE);
      if (dailyRaw) {
        const daily = JSON.parse(dailyRaw);
        if (daily?.date === todayDateString && daily?.status === 'lost') {
          return 0;
        }
      }
    }
  } catch {
    // Ignore storage parse errors
  }

  const yesterdayWon = detectYesterdayPlayedWin(todayDateString);
  const isStatsFromYesterday = Boolean(
    stats.lastCompletedDate &&
    getDaysDifference(stats.lastCompletedDate, todayDateString) === 1
  );

  // If yesterday was played and won, preserve consecutive stats or recover a 1-day streak:
  if (yesterdayWon) {
    // If today is already completed:
    if (stats.lastCompletedDate === todayDateString) {
      return stats.currentStreak > 0 ? Math.max(stats.currentStreak, 2) : 0;
    }
    // Only carry forward stats.currentStreak when stats also ended yesterday; otherwise recover 1.
    return isStatsFromYesterday ? Math.max(stats.currentStreak, 1) : 1;
  }

  if (!stats.lastCompletedDate || stats.currentStreak <= 0) {
    return 0;
  }
  const diff = getDaysDifference(stats.lastCompletedDate, todayDateString);
  // diff === 0 (played today) or diff === 1 (played yesterday, today still active)
  if (diff <= 1) {
    return stats.currentStreak;
  }
  // Missed a day or more
  return 0;
}

function clearYesterdayDailyWin(todayDateString: string, yesterdayStr: string): void {
  if (typeof localStorage === 'undefined') return;

  try {
    const stateKeys = [STORAGE_KEYS.DAILY_STATE, 'flashle_daily_state_v2', 'flashle_daily_state_v1'];
    for (const key of stateKeys) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as DailyGameState;
        if (
          parsed &&
          parsed.status === 'won' &&
          (parsed.date === yesterdayStr || getDaysDifference(parsed.date, todayDateString) === 1)
        ) {
          const existingArchive = loadArchiveState(yesterdayStr, parsed.dayNumber || 0);
          if (existingArchive.status === 'playing' && existingArchive.guesses.length === 0) {
            saveArchiveState({
              ...parsed,
              completedIn: 'archive',
            });
          }
          localStorage.removeItem(key);
        }
      } catch {
        // Ignore malformed legacy state entries
      }
    }

    const archived = loadArchiveState(yesterdayStr, 0);
    if (isArchivedDailyWin(archived)) {
      saveArchiveState({
        ...archived,
        completedIn: 'archive',
      });
    }
  } catch (e) {
    console.error('Failed to clear yesterday daily win', e);
  }
}

/**
 * Restores or manually sets player streak, guaranteeing streak continuity.
 * Updates stats, aligns yesterday/today archive daily-win records with the
 * requested streak count, and saves to localStorage.
 */
export function restoreStreak(
  newStreak: number,
  todayDateString: string,
  isTodayWon: boolean = false
): PlayerStats {
  const current = loadStats();
  const normalizedStreak = Math.max(0, Math.floor(newStreak));
  const yesterday = new Date(`${todayDateString}T00:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yesterdayStr = yesterday.toISOString().split('T')[0];

  // Yesterday must be a daily win only when the requested streak actually spans yesterday:
  // - today already won: streak >= 2 includes yesterday
  // - today not yet won: streak >= 1 ended yesterday
  const needsYesterdayWin = isTodayWon ? normalizedStreak >= 2 : normalizedStreak >= 1;

  if (needsYesterdayWin) {
    const yesterdayInfo = getDailyCharacterForDate(yesterdayStr);
    const existingYesterday = loadArchiveState(yesterdayStr, yesterdayInfo.dayNumber);
    if (!isArchivedDailyWin(existingYesterday)) {
      saveArchiveState({
        date: yesterdayStr,
        dayNumber: yesterdayInfo.dayNumber,
        guesses: [yesterdayInfo.character.id],
        completedIn: 'daily',
        status: 'won',
        completedAt: new Date().toISOString(),
      });
    }
  } else {
    // Prevent a prior or synthetic yesterday win from inflating a 0-day reset or 1-day today-only streak
    clearYesterdayDailyWin(todayDateString, yesterdayStr);
  }

  if (isTodayWon && normalizedStreak > 0) {
    const todayInfo = getDailyCharacterForDate(todayDateString);
    const existingToday = loadArchiveState(todayDateString, todayInfo.dayNumber);
    if (!isArchivedDailyWin(existingToday)) {
      saveArchiveState({
        date: todayDateString,
        dayNumber: todayInfo.dayNumber,
        guesses: [todayInfo.character.id],
        completedIn: 'daily',
        status: 'won',
        completedAt: new Date().toISOString(),
      });
    }
  }

  const lastDate = isTodayWon
    ? todayDateString
    : normalizedStreak > 0
      ? yesterdayStr
      : current.lastCompletedDate;

  const updated: PlayerStats = {
    ...current,
    gamesPlayed: Math.max(current.gamesPlayed, normalizedStreak),
    gamesWon: Math.max(current.gamesWon, normalizedStreak),
    currentStreak: normalizedStreak,
    maxStreak: Math.max(current.maxStreak, normalizedStreak),
    guessDistribution:
      isTodayWon && normalizedStreak > 0
        ? {
            ...current.guessDistribution,
            1: Math.max(current.guessDistribution[1] || 0, 1),
          }
        : { ...current.guessDistribution },
    lastCompletedDate: lastDate,
  };

  try {
    localStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify(updated));
  } catch (e) {
    console.error('Failed to save restored streak', e);
  }

  return updated;
}

export function recordGameResult(
  won: boolean,
  guessCount: number,
  dateString: string
): PlayerStats {
  const currentStats = loadStats();

  const isSameDay = Boolean(
    currentStats.lastCompletedDate &&
    getDaysDifference(currentStats.lastCompletedDate, dateString) === 0
  );

  // Avoid recording twice for the same calendar day if already recorded as a win
  if (isSameDay && currentStats.currentStreak > 0) {
    return currentStats;
  }

  const gamesPlayed = isSameDay ? currentStats.gamesPlayed : currentStats.gamesPlayed + 1;
  // Duplicate wins returned above, so a successful retry adds one win.
  const gamesWon = currentStats.gamesWon + (won ? 1 : 0);

  // Streak logic
  let currentStreak = currentStats.currentStreak;
  const yesterdayWon = detectYesterdayPlayedWin(dateString);
  const isConsecutiveFromStats = Boolean(
    currentStats.lastCompletedDate &&
    getDaysDifference(currentStats.lastCompletedDate, dateString) === 1
  );

  if (won) {
    if (isSameDay) {
      // Upgraded from a loss to a win on the same calendar day
      currentStreak = yesterdayWon ? Math.max(currentStreak + 1, 2) : 1;
    } else if (isConsecutiveFromStats) {
      // Exactly consecutive calendar day recorded in stats
      currentStreak = yesterdayWon && currentStreak === 0 ? 2 : currentStreak + 1;
    } else if (yesterdayWon) {
      // Yesterday was won outside current stats (or after a gap), so yesterday + today = 2
      currentStreak = 2;
    } else {
      // First win or restarted streak
      currentStreak = 1;
    }
  } else {
    // Loss on daily puzzle resets streak to 0
    currentStreak = 0;
  }

  const maxStreak = Math.max(currentStats.maxStreak, currentStreak);

  // Distribution
  const distribution = { ...currentStats.guessDistribution };
  if (won && guessCount >= 1 && guessCount <= 8) {
    distribution[guessCount] = (distribution[guessCount] || 0) + 1;
  }

  const updated: PlayerStats = {
    gamesPlayed,
    gamesWon,
    currentStreak,
    maxStreak,
    guessDistribution: distribution,
    lastCompletedDate: dateString,
  };

  try {
    localStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify(updated));
  } catch (e) {
    console.error('Failed to save updated stats', e);
  }

  return updated;
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (raw) {
      return { ...INITIAL_SETTINGS, ...JSON.parse(raw) };
    }
  } catch (e) {
    console.error('Failed to load settings', e);
  }
  return INITIAL_SETTINGS;
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  } catch (e) {
    console.error('Failed to save settings', e);
  }
}

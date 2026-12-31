import type { Difficulty } from '../types/character';
import { track as vercelTrack } from '@vercel/analytics';
import { getTodayDateString } from '../game/daily';

/**
 * Lightweight, privacy-conscious analytics client for Flashle.
 * Supports Vercel Web Analytics, Umami, Plausible, or standard custom event dispatch.
 * 
 * Guarantees:
 * - No user accounts or personal identifiers required.
 * - Zero character guesses or free-text search queries transmitted.
 * - No invasive cookies or fingerprinting.
 * - Automatic deduplication against React StrictMode and component rerenders.
 * - Graceful degradation if blocked by ad-blockers or when offline.
 */

export type GameMode = 'daily' | 'practice' | 'archive';

declare global {
  interface Window {
    umami?: {
      track: (name: string, data?: Record<string, string | number | boolean>) => void;
    };
    plausible?: (name: string, options?: { props?: Record<string, string | number | boolean> }) => void;
  }
}

// Local storage key to measure privacy-conscious returning visitor cohort
const RETURNING_VISITOR_KEY = 'flashle_last_visit_date';
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Send an event to configured analytics provider (Vercel, Umami, Plausible, or Custom)
 */
function sendEvent(eventName: string, eventData: Record<string, string | number | boolean> = {}): void {
  try {
    let dispatchedToExternalTracker = false;

    // 1. Vercel Web Analytics
    if (typeof window !== 'undefined') {
      try {
        vercelTrack(eventName, eventData);
      } catch {
        // Ignore if Vercel tracker not initialized
      }
    }

    // 2. Umami integration
    if (typeof window !== 'undefined' && window.umami && typeof window.umami.track === 'function') {
      try {
        window.umami.track(eventName, eventData);
        dispatchedToExternalTracker = true;
      } catch {
        // Ignore tracker failure so other configured providers still run
      }
    }

    // 3. Plausible integration
    if (typeof window !== 'undefined' && typeof window.plausible === 'function') {
      try {
        window.plausible(eventName, { props: eventData });
        dispatchedToExternalTracker = true;
      } catch {
        // Ignore tracker failure
      }
    }

    // 4. Optional dev console
    if (!dispatchedToExternalTracker && import.meta.env.DEV) {
      console.log(`[Analytics] ${eventName}`, eventData);
    }
  } catch {
    // Gracefully swallow analytics failures (adblockers, offline, etc.)
  }
}

/**
 * Track initial page view & privacy-safe return visitor retention cohort
 * aligned to Flashle's Europe/Sarajevo puzzle day calendar.
 */
export function trackPageView(now: Date = new Date()): void {
  try {
    sendEvent('pageview');

    // Align returning-visitor detection with Sarajevo puzzle days
    const today = getTodayDateString(now);
    const lastVisit = localStorage.getItem(RETURNING_VISITOR_KEY);

    if (lastVisit && lastVisit !== today && ISO_DATE_PATTERN.test(lastVisit)) {
      const d1 = new Date(`${today}T00:00:00Z`).getTime();
      const d2 = new Date(`${lastVisit}T00:00:00Z`).getTime();
      if (Number.isFinite(d1) && Number.isFinite(d2) && d1 > d2) {
        const daysSinceLastVisit = Math.round((d1 - d2) / (1000 * 60 * 60 * 24));
        if (daysSinceLastVisit >= 1) {
          sendEvent('returning_visitor', { daysSinceLastVisit });
        }
      }
    }

    localStorage.setItem(RETURNING_VISITOR_KEY, today);
  } catch {
    // Ignore storage issues
  }
}

// Session deduplication cache to prevent duplicate puzzle starts per session/day
const startedPuzzlesCache = new Set<string>();

/**
 * Track when a player begins a puzzle session (deduplicated)
 */
export function trackPuzzleStart(
  mode: GameMode,
  difficulty?: Difficulty | 'All',
  dayNumber?: number
): void {
  const sessionKey = `${mode}-${dayNumber || 'practice'}-${difficulty || 'default'}`;
  if (startedPuzzlesCache.has(sessionKey)) {
    return; // Prevent duplicate counts on rerenders
  }
  startedPuzzlesCache.add(sessionKey);

  sendEvent('puzzle_start', {
    mode,
    difficulty: difficulty || 'Unknown',
    dayNumber: dayNumber || 0,
  });
}

/**
 * Track puzzle outcome (Solved vs Defeated)
 */
export function trackPuzzleComplete(
  mode: GameMode,
  won: boolean,
  guessCount: number,
  difficulty?: Difficulty,
  dayNumber?: number
): void {
  sendEvent('puzzle_complete', {
    mode,
    status: won ? 'won' : 'lost',
    guessCount,
    difficulty: difficulty || 'Unknown',
    dayNumber: dayNumber || 0,
  });
}

/**
 * Track when a player shares their result
 */
export function trackShare(
  mode: GameMode,
  method: 'native' | 'clipboard',
  isWon: boolean
): void {
  sendEvent('share_result', {
    mode,
    method,
    status: isWon ? 'won' : 'lost',
  });
}

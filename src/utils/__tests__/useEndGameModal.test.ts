import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const states: unknown[] = [];
let stateIndex = 0;

const refs: Array<{ current: unknown }> = [];
let refIndex = 0;

interface CallbackSlot {
  fn: unknown;
  deps?: unknown[];
}
const callbackSlots: CallbackSlot[] = [];
let callbackIndex = 0;

interface EffectSlot {
  deps?: unknown[];
  cleanup?: () => void;
}
const effectSlots: EffectSlot[] = [];
let effectIndex = 0;

vi.mock('react', () => ({
  useState: (initialValue: unknown) => {
    const idx = stateIndex++;
    if (!(idx in states)) {
      states[idx] = typeof initialValue === 'function' ? (initialValue as () => unknown)() : initialValue;
    }
    const setState = (next: unknown) => {
      states[idx] = typeof next === 'function' ? (next as (prev: unknown) => unknown)(states[idx]) : next;
    };
    return [states[idx], setState];
  },
  useRef: (initialValue: unknown) => {
    if (!refs[refIndex]) {
      refs[refIndex] = { current: initialValue };
    }
    return refs[refIndex++];
  },
  useCallback: <T extends (...args: unknown[]) => unknown>(fn: T, deps?: unknown[]): T => {
    const idx = callbackIndex++;
    const slot = callbackSlots[idx];
    const depsChanged =
      !slot ||
      !slot.deps ||
      !deps ||
      deps.length !== slot.deps.length ||
      deps.some((dep, i) => !Object.is(dep, slot.deps![i]));

    if (depsChanged) {
      callbackSlots[idx] = { fn, deps: deps ? [...deps] : undefined };
    }
    return callbackSlots[idx].fn as T;
  },
  useEffect: (effect: () => void | (() => void), deps?: unknown[]) => {
    const idx = effectIndex++;
    const slot = effectSlots[idx] ?? (effectSlots[idx] = {});
    const depsChanged =
      !slot.deps ||
      !deps ||
      deps.length !== slot.deps.length ||
      deps.some((dep, i) => !Object.is(dep, slot.deps![i]));

    if (depsChanged) {
      slot.cleanup?.();
      slot.cleanup = undefined;
      slot.deps = deps ? [...deps] : undefined;
      const nextCleanup = effect();
      if (typeof nextCleanup === 'function') {
        slot.cleanup = nextCleanup;
      }
    }
  },
}));

import { useEndGameModal, type GameStatus } from '../useEndGameModal';

describe('useEndGameModal', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    states.length = 0;
    stateIndex = 0;
    refs.length = 0;
    refIndex = 0;
    callbackSlots.length = 0;
    callbackIndex = 0;
    effectSlots.length = 0;
    effectIndex = 0;
  });

  afterEach(() => {
    for (const slot of effectSlots) {
      slot.cleanup?.();
    }
    vi.useRealTimers();
  });

  function EndGameModalHarness(status: GameStatus, sessionKey: string, delayMs = 800) {
    stateIndex = 0;
    refIndex = 0;
    callbackIndex = 0;
    effectIndex = 0;
    return useEndGameModal(status, sessionKey, delayMs);
  }

  it('opens after the reveal delay when staying on the completed puzzle', () => {
    let result = EndGameModalHarness('playing', 'practice:barry-allen');
    expect(result.isOpen).toBe(false);

    // Player solves the puzzle and schedules the delayed modal reveal
    result.scheduleOpen();
    result = EndGameModalHarness('won', 'practice:barry-allen');
    expect(result.isOpen).toBe(false);

    vi.advanceTimersByTime(799);
    result = EndGameModalHarness('won', 'practice:barry-allen');
    expect(result.isOpen).toBe(false);

    vi.advanceTimersByTime(1);
    result = EndGameModalHarness('won', 'practice:barry-allen');
    expect(result.isOpen).toBe(true);
  });

  it('cancels the pending reveal timer and does not spoil the new puzzle when switching modes', () => {
    let result = EndGameModalHarness('playing', 'practice:barry-allen');
    result.scheduleOpen();
    result = EndGameModalHarness('won', 'practice:barry-allen');

    // Within 800ms, the user switches to an in-progress Daily puzzle
    vi.advanceTimersByTime(300);
    result = EndGameModalHarness('playing', 'daily:2026-12-22');
    expect(result.isOpen).toBe(false);

    // Even after the original 800ms elapses, the modal must stay closed
    vi.advanceTimersByTime(1000);
    result = EndGameModalHarness('playing', 'daily:2026-12-22');
    expect(result.isOpen).toBe(false);
  });

  it('cancels the pending reveal timer when switching to another already-finished archive puzzle', () => {
    let result = EndGameModalHarness('playing', 'daily:2026-12-22');
    result.scheduleOpen();
    result = EndGameModalHarness('won', 'daily:2026-12-22');

    // User switches to a previously solved Archive puzzle before the 800ms timer fires
    vi.advanceTimersByTime(250);
    result = EndGameModalHarness('won', 'archive:2026-10-08');
    expect(result.isOpen).toBe(false);

    vi.advanceTimersByTime(1000);
    result = EndGameModalHarness('won', 'archive:2026-10-08');
    expect(result.isOpen).toBe(false);

    // User can still explicitly open the dossier for the archive puzzle
    result.openNow();
    result = EndGameModalHarness('won', 'archive:2026-10-08');
    expect(result.isOpen).toBe(true);
  });

  it('cancels pending reveal and stays closed if the same puzzle is reset to playing', () => {
    let result = EndGameModalHarness('playing', 'daily:2026-12-22');
    result.scheduleOpen();
    result = EndGameModalHarness('lost', 'daily:2026-12-22');

    // Daily puzzle is reset before 800ms passes
    vi.advanceTimersByTime(200);
    result.close();
    result = EndGameModalHarness('playing', 'daily:2026-12-22');

    vi.advanceTimersByTime(1000);
    result = EndGameModalHarness('playing', 'daily:2026-12-22');
    expect(result.isOpen).toBe(false);
  });

  it('does not reopen when returning to a previously viewed puzzle after switching away', () => {
    let result = EndGameModalHarness('won', 'daily:2026-12-22');
    result.openNow();
    result = EndGameModalHarness('won', 'daily:2026-12-22');
    expect(result.isOpen).toBe(true);

    // Switch to Practice and then back to Daily
    result = EndGameModalHarness('playing', 'practice:cisco-ramon');
    expect(result.isOpen).toBe(false);

    result = EndGameModalHarness('won', 'daily:2026-12-22');
    expect(result.isOpen).toBe(false);
  });

  it('ignores openNow while the active puzzle is still in progress', () => {
    let result = EndGameModalHarness('playing', 'daily:2026-12-22');
    result.openNow();
    result = EndGameModalHarness('playing', 'daily:2026-12-22');
    expect(result.isOpen).toBe(false);
  });
});

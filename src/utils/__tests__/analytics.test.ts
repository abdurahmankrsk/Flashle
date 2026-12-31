import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { trackPageView } from '../analytics';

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
}

const mockStorage = new LocalStorageMock();
const originalWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
const originalStorageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

describe('analytics trackPageView returning-visitor cohort', () => {
  let umamiTrack: ReturnType<typeof vi.fn>;
  let plausibleTrack: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockStorage.clear();
    umamiTrack = vi.fn();
    plausibleTrack = vi.fn();

    Object.defineProperty(globalThis, 'localStorage', {
      value: mockStorage,
      configurable: true,
      writable: true,
    });

    Object.defineProperty(globalThis, 'window', {
      value: {
        umami: { track: umamiTrack },
        plausible: plausibleTrack,
      },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    if (originalWindowDescriptor) {
      Object.defineProperty(globalThis, 'window', originalWindowDescriptor);
    } else {
      delete (globalThis as Record<string, unknown>).window;
    }
    if (originalStorageDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', originalStorageDescriptor);
    }
  });

  it('tracks a returning visitor across Sarajevo midnight even when still the same UTC date', () => {
    // 2026-12-30 23:30 Sarajevo (CET = UTC+1) -> 2026-12-30T22:30:00Z
    trackPageView(new Date('2026-12-30T22:30:00Z'));
    expect(localStorage.getItem('flashle_last_visit_date')).toBe('2026-12-30');
    expect(umamiTrack).toHaveBeenCalledWith('pageview', {});
    expect(umamiTrack).not.toHaveBeenCalledWith('returning_visitor', expect.anything());

    umamiTrack.mockClear();

    // 2026-12-31 00:15 Sarajevo (CET = UTC+1) -> 2026-12-30T23:15:00Z (still Dec 30 in UTC!)
    trackPageView(new Date('2026-12-30T23:15:00Z'));
    expect(localStorage.getItem('flashle_last_visit_date')).toBe('2026-12-31');
    expect(umamiTrack).toHaveBeenCalledWith('returning_visitor', { daysSinceLastVisit: 1 });
  });

  it('does not emit NaN daysSinceLastVisit when stored last visit date is corrupted and self-heals storage', () => {
    localStorage.setItem('flashle_last_visit_date', 'not-a-valid-date');

    trackPageView(new Date('2026-12-31T12:00:00Z'));

    expect(umamiTrack).toHaveBeenCalledWith('pageview', {});
    expect(umamiTrack).not.toHaveBeenCalledWith('returning_visitor', expect.anything());
    expect(localStorage.getItem('flashle_last_visit_date')).toBe('2026-12-31');
  });

  it('does not emit a bogus returning_visitor event when last visit date is in the future', () => {
    localStorage.setItem('flashle_last_visit_date', '2027-01-05');

    trackPageView(new Date('2026-12-31T12:00:00Z'));

    expect(umamiTrack).toHaveBeenCalledWith('pageview', {});
    expect(umamiTrack).not.toHaveBeenCalledWith('returning_visitor', expect.anything());
    expect(localStorage.getItem('flashle_last_visit_date')).toBe('2026-12-31');
  });

  it('reports multi-day gaps accurately and does not double-emit on same-day repeat visits', () => {
    localStorage.setItem('flashle_last_visit_date', '2026-12-26');

    trackPageView(new Date('2026-12-31T12:00:00Z'));
    expect(umamiTrack).toHaveBeenCalledWith('returning_visitor', { daysSinceLastVisit: 5 });

    umamiTrack.mockClear();
    trackPageView(new Date('2026-12-31T18:00:00Z'));
    expect(umamiTrack).toHaveBeenCalledWith('pageview', {});
    expect(umamiTrack).not.toHaveBeenCalledWith('returning_visitor', expect.anything());
  });

  it('still dispatches to Plausible if Umami throws', () => {
    umamiTrack.mockImplementation(() => {
      throw new Error('umami blocked');
    });

    trackPageView(new Date('2026-12-31T12:00:00Z'));
    expect(plausibleTrack).toHaveBeenCalledWith('pageview', { props: {} });
  });
});

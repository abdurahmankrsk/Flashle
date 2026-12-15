import { describe, expect, it } from 'vitest';
import { getTimeUntilNextMidnight } from '../daily';

describe('Countdown to the next Sarajevo puzzle', () => {
  it.each([
    ['just before the new year', '2026-12-31T22:59:59.900Z', '00:00:01'],
    ['at local midnight', '2026-12-31T23:00:00Z', '24:00:00'],
    ['at the start of a short day', '2027-03-27T23:00:00Z', '23:00:00'],
    ['before the spring jump', '2027-03-28T00:59:59Z', '21:00:01'],
    ['after the spring jump', '2027-03-28T01:00:00Z', '21:00:00'],
    ['at the start of a long day', '2026-10-24T22:00:00Z', '25:00:00'],
    ['before the autumn rollback', '2026-10-25T00:59:59Z', '22:00:01'],
    ['after the autumn rollback', '2026-10-25T01:00:00Z', '22:00:00'],
  ])('shows the remaining time %s', (_, instant, expected) => {
    expect(getTimeUntilNextMidnight(new Date(instant)).formatted).toBe(expected);
  });
});

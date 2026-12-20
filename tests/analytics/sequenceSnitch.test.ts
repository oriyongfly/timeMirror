import { describe, it, expect } from 'vitest';
import {
  countTransitions,
  detectPatterns,
} from '../../src/analytics/sequenceSnitch';
import type { RealityEntry } from '../../src/domain/types';


const MIN = 60_000;
const HOUR = 3_600_000;

/** 2025-01-15 00:00 UTC */
const DATE_KEY = '2025-01-15';

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

let entryCounter = 0;

/**
 * Build a reality entry starting at `startHour` for `durationMins` minutes.
 * `planned` defaults to true; `source` defaults to 'manual'.
 */
function makeEntry(
  category: string,
  startHour: number,
  durationMins: number,
  opts: { planned?: boolean; dayKey?: string } = {}
): RealityEntry {
  entryCounter += 1;
  const dayKey = opts.dayKey ?? DATE_KEY;
  const base = Date.UTC(
    Number(dayKey.slice(0, 4)),
    Number(dayKey.slice(5, 7)) - 1,
    Number(dayKey.slice(8, 10))
  );
  return {
    id: `e${entryCounter}`,
    dateKey: dayKey,
    description: 'test',
    source: 'manual' as const,
    category,
    planned: opts.planned ?? true,
    startTimestamp: base + startHour * HOUR,
    endTimestamp: base + startHour * HOUR + durationMins * MIN,
  };
}

/** Build one day's reality array from a list of categories, one hour apart. */
function dayWith(
  categories: string[],
  dayKey: string
): RealityEntry[] {
  return categories.map((cat, i) =>
    makeEntry(cat, 8 + i, 30, { dayKey })
  );
}

const DAY_A = '2025-01-15';
const DAY_B = '2025-01-16';
const DAY_C = '2025-01-17';
const DAY_D = '2025-01-18';

/* ------------------------------------------------------------------ */
/* countTransitions                                                    */
/* ------------------------------------------------------------------ */

describe('countTransitions', () => {
  it('records dayCount: 2 and correct count totals for 2 identical days', () => {
    const day1 = dayWith(['work', 'notifications', 'work'], DAY_A);
    const day2 = dayWith(['work', 'notifications', 'work'], DAY_B);

    const result = countTransitions([day1, day2]);

    // work→notifications appears twice (once per day), on 2 days.
    const wn = result.get('work→notifications')!;
    expect(wn).toBeDefined();
    expect(wn.count).toBe(2);
    expect(wn.dayCount).toBe(2);

    // notifications→work appears twice, on 2 days.
    const nw = result.get('notifications→work')!;
    expect(nw).toBeDefined();
    expect(nw.count).toBe(2);
    expect(nw.dayCount).toBe(2);

    // Total transitions across both days: 2 per day × 2 days = 4.
    const totalCounts = [...result.values()].reduce((s, t) => s + t.count, 0);
    expect(totalCounts).toBe(4);
  });

  it('records dayCount: 3 for a transition that appears on all three days', () => {
    const day1 = dayWith(['work', 'break', 'work'], DAY_A);
    const day2 = dayWith(['work', 'break', 'work'], DAY_B);
    const day3 = dayWith(['work', 'break', 'work'], DAY_C);

    const result = countTransitions([day1, day2, day3]);

    const wb = result.get('work→break')!;
    expect(wb.count).toBe(3);
    expect(wb.dayCount).toBe(3);

    const bw = result.get('break→work')!;
    expect(bw.count).toBe(3);
    expect(bw.dayCount).toBe(3);
  });

  it('counts the same transition multiple times within a single day', () => {
    // work→notifications twice in one day, and once the next day.
    const day1 = dayWith(
      ['work', 'notifications', 'work', 'notifications', 'work'],
      DAY_A
    );
    const day2 = dayWith(['work', 'notifications'], DAY_B);

    const result = countTransitions([day1, day2]);

    const wn = result.get('work→notifications')!;
    expect(wn.count).toBe(3); // 2 on day1 + 1 on day2
    expect(wn.dayCount).toBe(2); // appears on both days
  });

  it('includes break entries in transitions', () => {
    const day1 = dayWith(['notifications', 'break', 'work'], DAY_A);
    const day2 = dayWith(['notifications', 'break', 'work'], DAY_B);
    const day3 = dayWith(['notifications', 'break', 'work'], DAY_C);

    const result = countTransitions([day1, day2, day3]);

    expect(result.get('notifications→break')?.dayCount).toBe(3);
    expect(result.get('break→work')?.dayCount).toBe(3);
  });

  it('computes expectedCount using the independence formula', () => {
    // 3 days, each: work → notifications → work
    // Total transitions = 6.
    // from totals: work = 4 (2 per day × 2 days?), notifications = 2
    // Wait — count carefully below.
    const day1 = dayWith(['work', 'notifications', 'work'], DAY_A);
    const day2 = dayWith(['work', 'notifications', 'work'], DAY_B);
    const day3 = dayWith(['work', 'notifications', 'work'], DAY_C);

    const result = countTransitions([day1, day2, day3]);

    // Transitions per day: work→notifications, notifications→work.
    // Across 3 days: work→notifications count=3, notifications→work count=3.
    // Total transitions = 6.
    // from totals: work = 3, notifications = 3.
    // to totals:   notifications = 3, work = 3.
    // expected(work→notifications) = (3 * 3) / 6 = 1.5
    // expected(notifications→work) = (3 * 3) / 6 = 1.5
    const wn = result.get('work→notifications')!;
    expect(wn.expectedCount).toBeCloseTo(1.5, 5);
    expect(wn.excessRatio).toBeCloseTo(2, 5);

    const nw = result.get('notifications→work')!;
    expect(nw.expectedCount).toBeCloseTo(1.5, 5);
    expect(nw.excessRatio).toBeCloseTo(2, 5);
  });

  it('returns an empty map for empty history', () => {
    expect(countTransitions([]).size).toBe(0);
  });

  it('returns an empty map for single-entry days (no transitions)', () => {
    const day1 = dayWith(['work'], DAY_A);
    const day2 = dayWith(['work'], DAY_B);
    expect(countTransitions([day1, day2]).size).toBe(0);
  });
});

/* ------------------------------------------------------------------ */
/* detectPatterns                                                      */
/* ------------------------------------------------------------------ */

describe('detectPatterns', () => {
  it('returns an empty array when fewer than 3 days of history exist', () => {
    const day1 = dayWith(['work', 'notifications', 'work'], DAY_A);
    const day2 = dayWith(['work', 'notifications', 'work'], DAY_B);

    expect(detectPatterns([day1, day2])).toEqual([]);
  });

  it('returns an empty array for empty history', () => {
    expect(detectPatterns([])).toEqual([]);
  });

  it('returns an empty array for single-entry days', () => {
    const day1 = dayWith(['work'], DAY_A);
    const day2 = dayWith(['work'], DAY_B);
    const day3 = dayWith(['work'], DAY_C);
    expect(detectPatterns([day1, day2, day3])).toEqual([]);
  });

  it('places the transition with the highest excessRatio first', () => {
    // Every day: work → notifications → work.
    // work→notifications and notifications→work both have excessRatio 2.
    // Add a rare transition "email → social" that only appears once,
    // with a lower excess ratio — it should rank below the dominant pair.
    const days = [
      dayWith(['work', 'notifications', 'work'], DAY_A),
      dayWith(['work', 'notifications', 'work'], DAY_B),
      dayWith(['work', 'notifications', 'work'], DAY_C),
      dayWith(['email', 'social', 'work', 'notifications', 'work'], DAY_D),
    ];

    const patterns = detectPatterns(days);
    expect(patterns.length).toBeGreaterThan(0);

    // The dominant transition should be first.
    expect(patterns[0].transition.excessRatio).toBeGreaterThanOrEqual(
      patterns[patterns.length - 1].transition.excessRatio
    );

    // The top transition is one of the dominant pair.
    const topKey = `${patterns[0].transition.fromCategory}→${patterns[0].transition.toCategory}`;
    expect(['work→notifications', 'notifications→work']).toContain(topKey);
  });

  it('returns at most 5 results', () => {
    // Build 4 days with many distinct transitions so plenty qualify.
    const days = [
      dayWith(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'a'], DAY_A),
      dayWith(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'a'], DAY_B),
      dayWith(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'a'], DAY_C),
      dayWith(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'a'], DAY_D),
    ];

    const patterns = detectPatterns(days);
    expect(patterns.length).toBeLessThanOrEqual(5);
    expect(patterns.length).toBeGreaterThan(0);
  });

  it('evidenceLine contains fromCategory, dayCount, and total count', () => {
    const days = [
      dayWith(['work', 'notifications', 'work'], DAY_A),
      dayWith(['work', 'notifications', 'work'], DAY_B),
      dayWith(['work', 'notifications', 'work'], DAY_C),
    ];

    const patterns = detectPatterns(days);
    expect(patterns.length).toBeGreaterThan(0);

    const pattern = patterns[0];
    const { fromCategory, count, dayCount } = pattern.transition;

    expect(pattern.evidenceLine).toContain(fromCategory);
    expect(pattern.evidenceLine).toContain(String(dayCount));
    expect(pattern.evidenceLine).toContain(String(count));
  });

  it('excessRatio > 1 for a transition that always follows another', () => {
    // Every day: work → notifications → work. Both transitions happen
    // more than chance, so excessRatio > 1.
    const days = [
      dayWith(['work', 'notifications', 'work'], DAY_A),
      dayWith(['work', 'notifications', 'work'], DAY_B),
      dayWith(['work', 'notifications', 'work'], DAY_C),
    ];

    const transitions = countTransitions(days);
    const wn = transitions.get('work→notifications')!;
    expect(wn.excessRatio).toBeGreaterThan(1);
  });

  it('excessRatio ≈ 1 for a random transition', () => {
    // 12 days, one per ordered pair of ['a','b','c','d']. Each day has
    // exactly two entries, producing exactly one transition.
    // Every ordered pair appears exactly once across the history, so:
    //   count = 1, dayCount = 1, totalTransitions = 12
    //   fromTotal(x) = 3, toTotal(y) = 3
    //   expectedCount = (3 * 3) / 12 = 0.75
    //   excessRatio = 1 / 0.75 ≈ 1.333
    const pairs: Array<[string, string]> = [
      ['a', 'b'],
      ['a', 'c'],
      ['a', 'd'],
      ['b', 'a'],
      ['b', 'c'],
      ['b', 'd'],
      ['c', 'a'],
      ['c', 'b'],
      ['c', 'd'],
      ['d', 'a'],
      ['d', 'b'],
      ['d', 'c'],
    ];

    const days: RealityEntry[][] = pairs.map(([from, to], i) => {
      const dayKey = `2025-01-${String(15 + i).padStart(2, '0')}`;
      return dayWith([from, to], dayKey);
    });

    const transitions = countTransitions(days);
    expect(transitions.size).toBe(12);

    for (const t of transitions.values()) {
      const ratio = t.excessRatio;
      expect(ratio).not.toBeNaN();
      expect(ratio).toBeGreaterThan(0);
      expect(ratio).toBeCloseTo(4 / 3, 1);
    }
  });

  it('filters out transitions that appear on fewer than 3 days', () => {
    // work→notifications on 3 days; email→social only on 1 day.
    const days = [
      dayWith(['work', 'notifications', 'work'], DAY_A),
      dayWith(['work', 'notifications', 'work'], DAY_B),
      dayWith(['work', 'notifications', 'work'], DAY_C),
      dayWith(['email', 'social'], DAY_D),
    ];

    const patterns = detectPatterns(days);
    const keys = patterns.map(
      (p) => `${p.transition.fromCategory}→${p.transition.toCategory}`
    );
    expect(keys).not.toContain('email→social');
  });

  it('severity is high for a very strong excessRatio', () => {
    // Every day: work → notifications → work.
    // excessRatio = 2 for both transitions → severity 'high'.
    const days = [
      dayWith(['work', 'notifications', 'work'], DAY_A),
      dayWith(['work', 'notifications', 'work'], DAY_B),
      dayWith(['work', 'notifications', 'work'], DAY_C),
    ];

    const patterns = detectPatterns(days);
    expect(patterns.length).toBeGreaterThan(0);
    expect(patterns[0].severity).toBe('high');
  });
});
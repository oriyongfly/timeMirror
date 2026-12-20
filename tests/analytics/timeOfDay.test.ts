import { describe, it, expect } from 'vitest';
import {
  aggregateHourlyHistory,
  bestFocusHour,
  highestFailureHour,
} from '../../src/analytics/timeOfDay';
import type { RealityEntry } from '../../src/domain/types';

const MIN = 60_000;
const HOUR = 3_600_000;

const DATE_KEY = '2025-01-15';

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

let entryCounter = 0;

function baseForDay(dayKey: string): number {
  return Date.UTC(
    Number(dayKey.slice(0, 4)),
    Number(dayKey.slice(5, 7)) - 1,
    Number(dayKey.slice(8, 10))
  );
}

function makeEntry(
  category: string,
  startHour: number,
  durationMins: number,
  opts: {
    planned?: boolean;
    dayKey?: string;
    startMin?: number;
  } = {}
): RealityEntry {
  entryCounter += 1;
  const dayKey = opts.dayKey ?? DATE_KEY;
  const base = baseForDay(dayKey);
  const start = base + startHour * HOUR + (opts.startMin ?? 0) * MIN;
  return {
    id: `e${entryCounter}`,
    dateKey: dayKey,
    description: 'test',
    source: 'manual' as const,
    category,
    planned: opts.planned ?? true,
    startTimestamp: start,
    endTimestamp: start + durationMins * MIN,
  };
}

const DAY_A = '2025-01-15';
const DAY_B = '2025-01-16';
const DAY_C = '2025-01-17';

/* ------------------------------------------------------------------ */
/* aggregateHourlyHistory                                              */
/* ------------------------------------------------------------------ */

describe('aggregateHourlyHistory', () => {
  it('returns an empty map for empty history', () => {
    expect(aggregateHourlyHistory([]).size).toBe(0);
  });

  it('gives dayCount: 3 for all active hours with 3 identical days', () => {
    // Each day: 60 planned mins in hour 9, 30 planned mins in hour 10.
    const makeDay = (dayKey: string): RealityEntry[] => [
      makeEntry('work', 9, 60, { dayKey }),
      makeEntry('work', 10, 30, { dayKey }),
    ];
    const days = [makeDay(DAY_A), makeDay(DAY_B), makeDay(DAY_C)];

    const profile = aggregateHourlyHistory(days);

    const nine = profile.get(9)!;
    expect(nine.dayCount).toBe(3);
    expect(nine.avgPlannedMins).toBeCloseTo(60, 5);

    const ten = profile.get(10)!;
    expect(ten.dayCount).toBe(3);
    expect(ten.avgPlannedMins).toBeCloseTo(30, 5);
  });

  it('computes averages correctly when days vary', () => {
    // Day A: hour 9 has 60 planned mins. Day B: hour 9 has 30 planned mins.
    // Both days count toward hour 9's dayCount → avg = (60 + 30) / 2 = 45.
    const days: RealityEntry[][] = [
      [makeEntry('work', 9, 60, { dayKey: DAY_A })],
      [makeEntry('work', 9, 30, { dayKey: DAY_B })],
    ];

    const profile = aggregateHourlyHistory(days);
    const nine = profile.get(9)!;
    expect(nine.dayCount).toBe(2);
    expect(nine.avgPlannedMins).toBeCloseTo(45, 5);
  });

  it('does not let sparse days drag down an hour that is absent on them', () => {
    // Hour 9 is active on day A only (60 mins); day B has nothing in hour 9.
    // dayCount for hour 9 is 1, so the average stays 60, not 30.
    const days: RealityEntry[][] = [
      [makeEntry('work', 9, 60, { dayKey: DAY_A })],
      [makeEntry('work', 14, 60, { dayKey: DAY_B })],
    ];

    const profile = aggregateHourlyHistory(days);
    expect(profile.get(9)!.dayCount).toBe(1);
    expect(profile.get(9)!.avgPlannedMins).toBeCloseTo(60, 5);
    expect(profile.get(14)!.dayCount).toBe(1);
    expect(profile.get(14)!.avgPlannedMins).toBeCloseTo(60, 5);
  });

  it('aggregates interruptions per hour, excluding breaks', () => {
    // Two days. Hour 11 has a 15-min notifications interruption each day.
    // Hour 12 has a 15-min break each day — breaks are excluded.
    const makeDay = (dayKey: string): RealityEntry[] => [
      makeEntry('notifications', 11, 15, {
        dayKey,
        planned: false,
      }),
      makeEntry('break', 12, 15, { dayKey, planned: false }),
    ];
    const days = [makeDay(DAY_A), makeDay(DAY_B)];

    const profile = aggregateHourlyHistory(days);

    const eleven = profile.get(11)!;
    expect(eleven.dayCount).toBe(2);
    expect(eleven.avgInterruptionCount).toBeCloseTo(1, 5); // 1 per day
    expect(eleven.avgInterruptionMins).toBeCloseTo(15, 5);

    // Hour 12 has no non-break interruptions → it appears only because the
    // break entry is still in the day array? No: breaks are excluded from
    // interruptions, and there are no planned entries in hour 12, so hour 12
    // is absent from the profile.
    expect(profile.has(12)).toBe(false);
  });

  it('includes planned minutes and interruptions in the same hour', () => {
    // Hour 9: 30 planned mins + 1 interruption of 15 mins per day.
    const makeDay = (dayKey: string): RealityEntry[] => [
      makeEntry('work', 9, 30, { dayKey }),
      makeEntry('notifications', 9, 15, {
        dayKey,
        planned: false,
        startMin: 30,
      }),
    ];
    const days = [makeDay(DAY_A), makeDay(DAY_B)];

    const profile = aggregateHourlyHistory(days);
    const nine = profile.get(9)!;
    expect(nine.dayCount).toBe(2);
    expect(nine.avgPlannedMins).toBeCloseTo(30, 5);
    expect(nine.avgInterruptionCount).toBeCloseTo(1, 5);
    expect(nine.avgInterruptionMins).toBeCloseTo(15, 5);
  });

  it('splits a multi-hour planned entry proportionally (inherited from hourlyProductivity)', () => {
    // 90 planned mins starting at 09:30 → 30 in hour 9, 60 in hour 10.
    const days: RealityEntry[][] = [
      [makeEntry('work', 9, 90, { dayKey: DAY_A, startMin: 30 })],
    ];

    const profile = aggregateHourlyHistory(days);
    expect(profile.get(9)!.avgPlannedMins).toBeCloseTo(30, 5);
    expect(profile.get(10)!.avgPlannedMins).toBeCloseTo(60, 5);
    expect(profile.get(9)!.dayCount).toBe(1);
    expect(profile.get(10)!.dayCount).toBe(1);
  });
});

/* ------------------------------------------------------------------ */
/* bestFocusHour                                                       */
/* ------------------------------------------------------------------ */

describe('bestFocusHour', () => {
  it('returns null for an empty profile', () => {
    expect(bestFocusHour(new Map())).toBeNull();
  });

  it('returns the hour with the highest avgPlannedMins', () => {
    // Across all days, hour 9 has more planned work than any other hour.
    const makeDay = (dayKey: string): RealityEntry[] => [
      makeEntry('work', 9, 90, { dayKey }),
      makeEntry('work', 10, 30, { dayKey }),
    ];
    const days = [makeDay(DAY_A), makeDay(DAY_B), makeDay(DAY_C)];

    const profile = aggregateHourlyHistory(days);
    expect(bestFocusHour(profile)).toBe(9);
  });

  it('breaks ties by first-seen hour', () => {
    // Hour 9 and hour 10 both have 60 avgPlannedMins; whichever is iterated
    // first wins. Map insertion order follows hourlyProductivity's key order,
    // so hour 9 is inserted first.
    const days: RealityEntry[][] = [
      [
        makeEntry('work', 9, 60, { dayKey: DAY_A }),
        makeEntry('work', 10, 60, { dayKey: DAY_A }),
      ],
    ];

    const profile = aggregateHourlyHistory(days);
    expect(bestFocusHour(profile)).toBe(9);
  });
});

/* ------------------------------------------------------------------ */
/* highestFailureHour                                                  */
/* ------------------------------------------------------------------ */

describe('highestFailureHour', () => {
  it('returns null for an empty profile', () => {
    expect(highestFailureHour(new Map())).toBeNull();
  });

  it('returns the hour with the most interruptions', () => {
    // Hour 11 has an interruption every day; hour 9 has none.
    const makeDay = (dayKey: string): RealityEntry[] => [
      makeEntry('work', 9, 60, { dayKey }),
      makeEntry('notifications', 11, 15, {
        dayKey,
        planned: false,
      }),
    ];
    const days = [makeDay(DAY_A), makeDay(DAY_B), makeDay(DAY_C)];

    const profile = aggregateHourlyHistory(days);
    expect(highestFailureHour(profile)).toBe(11);
  });

  it('returns the hour with the highest average interruption count across varying days', () => {
    // Hour 11: 1 interruption on day A, 2 on day B → avg 1.5.
    // Hour 14: 1 interruption on day A only → avg 1.0 (dayCount 1).
    const days: RealityEntry[][] = [
      [
        makeEntry('notifications', 11, 10, {
          dayKey: DAY_A,
          planned: false,
          startMin: 0,
        }),
        makeEntry('notifications', 14, 10, {
          dayKey: DAY_A,
          planned: false,
        }),
      ],
      [
        makeEntry('notifications', 11, 10, {
          dayKey: DAY_B,
          planned: false,
          startMin: 0,
        }),
        makeEntry('notifications', 11, 10, {
          dayKey: DAY_B,
          planned: false,
          startMin: 20,
        }),
      ],
    ];

    const profile = aggregateHourlyHistory(days);
    expect(highestFailureHour(profile)).toBe(11);
  });
});

/* ------------------------------------------------------------------ */
/* Combined scenario                                                   */
/* ------------------------------------------------------------------ */

describe('time-of-day combined scenario', () => {
  it('identifies hour 9 as best focus and hour 11 as highest failure across 3 days', () => {
    // Each day: 60 planned mins in hour 9, 30 in hour 10, and a 15-min
    // interruption in hour 11.
    const makeDay = (dayKey: string): RealityEntry[] => [
      makeEntry('work', 9, 60, { dayKey }),
      makeEntry('work', 10, 30, { dayKey }),
      makeEntry('notifications', 11, 15, {
        dayKey,
        planned: false,
      }),
    ];
    const days = [makeDay(DAY_A), makeDay(DAY_B), makeDay(DAY_C)];

    const profile = aggregateHourlyHistory(days);
    expect(bestFocusHour(profile)).toBe(9);
    expect(highestFailureHour(profile)).toBe(11);
  });
});
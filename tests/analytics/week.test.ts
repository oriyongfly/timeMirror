import { describe, it, expect } from 'vitest';
import {
  buildWeekSummary,
  weekFidelity,
  type WeekSummary,
} from '../../src/analytics/week';
import type { DailySummary, RealityEntry } from '../../src/domain/types';

const MIN = 60_000;
const HOUR = 3_600_000;

function makeSummary(
  dateKey: string,
  overrides: Partial<DailySummary> = {}
): DailySummary {
  return {
    dateKey,
    planFidelity: 80,
    interruptionCount: 0,
    interruptionCost: 0,
    longestFocusRun: 0,
    contextSwitches: 0,
    unaccountedMins: 0,
    avgBlockExecution: 0,
    bestFocusHour: null,
    highestFailureHour: null,
    totalPlannedMins: 300,
    totalRealityMins: 300,
    ...overrides,
  };
}

function makeRealityEntry(
  dateKey: string,
  category: string,
  startHour: number
): RealityEntry {
  const [y, m, d] = dateKey.split('-').map(Number);
  const base = Date.UTC(y, m - 1, d);
  return {
    id: `${dateKey}-${category}-${startHour}`,
    dateKey,
    description: 'test',
    source: 'manual' as const,
    category,
    planned: true,
    startTimestamp: base + startHour * HOUR,
    endTimestamp: base + startHour * HOUR + 30 * MIN,
  };
}

const END_KEY = '2025-01-21';
const WINDOW_KEYS = [
  '2025-01-15',
  '2025-01-16',
  '2025-01-17',
  '2025-01-18',
  '2025-01-19',
  '2025-01-20',
  '2025-01-21',
];

/* ------------------------------------------------------------------ */
/* buildWeekSummary                                                    */
/* ------------------------------------------------------------------ */

describe('buildWeekSummary', () => {
  it('returns exactly seven day bars, oldest first', () => {
    const summary = buildWeekSummary([], END_KEY, {});
    expect(summary.days).toHaveLength(7);
    expect(summary.days.map((d) => d.dateKey)).toEqual(WINDOW_KEYS);
  });

  it('marks days without a summary as hasData: false with zero metrics', () => {
    const summary = buildWeekSummary([], END_KEY, {});
    for (const day of summary.days) {
      expect(day.hasData).toBe(false);
      expect(day.planFidelity).toBe(0);
      expect(day.totalRealityMins).toBe(0);
    }
  });

  it('sums totals from matched summaries only', () => {
    const summaries: DailySummary[] = [
      makeSummary('2025-01-15', { planFidelity: 80, totalRealityMins: 300 }),
      makeSummary('2025-01-17', { planFidelity: 60, totalRealityMins: 200 }),
      // Outside the window — must be excluded.
      makeSummary('2025-01-10', { planFidelity: 100, totalRealityMins: 500 }),
    ];

    const summary = buildWeekSummary(summaries, END_KEY, {});

    expect(summary.totalPlannedMins).toBe(600);
    expect(summary.totalRealityMins).toBe(500);
    // 0.8 * 300 + 0.6 * 200 = 240 + 120 = 360
    expect(summary.totalPlannedRealityMins).toBeCloseTo(360, 5);
  });

  it('picks the best and worst day among days with data', () => {
    const summaries: DailySummary[] = [
      makeSummary('2025-01-15', { planFidelity: 40 }),
      makeSummary('2025-01-16', { planFidelity: 90 }),
      makeSummary('2025-01-17', { planFidelity: 60 }),
    ];

    const summary = buildWeekSummary(summaries, END_KEY, {});
    expect(summary.bestDay?.dateKey).toBe('2025-01-16');
    expect(summary.worstDay?.dateKey).toBe('2025-01-15');
  });

  it('breaks ties by choosing the earlier date', () => {
    const summaries: DailySummary[] = [
      makeSummary('2025-01-15', { planFidelity: 70 }),
      makeSummary('2025-01-17', { planFidelity: 70 }),
    ];

    const summary = buildWeekSummary(summaries, END_KEY, {});
    expect(summary.bestDay?.dateKey).toBe('2025-01-15');
    expect(summary.worstDay?.dateKey).toBe('2025-01-15');
  });

  it('returns null best and worst when no summaries fall in the window', () => {
    const summaries: DailySummary[] = [
      makeSummary('2025-01-01', { planFidelity: 90 }),
    ];

    const summary = buildWeekSummary(summaries, END_KEY, {});
    expect(summary.bestDay).toBeNull();
    expect(summary.worstDay).toBeNull();
  });

  it('handles a single data day surrounded by six stubs', () => {
    const summaries: DailySummary[] = [
      makeSummary('2025-01-21', { planFidelity: 75, totalRealityMins: 120 }),
    ];

    const summary = buildWeekSummary(summaries, END_KEY, {});
    const withData = summary.days.filter((d) => d.hasData);
    expect(withData).toHaveLength(1);
    expect(withData[0].dateKey).toBe('2025-01-21');
    expect(summary.days.filter((d) => !d.hasData)).toHaveLength(6);
  });

  it('passes day-ordered reality arrays to the pattern engine', () => {
    // Three days with the same transition work → notifications → work.
    const realityByDay: Record<string, RealityEntry[]> = {
      '2025-01-15': [
        makeRealityEntry('2025-01-15', 'work', 8),
        makeRealityEntry('2025-01-15', 'notifications', 9),
        makeRealityEntry('2025-01-15', 'work', 10),
      ],
      '2025-01-16': [
        makeRealityEntry('2025-01-16', 'work', 8),
        makeRealityEntry('2025-01-16', 'notifications', 9),
        makeRealityEntry('2025-01-16', 'work', 10),
      ],
      '2025-01-17': [
        makeRealityEntry('2025-01-17', 'work', 8),
        makeRealityEntry('2025-01-17', 'notifications', 9),
        makeRealityEntry('2025-01-17', 'work', 10),
      ],
    };

    const summary = buildWeekSummary([], END_KEY, realityByDay);
    expect(summary.topPatterns.length).toBeGreaterThan(0);
    expect(summary.topPatterns.length).toBeLessThanOrEqual(3);
  });

  it('returns empty patterns when fewer than three days have reality data', () => {
    const realityByDay: Record<string, RealityEntry[]> = {
      '2025-01-15': [
        makeRealityEntry('2025-01-15', 'work', 8),
        makeRealityEntry('2025-01-15', 'notifications', 9),
      ],
      '2025-01-16': [
        makeRealityEntry('2025-01-16', 'work', 8),
        makeRealityEntry('2025-01-16', 'notifications', 9),
      ],
    };

    const summary = buildWeekSummary([], END_KEY, realityByDay);
    expect(summary.topPatterns).toEqual([]);
  });
});

/* ------------------------------------------------------------------ */
/* weekFidelity                                                        */
/* ------------------------------------------------------------------ */

describe('weekFidelity', () => {
  const baseSummary = (overrides: Partial<WeekSummary> = {}): WeekSummary => ({
    days: [],
    totalPlannedMins: 0,
    totalRealityMins: 0,
    totalPlannedRealityMins: 0,
    bestDay: null,
    worstDay: null,
    topPatterns: [],
    ...overrides,
  });

  it('computes the planned-reality share as a percentage', () => {
    const summary = baseSummary({
      totalRealityMins: 500,
      totalPlannedRealityMins: 360,
    });
    expect(weekFidelity(summary)).toBeCloseTo(72, 5);
  });

  it('returns 0 when total reality minutes are zero', () => {
    const summary = baseSummary({
      totalRealityMins: 0,
      totalPlannedRealityMins: 0,
    });
    expect(weekFidelity(summary)).toBe(0);
  });

  it('returns 100 when all reality minutes are planned', () => {
    const summary = baseSummary({
      totalRealityMins: 500,
      totalPlannedRealityMins: 500,
    });
    expect(weekFidelity(summary)).toBe(100);
  });
});
import { describe, it, expect } from 'vitest';
import {
  computeDayMetrics,
  computeBaselines,
  expressRelativeToBaseline,
} from '../../src/analytics/baselines';
import type { DayMetrics, Baseline } from '../../src/analytics/baselines';
import type { RealityEntry } from '../../src/domain/types';

const MIN = 60_000;
const HOUR = 3_600_000;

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
  const dayKey = opts.dayKey ?? '2025-01-15';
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

const SETTINGS = { dayStartHour: 8 };

/* ------------------------------------------------------------------ */
/* computeDayMetrics                                                   */
/* ------------------------------------------------------------------ */

describe('computeDayMetrics', () => {
  it('computes planFidelity, interruption stats, longest focus run, context switches', () => {
    // 08:00–08:30 health planned (30)
    // 08:30–10:00 work planned (90)
    // 09:00–09:15 notifications unplanned (15)  — interruption
    // 10:00–10:30 break unplanned (30)
    // 10:30–11:30 work planned (60)
    // Planned = 180; total = 225; planFidelity = 80.
    // Interruptions (non-break unplanned): 1, cost 15.
    // Longest focus run: 30 + 90 = 120, then 60.
    // Context switches (non-break): health → work → notifications → work → work
    //   → health→work, work→notifications, notifications→work = 3.
    const reality: RealityEntry[] = [
      makeEntry('health', 8, 30, { planned: true }),
      makeEntry('work', 8, 90, { planned: true, startMin: 30 }),
      makeEntry('notifications', 9, 15, { planned: false }),
      makeEntry('break', 10, 30, { planned: false }),
      makeEntry('work', 10, 60, { planned: true, startMin: 30 }),
    ];

    const m = computeDayMetrics(reality, SETTINGS);

    expect(m.dateKey).toBe('2025-01-15');
    expect(m.planFidelity).toBeCloseTo(80, 5);
    expect(m.interruptionCount).toBe(1);
    expect(m.interruptionCost).toBeCloseTo(15, 5);
    expect(m.longestFocusRun).toBeCloseTo(120, 5);
    expect(m.contextSwitches).toBe(3);
  });

  it('returns all-zero metrics for empty reality', () => {
    const m = computeDayMetrics([], SETTINGS);
    expect(m.dateKey).toBe('');
    expect(m.planFidelity).toBe(0);
    expect(m.interruptionCount).toBe(0);
    expect(m.interruptionCost).toBe(0);
    expect(m.longestFocusRun).toBe(0);
    expect(m.contextSwitches).toBe(0);
    expect(m.unaccountedMins).toBeGreaterThanOrEqual(0);
  });
});

/* ------------------------------------------------------------------ */
/* computeBaselines                                                    */
/* ------------------------------------------------------------------ */

function makeDayMetrics(
  dateKey: string,
  values: Partial<Omit<DayMetrics, 'dateKey'>>
): DayMetrics {
  return {
    dateKey,
    planFidelity: values.planFidelity ?? 0,
    interruptionCount: values.interruptionCount ?? 0,
    interruptionCost: values.interruptionCost ?? 0,
    longestFocusRun: values.longestFocusRun ?? 0,
    contextSwitches: values.contextSwitches ?? 0,
    unaccountedMins: values.unaccountedMins ?? 0,
  };
}

describe('computeBaselines', () => {
  it('returns an empty map for empty history', () => {
    expect(computeBaselines([], 7).size).toBe(0);
  });

  it('computes avg/min/max/sampleSize over 7 days with window: 7', () => {
    const history: DayMetrics[] = [
      makeDayMetrics('2025-01-15', { interruptionCount: 1, longestFocusRun: 60 }),
      makeDayMetrics('2025-01-16', { interruptionCount: 3, longestFocusRun: 90 }),
      makeDayMetrics('2025-01-17', { interruptionCount: 2, longestFocusRun: 120 }),
      makeDayMetrics('2025-01-18', { interruptionCount: 4, longestFocusRun: 30 }),
      makeDayMetrics('2025-01-19', { interruptionCount: 0, longestFocusRun: 150 }),
      makeDayMetrics('2025-01-20', { interruptionCount: 5, longestFocusRun: 60 }),
      makeDayMetrics('2025-01-21', { interruptionCount: 2, longestFocusRun: 100 }),
    ];

    const baselines = computeBaselines(history, 7);
    expect(baselines.size).toBe(6);

    const ic = baselines.get('interruptionCount')!;
    expect(ic.sampleSize).toBe(7);
    expect(ic.avg).toBeCloseTo((1 + 3 + 2 + 4 + 0 + 5 + 2) / 7, 5);
    expect(ic.min).toBe(0);
    expect(ic.max).toBe(5);

    const lf = baselines.get('longestFocusRun')!;
    expect(lf.sampleSize).toBe(7);
    expect(lf.avg).toBeCloseTo((60 + 90 + 120 + 30 + 150 + 60 + 100) / 7, 5);
    expect(lf.min).toBe(30);
    expect(lf.max).toBe(150);
  });

  it('uses actual sample size when history is shorter than the window', () => {
    const history: DayMetrics[] = [
      makeDayMetrics('2025-01-15', { interruptionCount: 1 }),
      makeDayMetrics('2025-01-16', { interruptionCount: 2 }),
      makeDayMetrics('2025-01-17', { interruptionCount: 3 }),
    ];

    const baselines = computeBaselines(history, 7);
    const ic = baselines.get('interruptionCount')!;
    expect(ic.sampleSize).toBe(3);
    expect(ic.avg).toBeCloseTo(2, 5);
    expect(ic.min).toBe(1);
    expect(ic.max).toBe(3);
  });

  it('uses at most 30 most recent days when window: 30', () => {
    const history: DayMetrics[] = [];
    for (let i = 0; i < 40; i += 1) {
      history.push(
        makeDayMetrics(`2025-01-${String(1 + i).padStart(2, '0')}`, {
          interruptionCount: i,
        })
      );
    }

    const baselines = computeBaselines(history, 30);
    const ic = baselines.get('interruptionCount')!;
    expect(ic.sampleSize).toBe(30);
    expect(ic.avg).toBeCloseTo(24.5, 5);
    expect(ic.min).toBe(10);
    expect(ic.max).toBe(39);
  });

  it('handles a single-day history (min === max === avg, sampleSize 1)', () => {
    const history: DayMetrics[] = [
      makeDayMetrics('2025-01-15', { interruptionCount: 2, longestFocusRun: 45 }),
    ];

    const baselines = computeBaselines(history, 7);
    const ic = baselines.get('interruptionCount')!;
    expect(ic.sampleSize).toBe(1);
    expect(ic.avg).toBe(2);
    expect(ic.min).toBe(2);
    expect(ic.max).toBe(2);
  });

  it('handles all-zero values across the window', () => {
    const history: DayMetrics[] = [
      makeDayMetrics('2025-01-15', {}),
      makeDayMetrics('2025-01-16', {}),
      makeDayMetrics('2025-01-17', {}),
    ];

    const baselines = computeBaselines(history, 7);
    const ic = baselines.get('interruptionCount')!;
    expect(ic.avg).toBe(0);
    expect(ic.min).toBe(0);
    expect(ic.max).toBe(0);
    expect(ic.sampleSize).toBe(3);
  });
});

/* ------------------------------------------------------------------ */
/* expressRelativeToBaseline                                           */
/* ------------------------------------------------------------------ */

describe('expressRelativeToBaseline', () => {
  const baseline = (avg: number): Baseline => ({
    metric: 'interruptionCount',
    window: 7,
    avg,
    min: avg,
    max: avg,
    sampleSize: 7,
  });

  it('returns above when value exceeds avg by more than 10%', () => {
    expect(expressRelativeToBaseline(12, baseline(10))).toBe('above');
  });

  it('returns below when value is more than 10% below avg', () => {
    expect(expressRelativeToBaseline(8, baseline(10))).toBe('below');
  });

  it('returns at when value is within 10% of avg', () => {
    expect(expressRelativeToBaseline(10, baseline(10))).toBe('at');
    expect(expressRelativeToBaseline(10.5, baseline(10))).toBe('at');
    expect(expressRelativeToBaseline(9.5, baseline(10))).toBe('at');
  });

  it('returns at when avg is 0', () => {
    expect(expressRelativeToBaseline(0, baseline(0))).toBe('at');
    expect(expressRelativeToBaseline(5, baseline(0))).toBe('above');
    expect(expressRelativeToBaseline(-5, baseline(0))).toBe('below');
  });
});
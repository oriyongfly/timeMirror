// src/analytics/planCompleteness.ts
import type { PlanBlock, RealityEntry } from '../domain/types';
import {
  dayWindow,
  coveredIntervals,
  type Interval,
} from '../domain/dayWindow';

export interface GapRange {
  startMins: number;
  endMins: number;
}

export interface PlanCompletenessResult {
  coveredMinutes: number;
  completeness: number;
  gaps: GapRange[];
}

export interface CaptureHoursResult {
  coveredHours: number;
  completeness: number;
}

/**
 * Computes how much of the 24-hour day window [anchor, anchor + 1440 mins)
 * is covered by plan blocks matching `dateKey`. Overlaps are counted once.
 */
export function computePlanCompleteness(
  plan: PlanBlock[],
  dateKey: string,
  dayStartHour: number
): PlanCompletenessResult {
  const win = dayWindow(dateKey, dayStartHour);
  const matching = plan.filter((b) => b.dateKey === dateKey);
  const merged = coveredIntervals(matching, win);

  const spansMins: Array<[number, number]> = merged.map((iv) => [
    (iv.startMs - win.startMs) / 60_000,
    (iv.endMs - win.startMs) / 60_000,
  ]);

  let coveredMinutes = 0;
  for (const [start, end] of spansMins) {
    coveredMinutes += end - start;
  }

  const gaps: GapRange[] = [];
  let cursor = 0;
  for (const [start, end] of spansMins) {
    if (start > cursor) {
      gaps.push({ startMins: cursor, endMins: start });
    }
    cursor = Math.max(cursor, end);
  }
  if (cursor < 1440) {
    gaps.push({ startMins: cursor, endMins: 1440 });
  }

  return { coveredMinutes, completeness: coveredMinutes / 1440, gaps };
}

/**
 * Counts how many whole hours of the window are fully covered by the union of
 * reality entries matching `dateKey`. An hour counts only when fully covered.
 */
export function computeCaptureHours(
  reality: RealityEntry[],
  dateKey: string,
  dayStartHour: number
): CaptureHoursResult {
  const win = dayWindow(dateKey, dayStartHour);
  const matching = reality.filter((e) => e.dateKey === dateKey);
  const merged: Interval[] = coveredIntervals(matching, win);

  let coveredHours = 0;
  for (let hour = 0; hour < 24; hour++) {
    const hourStart = win.startMs + hour * 60 * 60_000;
    const hourEnd = hourStart + 60 * 60_000;
    const fullyCovered = merged.some(
      (iv) => iv.startMs <= hourStart && iv.endMs >= hourEnd
    );
    if (fullyCovered) coveredHours++;
  }

  return { coveredHours, completeness: coveredHours / 24 };
}
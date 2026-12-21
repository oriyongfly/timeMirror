// src/analytics/week.ts
import type { DailySummary, RealityEntry } from '../domain/types';
import { shiftDateKey } from '../domain/dates';
import { detectPatterns, type SnitchPattern } from './sequenceSnitch';

export interface WeekDayBar {
  dateKey: string;
  planFidelity: number;
  totalRealityMins: number;
  hasData: boolean;
}

export interface WeekSummary {
  days: WeekDayBar[];
  totalPlannedMins: number;
  totalRealityMins: number;
  totalPlannedRealityMins: number;
  bestDay: WeekDayBar | null;
  worstDay: WeekDayBar | null;
  topPatterns: SnitchPattern[];
}

const WINDOW_DAYS = 7;

/**
 * Build a seven-day summary ending at `endDateKey`.
 *
 * Days without a matching summary are still present as `hasData: false` bars
 * with zero metrics, so the chart always receives a stable seven-slot shape.
 * `topPatterns` is computed from the day-ordered reality arrays present in
 * `realityByDay` (the pattern engine enforces its own minimum-days rule).
 */
export function buildWeekSummary(
  summaries: DailySummary[],
  endDateKey: string,
  realityByDay: Record<string, RealityEntry[]>
): WeekSummary {
  // The seven date keys, oldest first.
  const dateKeys: string[] = [];
  for (let offset = WINDOW_DAYS - 1; offset >= 0; offset -= 1) {
    dateKeys.push(shiftDateKey(endDateKey, -offset));
  }

  const summaryByKey = new Map<string, DailySummary>();
  for (const s of summaries) summaryByKey.set(s.dateKey, s);

  const days: WeekDayBar[] = dateKeys.map((dateKey) => {
    const summary = summaryByKey.get(dateKey);
    if (!summary) {
      return {
        dateKey,
        planFidelity: 0,
        totalRealityMins: 0,
        hasData: false,
      };
    }
    return {
      dateKey,
      planFidelity: summary.planFidelity,
      totalRealityMins: summary.totalRealityMins,
      hasData: true,
    };
  });

  let totalPlannedMins = 0;
  let totalRealityMins = 0;
  let totalPlannedRealityMins = 0;

  for (const dateKey of dateKeys) {
    const summary = summaryByKey.get(dateKey);
    if (!summary) continue;
    totalPlannedMins += summary.totalPlannedMins;
    totalRealityMins += summary.totalRealityMins;
    totalPlannedRealityMins +=
      (summary.planFidelity / 100) * summary.totalRealityMins;
  }

  // Best/worst among days with data. Ties resolve to the earlier date.
  let bestDay: WeekDayBar | null = null;
  let worstDay: WeekDayBar | null = null;

  for (const day of days) {
    if (!day.hasData) continue;

    if (bestDay === null || day.planFidelity > bestDay.planFidelity) {
      bestDay = day;
    }
    if (worstDay === null || day.planFidelity < worstDay.planFidelity) {
      worstDay = day;
    }
  }

  // Day-ordered reality arrays for the pattern engine.
  const orderedReality: RealityEntry[][] = [];
  for (const dateKey of dateKeys) {
    const entries = realityByDay[dateKey];
    if (entries && entries.length > 0) orderedReality.push(entries);
  }
  const topPatterns = detectPatterns(orderedReality).slice(0, 3);

  return {
    days,
    totalPlannedMins,
    totalRealityMins,
    totalPlannedRealityMins,
    bestDay,
    worstDay,
    topPatterns,
  };
}

/** Planned-reality share of total reality minutes, as a percentage. */
export function weekFidelity(summary: WeekSummary): number {
  if (summary.totalRealityMins <= 0) return 0;
  return (summary.totalPlannedRealityMins / summary.totalRealityMins) * 100;
}
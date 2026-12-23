// src/analytics/planCompleteness.ts
import type { PlanBlock } from '../domain/types';

export interface GapRange {
  startMins: number;
  endMins: number;
}

export interface PlanCompletenessResult {
  coveredMinutes: number;
  completeness: number;
  gaps: GapRange[];
}

/**
 * Computes how much of the 24-hour day window [anchor, anchor + 1440 mins)
 * is covered by plan blocks matching `dateKey`.
 *
 * The anchor is local midnight of `dateKey` plus `dayStartHour` hours.
 */
export function computePlanCompleteness(
  plan: PlanBlock[],
  dateKey: string,
  dayStartHour: number
): PlanCompletenessResult {
  const [y, mo, d] = dateKey.split('-').map(Number);
  const anchor = new Date(y, mo - 1, d, dayStartHour, 0, 0).getTime();
  const windowEnd = anchor + 1440 * 60_000;

  // Clip each matching block to the 24-hour window, in minutes from anchor.
  const spans: Array<[number, number]> = [];
  for (const block of plan) {
    if (block.dateKey !== dateKey) continue;
    const blockStart = block.startTimestamp;
    const blockEnd = block.startTimestamp + block.durationMins * 60_000;
    const clippedStart = Math.max(blockStart, anchor);
    const clippedEnd = Math.min(blockEnd, windowEnd);
    if (clippedEnd <= clippedStart) continue;
    spans.push([
      (clippedStart - anchor) / 60_000,
      (clippedEnd - anchor) / 60_000,
    ]);
  }

  // Merge overlapping spans (same union logic as unaccountedMins in metrics.ts).
  spans.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Array<[number, number]> = [];
  for (const [start, end] of spans) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) {
      if (end > last[1]) last[1] = end;
    } else {
      merged.push([start, end]);
    }
  }

  let coveredMinutes = 0;
  for (const [start, end] of merged) {
    coveredMinutes += end - start;
  }

  // Derive gaps by walking the inverse of the merged spans.
  const gaps: GapRange[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      gaps.push({ startMins: cursor, endMins: start });
    }
    cursor = Math.max(cursor, end);
  }
  if (cursor < 1440) {
    gaps.push({ startMins: cursor, endMins: 1440 });
  }

  const completeness = coveredMinutes / 1440;

  return { coveredMinutes, completeness, gaps };
}
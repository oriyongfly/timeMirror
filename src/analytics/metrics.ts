import type { PlanBlock, RealityEntry } from '../domain/types';

export const ADHERENCE_TOLERANCE_MINS = 15;

const MS_PER_MIN = 60_000;
const MS_PER_HOUR = 3_600_000;

/** Duration of a reality entry in minutes, from absolute timestamps. */
function computeDurationMins(entry: RealityEntry): number {
  return Math.max(0, (entry.endTimestamp - entry.startTimestamp) / MS_PER_MIN);
}

/* ------------------------------------------------------------------ */
/* 1. Block Execution                                                  */
/* ------------------------------------------------------------------ */

export function blockExecution(block: PlanBlock, reality: RealityEntry[]): number {
  if (!block.durationMins || block.durationMins <= 0) return 0;

  let actualMins = 0;
  for (const entry of reality) {
    if (entry.linkedPlanBlockId === block.id) {
      actualMins += computeDurationMins(entry);
    }
  }

  if (actualMins === 0) return 0;

  const pct = (actualMins / block.durationMins) * 100;
  return Math.min(pct, 200);
}

/* ------------------------------------------------------------------ */
/* 2. Plan Adherence                                                   */
/* ------------------------------------------------------------------ */

export function planAdherence(plan: PlanBlock[], reality: RealityEntry[]): number {
  if (plan.length === 0) return 0;

  const toleranceMs = ADHERENCE_TOLERANCE_MINS * MS_PER_MIN;
  let adhered = 0;

  for (const block of plan) {
    const hasAdherentEntry = reality.some(
      (entry) =>
        entry.linkedPlanBlockId === block.id &&
        Math.abs(entry.startTimestamp - block.startTimestamp) <= toleranceMs
    );
    if (hasAdherentEntry) adhered += 1;
  }

  return (adhered / plan.length) * 100;
}

/* ------------------------------------------------------------------ */
/* 3. Interruption Count and Cost                                      */
/* ------------------------------------------------------------------ */

export function interruptionStats(reality: RealityEntry[]): {
  count: number;
  totalMins: number;
} {
  let count = 0;
  let totalMins = 0;

  for (const entry of reality) {
    if (entry.planned === false && entry.category !== 'break') {
      count += 1;
      totalMins += computeDurationMins(entry);
    }
  }

  return { count, totalMins };
}

/* ------------------------------------------------------------------ */
/* 4. Unaccounted Time                                                 */
/* ------------------------------------------------------------------ */

export function unaccountedMins(
  reality: RealityEntry[],
  dayStartHour: number,
  dayEndHour = 22
): number {
  const referenceMs =
    reality.length > 0
      ? Math.min(...reality.map((e) => e.startTimestamp))
      : Date.now();

  const dayStartMs = startOfDayMs(referenceMs) + dayStartHour * MS_PER_HOUR;
  const dayEndMs = startOfDayMs(referenceMs) + dayEndHour * MS_PER_HOUR;
  const wakingMs = Math.max(0, dayEndMs - dayStartMs);

  if (wakingMs === 0) return 0;

  const clipped: Array<[number, number]> = [];
  for (const entry of reality) {
    const start = Math.max(entry.startTimestamp, dayStartMs);
    const end = Math.min(entry.endTimestamp, dayEndMs);
    if (end > start) clipped.push([start, end]);
  }
  clipped.sort((a, b) => a[0] - b[0]);

  const merged: Array<[number, number]> = [];
  for (const [start, end] of clipped) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) {
      last[1] = Math.max(last[1], end);
    } else {
      merged.push([start, end]);
    }
  }

  const coveredMs = merged.reduce((sum, [s, e]) => sum + (e - s), 0);
  let unaccounted = wakingMs - coveredMs;

  const GAP_THRESHOLD_MINS = 5;
  if (unaccounted < GAP_THRESHOLD_MINS * MS_PER_MIN) {
    unaccounted = 0;
  }

  return Math.max(0, unaccounted / MS_PER_MIN);
}

/** Midnight (00:00) of the local day containing `ms`. */
function startOfDayMs(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/* ------------------------------------------------------------------ */
/* 5. Context Switches                                                 */
/* ------------------------------------------------------------------ */

export function contextSwitches(reality: RealityEntry[]): number {
  if (reality.length < 2) return 0;

  const sorted = [...reality].sort((a, b) => a.startTimestamp - b.startTimestamp);

  const categories: string[] = [];
  for (const entry of sorted) {
    if (entry.category !== 'break') {
      categories.push(entry.category);
    }
  }

  let switches = 0;
  for (let i = 1; i < categories.length; i += 1) {
    if (categories[i] !== categories[i - 1]) switches += 1;
  }
  return switches;
}

/* ------------------------------------------------------------------ */
/* 6. Longest Focus Run                                                */
/* ------------------------------------------------------------------ */

export function longestFocusRun(reality: RealityEntry[]): number {
  if (reality.length === 0) return 0;

  const sorted = [...reality].sort((a, b) => a.startTimestamp - b.startTimestamp);

  let running = 0;
  let max = 0;

  for (const entry of sorted) {
    if (entry.planned === true) {
      running += computeDurationMins(entry);
      if (running > max) max = running;
    } else {
      running = 0;
    }
  }

  return max;
}

/* ------------------------------------------------------------------ */
/* 7. Recovery Time                                                    */
/* ------------------------------------------------------------------ */

export function avgRecoveryMins(reality: RealityEntry[]): number | null {
  if (reality.length === 0) return null;

  const sorted = [...reality].sort((a, b) => a.startTimestamp - b.startTimestamp);

  const gaps: number[] = [];

  for (let i = 0; i < sorted.length; i += 1) {
    const entry = sorted[i];
    const isInterruption = entry.planned === false && entry.category !== 'break';
    if (!isInterruption) continue;

    let next: RealityEntry | undefined;
    for (let j = i + 1; j < sorted.length; j += 1) {
      if (sorted[j].planned === true) {
        next = sorted[j];
        break;
      }
    }

    if (!next) continue;

    const gapMins = Math.max(
      0,
      (next.startTimestamp - entry.endTimestamp) / MS_PER_MIN
    );
    gaps.push(gapMins);
  }

  if (gaps.length === 0) return null;

  return gaps.reduce((sum, g) => sum + g, 0) / gaps.length;
}

/* ------------------------------------------------------------------ */
/* 8. Estimate Ratio                                                   */
/* ------------------------------------------------------------------ */

export function estimateRatios(
  plan: PlanBlock[],
  reality: RealityEntry[]
): Map<string, number> {
  const estimatedByCategory = new Map<string, number>();

  for (const block of plan) {
    const estimate =
      typeof block.estimatedMins === 'number' ? block.estimatedMins : block.durationMins;
    estimatedByCategory.set(
      block.category,
      (estimatedByCategory.get(block.category) ?? 0) + estimate
    );
  }

  const categoryByBlockId = new Map<string, string>();
  for (const block of plan) categoryByBlockId.set(block.id, block.category);

  const actualByCategory = new Map<string, number>();
  for (const entry of reality) {
    if (!entry.linkedPlanBlockId) continue;
    const category = categoryByBlockId.get(entry.linkedPlanBlockId);
    if (!category) continue;
    actualByCategory.set(
      category,
      (actualByCategory.get(category) ?? 0) + computeDurationMins(entry)
    );
  }

  const result = new Map<string, number>();
  for (const [category, estimated] of estimatedByCategory) {
    if (estimated <= 0) continue;
    const actual = actualByCategory.get(category) ?? 0;
    result.set(category, actual / estimated);
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* 9. Hourly Productivity                                              */
/* ------------------------------------------------------------------ */

export function hourlyProductivity(reality: RealityEntry[]): Map<number, number> {
  const result = new Map<number, number>();

  for (const entry of reality) {
    if (entry.planned !== true) continue;

    let cursor = entry.startTimestamp;
    const end = entry.endTimestamp;
    if (end <= cursor) continue;

    while (cursor < end) {
      const hourStart = Math.floor(cursor / MS_PER_HOUR) * MS_PER_HOUR;
      const hourEnd = hourStart + MS_PER_HOUR;
      const sliceEnd = Math.min(end, hourEnd);

      const sliceMins = (sliceEnd - cursor) / MS_PER_MIN;
      const hourOfDay = new Date(hourStart).getUTCHours();

      result.set(hourOfDay, (result.get(hourOfDay) ?? 0) + sliceMins);
      cursor = sliceEnd;
    }
  }

  return result;
}
import type { RealityEntry } from '../domain/types';
import { hourlyProductivity } from './metrics';

export interface HourlyProfile {
  hour: number; // 0–23
  avgPlannedMins: number;
  avgInterruptionCount: number;
  avgInterruptionMins: number;
  dayCount: number; // days where any entry fell in this hour
}

const MS_PER_MIN = 60_000;

/**
 * Aggregate per-hour data across a multi-day history.
 *
 * For each day, `hourlyProductivity` gives planned minutes per clock hour
 * (with proportional splitting for entries that span multiple hours).
 * Separately, interruption entries (planned: false, category !== 'break')
 * are bucketed by the hour in which they start, giving a count and total
 * minutes per hour.
 *
 * Averages are computed as total / dayCount, where dayCount is the number
 * of days in which that hour had any data (planned minutes or an
 * interruption). Sparse days therefore do not drag down the average for a
 * peak hour.
 */
export function aggregateHourlyHistory(
  days: RealityEntry[][]
): Map<number, HourlyProfile> {
  // Accumulators keyed by hour.
  const plannedTotals = new Map<number, number>();
  const interruptionCountTotals = new Map<number, number>();
  const interruptionMinsTotals = new Map<number, number>();
  const daySets = new Map<number, Set<number>>();

  days.forEach((day, dayIndex) => {
    if (day.length === 0) return;

    // Planned minutes per hour (already split proportionally).
    const plannedByHour = hourlyProductivity(day);
    for (const [hour, mins] of plannedByHour) {
      plannedTotals.set(hour, (plannedTotals.get(hour) ?? 0) + mins);
      getDaySet(daySets, hour).add(dayIndex);
    }

    // Interruptions per hour (by the hour the interruption starts).
    for (const entry of day) {
      const isInterruption =
        entry.planned === false && entry.category !== 'break';
      if (!isInterruption) continue;

      const hour = hourOfDay(entry.startTimestamp);
      interruptionCountTotals.set(
        hour,
        (interruptionCountTotals.get(hour) ?? 0) + 1
      );
      interruptionMinsTotals.set(
        hour,
        (interruptionMinsTotals.get(hour) ?? 0) +
          (entry.endTimestamp - entry.startTimestamp) / MS_PER_MIN
      );
      getDaySet(daySets, hour).add(dayIndex);
    }
  });

  const result = new Map<number, HourlyProfile>();

  for (const [hour, daySet] of daySets) {
    const dayCount = daySet.size;
    if (dayCount === 0) continue;

    result.set(hour, {
      hour,
      avgPlannedMins: (plannedTotals.get(hour) ?? 0) / dayCount,
      avgInterruptionCount:
        (interruptionCountTotals.get(hour) ?? 0) / dayCount,
      avgInterruptionMins: (interruptionMinsTotals.get(hour) ?? 0) / dayCount,
      dayCount,
    });
  }

  return result;
}

/** Hour (0–23) of an absolute timestamp, in UTC. */
function hourOfDay(ts: number): number {
  return new Date(ts).getUTCHours();
}

function getDaySet(
  map: Map<number, Set<number>>,
  hour: number
): Set<number> {
  let set = map.get(hour);
  if (!set) {
    set = new Set<number>();
    map.set(hour, set);
  }
  return set;
}

/**
 * The hour (0–23) with the highest average planned minutes, or null when
 * the profile is empty.
 */
export function bestFocusHour(
  profile: Map<number, HourlyProfile>
): number | null {
  if (profile.size === 0) return null;

  let best: HourlyProfile | null = null;
  for (const p of profile.values()) {
    if (best === null || p.avgPlannedMins > best.avgPlannedMins) {
      best = p;
    }
  }
  return best ? best.hour : null;
}

/**
 * The hour (0–23) with the highest average interruption count, or null when
 * the profile is empty.
 */
export function highestFailureHour(
  profile: Map<number, HourlyProfile>
): number | null {
  if (profile.size === 0) return null;

  let worst: HourlyProfile | null = null;
  for (const p of profile.values()) {
    if (worst === null || p.avgInterruptionCount > worst.avgInterruptionCount) {
      worst = p;
    }
  }
  return worst ? worst.hour : null;
}
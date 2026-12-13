import type { PlanItem, RealityEntry } from '../domain/types';
import { getCategoryBreakdown } from './categories';
import { getDayStats } from './stats';

export interface NightData {
  totalPlannedMins: number;
  totalRealityMins: number;
  plannedPercent: number;
  unplannedMins: number;
  topCategory: string;
  biggestTimeSink: string;
  mostProductiveHour: string;
  distractionCost: number;
}

export interface VerdictResult {
  plannedLine: string;
  timeSinkLine: string;
  productiveHourLine: string;
  distractionLine: string;
}

export function buildNightData(
  plan: PlanItem[],
  reality: RealityEntry[]
): NightData {
  // Reuse existing analytics.
  const stats = getDayStats(plan, reality, {});
  const breakdown = getCategoryBreakdown(reality);

  // Top category: highest totalMins (breakdown is already sorted desc).
  const topCategory = breakdown.length > 0 ? breakdown[0].subcat : 'N/A';

  // Biggest time sink: highest unplannedMins, but breaks don't count as sinks.
  // Build the candidate set of subcats that have ≥1 unplanned (non-break) entry.
  const sinkCandidates = new Set<string>();
  for (const entry of reality) {
    if (entry.planned === false && entry.type !== 'break') {
      sinkCandidates.add(entry.subcat);
    }
  }

  let biggestTimeSink = 'N/A';
  let maxUnplanned = 0;
  for (const cat of breakdown) {
    if (!sinkCandidates.has(cat.subcat)) continue;
    if (cat.unplannedMins > maxUnplanned) {
      maxUnplanned = cat.unplannedMins;
      biggestTimeSink = cat.subcat;
    }
  }

  // Most productive hour: bucket planned reality entries by the hour
  // (startMins / 60, floor), sum durationMins per bucket, take the max.
  const hourBuckets = new Map<number, number>();
  for (const entry of reality) {
    if (entry.planned) {
      const hour = Math.floor(entry.startMins / 60);
      hourBuckets.set(hour, (hourBuckets.get(hour) ?? 0) + entry.durationMins);
    }
  }
  let mostProductiveHour = 'N/A';
  let maxHourMins = 0;
  for (const [hour, mins] of hourBuckets.entries()) {
    if (mins > maxHourMins) {
      maxHourMins = mins;
      const hourStart = hour * 60; // minutes since 8:00 AM base
      const hour12 = ((hourStart + 480) / 60 + 11) % 12 + 1; // 1..12
      const period = hourStart + 480 < 12 * 60 ? 'AM' : 'PM';
      mostProductiveHour = `${hour12}:00 ${period}`;
    }
  }

  const unplannedMins = reality
    .filter((e) => !e.planned)
    .reduce((sum, e) => sum + e.durationMins, 0);

  return {
    totalPlannedMins: stats.totalPlannedMins,
    totalRealityMins: stats.totalRealityMins,
    plannedPercent: stats.plannedPercent,
    unplannedMins,
    topCategory,
    biggestTimeSink,
    mostProductiveHour,
    distractionCost: unplannedMins,
  };
}

export function generateVerdict(data: NightData): VerdictResult {
  const plannedLine =
    data.totalPlannedMins === 0 && data.totalRealityMins === 0
      ? 'No time was tracked today.'
      : `You planned ${data.totalPlannedMins} mins and tracked ${data.totalRealityMins} mins ` +
        `— ${data.plannedPercent}% of tracked time was planned.`;

  const timeSinkLine =
    data.biggestTimeSink === 'N/A'
      ? 'No unplanned time recorded.'
      : `Biggest time sink: ${data.biggestTimeSink} (${data.unplannedMins} mins unplanned total).`;

  const productiveHourLine =
    data.mostProductiveHour === 'N/A'
      ? 'No productive hour recorded.'
      : `Most productive hour: ${data.mostProductiveHour}.`;

  const distractionLine =
    data.distractionCost === 0
      ? 'Zero distraction cost — clean day.'
      : `Distraction cost: ${data.distractionCost} mins.`;

  return { plannedLine, timeSinkLine, productiveHourLine, distractionLine };
}
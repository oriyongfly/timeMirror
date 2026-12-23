// src/analytics/analysisLeaks.ts
import type { ReasonByHourRow, ReasonTotalRow } from './analysisReasons';

export interface LeakHour {
  hour: number;
  totalMins: number;
  dominantReason: string;
}

export interface LeakReason {
  reason: string;
  count: number;
  dominantHour: number;
}

export function getTopLeakHours(
  rows: ReasonByHourRow[],
  n = 3
): LeakHour[] {
  const totals: LeakHour[] = [];
  for (const row of rows) {
    let totalMins = 0;
    let topReason = '';
    let topMins = -1;
    for (const b of row.buckets) {
      totalMins += b.minutes;
      if (b.minutes > topMins) {
        topMins = b.minutes;
        topReason = b.reason;
      }
    }
    if (totalMins > 0) {
      totals.push({ hour: row.hour, totalMins, dominantReason: topReason });
    }
  }
  totals.sort((a, b) => b.totalMins - a.totalMins);
  return totals.slice(0, n);
}
export function getTopLeakReasons(
  totals: ReasonTotalRow[],
  rows: ReasonByHourRow[] = [],
  n = 3
): LeakReason[] {
  const out: LeakReason[] = [];
  for (const t of totals.slice(0, n)) {
    let dominantHour = -1;
    let bestCount = 0;
    for (const row of rows) {
      for (const b of row.buckets) {
        if (b.reason === t.reason && b.count > bestCount) {
          bestCount = b.count;
          dominantHour = row.hour;
        }
      }
    }
    out.push({ reason: t.reason, count: t.count, dominantHour });
  }
  return out;
}
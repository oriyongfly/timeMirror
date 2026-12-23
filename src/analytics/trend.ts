// src/analytics/trend.ts
import type { DailySummary } from '../domain/types';

export interface TrendPoint {
  dateKey: string;
  score: number | null;
}

function shiftKey(dateKey: string, offsetDays: number): string {
  const [y, mo, d] = dateKey.split('-').map(Number);
  const ms = Date.UTC(y, mo - 1, d) + offsetDays * 86_400_000;
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${String(
    dt.getUTCMonth() + 1
  ).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function getScoreTrend(
  summaries: DailySummary[],
  endDateKey: string,
  days = 7
): TrendPoint[] {
  const out: TrendPoint[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const key = shiftKey(endDateKey, -i);
    const s = summaries.find((x) => x.dateKey === key);
    out.push({
      dateKey: key,
      score:
        s && typeof s.performanceScore === 'number'
          ? s.performanceScore
          : null,
    });
  }
  return out;
}

export function getCaptureStreak(
  summaries: DailySummary[],
  endDateKey: string
): number {
  let streak = 0;
  let key = endDateKey;
  for (let i = 0; i < 3650; i += 1) {
    const s = summaries.find((x) => x.dateKey === key);
    if (!s || s.captureCompleteness !== 1) break;
    streak += 1;
    key = shiftKey(key, -1);
  }
  return streak;
}
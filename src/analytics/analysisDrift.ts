// src/analytics/analysisDrift.ts
import type { RealityEntry } from '../domain/types';
import { filterRealityByRange } from './analysisRange';

export interface WeeklyShareRow {
  weekStartKey: string;      // Monday YYYY-MM-DD
  shares: Record<string, number>;
  total: number;             // non-NONE unplanned entries that week
  noneCount: number;         // NONE entries that week
}

function mondayOf(dateKey: string): string {
  const [y, mo, d] = dateKey.split('-').map(Number);
  const jsDay = new Date(Date.UTC(y, mo - 1, d)).getUTCDay(); // 0=Sun..6=Sat
  const offset = (jsDay + 6) % 7; // days since Monday
  const mondayMs = Date.UTC(y, mo - 1, d) - offset * 86_400_000;
  const dt = new Date(mondayMs);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(
    2,
    '0'
  )}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function isUnplanned(entry: RealityEntry): boolean {
  return entry.planned === false && entry.must !== true;
}

export function reasonWeeklyShare(
  reality: RealityEntry[],
  fromKey: string,
  toKey: string
): WeeklyShareRow[] {
  const range = filterRealityByRange(reality, fromKey, toKey).filter(isUnplanned);
  if (range.length === 0) return [];

  // weekKey -> { reason -> count, noneCount }
  const weeks = new Map<
    string,
    { counts: Map<string, number>; noneCount: number }
  >();

  for (const entry of range) {
    const weekKey = mondayOf(entry.dateKey);
    let w = weeks.get(weekKey);
    if (!w) {
      w = { counts: new Map(), noneCount: 0 };
      weeks.set(weekKey, w);
    }
    if (entry.unplannedReason === undefined) {
      w.noneCount += 1;
    } else {
      w.counts.set(
        entry.unplannedReason,
        (w.counts.get(entry.unplannedReason) ?? 0) + 1
      );
    }
  }

  const out: WeeklyShareRow[] = [];
  for (const [weekStartKey, w] of weeks) {
    let total = 0;
    for (const c of w.counts.values()) total += c;
    const shares: Record<string, number> = {};
    if (total > 0) {
      for (const [reason, count] of w.counts) {
        shares[reason] = count / total;
      }
    }
    out.push({
      weekStartKey,
      shares,
      total,
      noneCount: w.noneCount,
    });
  }
  out.sort((a, b) => a.weekStartKey.localeCompare(b.weekStartKey));
  return out;
}
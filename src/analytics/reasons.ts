// src/analytics/reasons.ts
import type { RealityEntry, UnplannedReason } from '../domain/types';

export interface ReasonBucket {
  reason: UnplannedReason | 'NONE';
  count: number;
  share: number;
}

function isUnplanned(entry: RealityEntry): boolean {
  return entry.planned === false && entry.must !== true;
}

export function getUnplannedReasonBreakdown(
  reality: RealityEntry[]
): ReasonBucket[] {
  const unplanned = reality.filter(isUnplanned);
  if (unplanned.length === 0) return [];

  const counts = new Map<UnplannedReason | 'NONE', number>();
  for (const entry of unplanned) {
    const key: UnplannedReason | 'NONE' =
      entry.unplannedReason ?? 'NONE';
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const total = unplanned.length;
  const out: ReasonBucket[] = [];
  for (const [reason, count] of counts) {
    out.push({ reason, count, share: count / total });
  }
  out.sort((a, b) => b.count - a.count);
  return out;
}

export function getTopLeaks(
  breakdown: ReasonBucket[],
  n = 3
): ReasonBucket[] {
  return breakdown.slice(0, n);
}
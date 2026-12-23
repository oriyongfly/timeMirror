// src/analytics/analysisReasons.ts
import type { RealityEntry, UnplannedReason } from '../domain/types';
import { filterRealityByRange } from './analysisRange';

export type ReasonKey = UnplannedReason | 'NONE';

export interface ReasonHourBucket {
  reason: ReasonKey;
  count: number;
  minutes: number;
}

export interface ReasonByHourRow {
  hour: number;
  buckets: ReasonHourBucket[];
}

export interface ReasonTotalRow {
  reason: ReasonKey;
  count: number;
  minutes: number;
  share: number;
}

function isUnplanned(entry: RealityEntry): boolean {
  return entry.planned === false && entry.must !== true;
}

function splitAcrossHours(
  start: number,
  end: number
): Array<{ hour: number; mins: number }> {
  const out: Array<{ hour: number; mins: number }> = [];
  if (end <= start) return out;
  let cursor = start;
  while (cursor < end) {
    const dt = new Date(cursor);
    const hour = dt.getUTCHours();
    const hourStart = Date.UTC(
      dt.getUTCFullYear(),
      dt.getUTCMonth(),
      dt.getUTCDate(),
      hour
    );
    const hourEnd = hourStart + 3_600_000;
    const segEnd = Math.min(end, hourEnd);
    const mins = (segEnd - cursor) / 60_000;
    if (mins > 0) out.push({ hour, mins });
    cursor = segEnd;
  }
  return out;
}

export function reasonByHour(
  reality: RealityEntry[],
  fromKey: string,
  toKey: string
): ReasonByHourRow[] {
  const range = filterRealityByRange(reality, fromKey, toKey).filter(isUnplanned);
  if (range.length === 0) return [];

  // hour -> reason -> { count, minutes }
  const byHour = new Map<number, Map<ReasonKey, { count: number; minutes: number }>>();

  for (const entry of range) {
    const reason: ReasonKey = entry.unplannedReason ?? 'NONE';
    const segments = splitAcrossHours(
      entry.startTimestamp,
      entry.endTimestamp
    );
    // Count the entry once per hour it appears in (first hour where it
    // starts), and add minutes per segment.
    const seenHours = new Set<number>();
    for (const seg of segments) {
      let hourMap = byHour.get(seg.hour);
      if (!hourMap) {
        hourMap = new Map();
        byHour.set(seg.hour, hourMap);
      }
      let bucket = hourMap.get(reason);
      if (!bucket) {
        bucket = { count: 0, minutes: 0 };
        hourMap.set(reason, bucket);
      }
      bucket.minutes += seg.mins;
      if (!seenHours.has(seg.hour)) {
        bucket.count += 1;
        seenHours.add(seg.hour);
      }
    }
  }

  const rows: ReasonByHourRow[] = [];
  for (const [hour, hourMap] of byHour) {
    const buckets: ReasonHourBucket[] = [];
    for (const [reason, v] of hourMap) {
      buckets.push({
        reason,
        count: v.count,
        minutes: Math.round(v.minutes),
      });
    }
    buckets.sort((a, b) => b.minutes - a.minutes || b.count - a.count);
    rows.push({ hour, buckets });
  }
  rows.sort((a, b) => a.hour - b.hour);
  return rows;
}

export function reasonTotals(
  reality: RealityEntry[],
  fromKey: string,
  toKey: string
): ReasonTotalRow[] {
  const range = filterRealityByRange(reality, fromKey, toKey).filter(isUnplanned);
  if (range.length === 0) return [];

  const totals = new Map<ReasonKey, { count: number; minutes: number }>();
  let grandMins = 0;

  for (const entry of range) {
    const reason: ReasonKey = entry.unplannedReason ?? 'NONE';
    const mins = (entry.endTimestamp - entry.startTimestamp) / 60_000;
    let t = totals.get(reason);
    if (!t) {
      t = { count: 0, minutes: 0 };
      totals.set(reason, t);
    }
    t.count += 1;
    t.minutes += mins;
    grandMins += mins;
  }

  const out: ReasonTotalRow[] = [];
  for (const [reason, v] of totals) {
    out.push({
      reason,
      count: v.count,
      minutes: Math.round(v.minutes),
      share: grandMins > 0 ? v.minutes / grandMins : 0,
    });
  }
  out.sort((a, b) => b.minutes - a.minutes || b.count - a.count);
  return out;
}
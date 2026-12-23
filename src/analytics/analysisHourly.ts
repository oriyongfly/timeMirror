// src/analytics/analysisHourly.ts
import type { PlanBlock, RealityEntry } from '../domain/types';
import { filterPlanByRange, filterRealityByRange } from './analysisRange';
import { getExecution, type ExecutionResult } from './execution';

export interface HourlyAdherenceCell {
  hour: number;        // 0..23
  weekday: number;     // 0=Mon..6=Sun
  plannedMins: number;
  executedMins: number;
  samples: number;     // distinct dateKeys in the bucket
  adherence: number | null;
}

/** Monday-based weekday from a YYYY-MM-DD dateKey. */
function weekdayFromKey(dateKey: string): number {
  const [y, mo, d] = dateKey.split('-').map(Number);
  const jsDay = new Date(Date.UTC(y, mo - 1, d)).getUTCDay(); // 0=Sun..6=Sat
  return (jsDay + 6) % 7; // 0=Mon..6=Sun
}

/**
 * Splits [start, end) across hour boundaries and returns per-hour minute
 * contributions.
 */
function splitAcrossHours(
  start: number,
  end: number
): Array<{ hour: number; mins: number; dayOffset: number }> {
  const out: Array<{ hour: number; mins: number; dayOffset: number }> = [];
  if (end <= start) return out;
  const startDay = new Date(start);
  const dayBase = Date.UTC(
    startDay.getUTCFullYear(),
    startDay.getUTCMonth(),
    startDay.getUTCDate()
  );
  let cursor = start;
  while (cursor < end) {
    const curDate = new Date(cursor);
    const hour = curDate.getUTCHours();
    const hourStart = Date.UTC(
      curDate.getUTCFullYear(),
      curDate.getUTCMonth(),
      curDate.getUTCDate(),
      hour
    );
    const hourEnd = hourStart + 3_600_000;
    const segEnd = Math.min(end, hourEnd);
    const mins = (segEnd - cursor) / 60_000;
    if (mins > 0) {
      out.push({
        hour,
        mins,
        dayOffset: Math.round((hourStart - dayBase) / 86_400_000),
      });
    }
    cursor = segEnd;
  }
  return out;
}

/**
 * Returns true when the entry should count toward executed minutes for the
 * given day's execution result:
 * - If the entry has linkedPlanBlockId, the matching block must have status
 *   'executed' or 'partial'.
 * - Otherwise, the entry must overlap (in time) a block with matching category
 *   whose status is 'executed' or 'partial'.
 */
function entryCountsAsExecuted(
  entry: RealityEntry,
  dayExec: ExecutionResult,
  dayPlan: PlanBlock[],
  _dayReality: RealityEntry[]
): boolean {
  // Build a blockId -> status map once.
  const statusById = new Map<string, string>();
  for (const b of dayExec.blocks) {
    statusById.set(b.blockId, b.status);
  }

  const planById = new Map<string, PlanBlock>();
  for (const b of dayPlan) planById.set(b.id, b);

  if (entry.linkedPlanBlockId) {
    const status = statusById.get(entry.linkedPlanBlockId);
    return status === 'executed' || status === 'partial';
  }

  // Unlinked: look for any overlapping block with matching category and
  // executed/partial status.
  for (const block of dayPlan) {
    const status = statusById.get(block.id);
    if (status !== 'executed' && status !== 'partial') continue;
    if (block.category !== entry.category) continue;
    const bs = block.startTimestamp;
    const be = bs + block.durationMins * 60_000;
    const overlapStart = Math.max(entry.startTimestamp, bs);
    const overlapEnd = Math.min(entry.endTimestamp, be);
    if (overlapEnd > overlapStart) return true;
  }
  return false;
}

export function hourlyAdherence(
  plan: PlanBlock[],
  reality: RealityEntry[],
  fromKey: string,
  toKey: string
): HourlyAdherenceCell[] {
  const rangePlan = filterPlanByRange(plan, fromKey, toKey);
  const rangeReality = filterRealityByRange(reality, fromKey, toKey);

  // Group range plan and reality by dateKey.
  const planByDate = new Map<string, PlanBlock[]>();
  for (const block of rangePlan) {
    let list = planByDate.get(block.dateKey);
    if (!list) {
      list = [];
      planByDate.set(block.dateKey, list);
    }
    list.push(block);
  }

  const realityByDate = new Map<string, RealityEntry[]>();
  for (const entry of rangeReality) {
    let list = realityByDate.get(entry.dateKey);
    if (!list) {
      list = [];
      realityByDate.set(entry.dateKey, list);
    }
    list.push(entry);
  }

  // Per-date execution result via the single adherence definition.
  const executionByDate = new Map<string, ExecutionResult>();
  for (const [dateKey, dayPlan] of planByDate) {
    const dayReality = realityByDate.get(dateKey) ?? [];
    executionByDate.set(dateKey, getExecution(dayPlan, dayReality));
  }

  interface Bucket {
    hour: number;
    weekday: number;
    plannedMins: number;
    executedMins: number;
    dates: Set<string>;
  }
  const buckets = new Map<string, Bucket>();

  const getBucket = (hour: number, weekday: number): Bucket => {
    const key = `${weekday}-${hour}`;
    let b = buckets.get(key);
    if (!b) {
      b = {
        hour,
        weekday,
        plannedMins: 0,
        executedMins: 0,
        dates: new Set<string>(),
      };
      buckets.set(key, b);
    }
    return b;
  };

  for (const block of rangePlan) {
    const weekday = weekdayFromKey(block.dateKey);
    const start = block.startTimestamp;
    const end = start + block.durationMins * 60_000;
    const segments = splitAcrossHours(start, end);
    for (const seg of segments) {
      const b = getBucket(seg.hour, weekday);
      b.plannedMins += seg.mins;
      b.dates.add(block.dateKey);
    }
  }

  // Executed minutes: for each reality entry, count its per-hour minutes only
  // when it belongs to a block whose status is executed or partial, per the
  // day's getExecution result.
  for (const entry of rangeReality) {
    const weekday = weekdayFromKey(entry.dateKey);
    const dayExec = executionByDate.get(entry.dateKey);
    if (!dayExec) continue;
    const dayPlan = planByDate.get(entry.dateKey) ?? [];
    const dayReality = realityByDate.get(entry.dateKey) ?? [];

    if (!entryCountsAsExecuted(entry, dayExec, dayPlan, dayReality)) continue;

    const segments = splitAcrossHours(entry.startTimestamp, entry.endTimestamp);
    for (const seg of segments) {
      const key = `${weekday}-${seg.hour}`;
      const b = buckets.get(key);
      if (!b) continue;
      b.executedMins += seg.mins;
    }
  }

  const out: HourlyAdherenceCell[] = [];
  for (const b of buckets.values()) {
    out.push({
      hour: b.hour,
      weekday: b.weekday,
      plannedMins: Math.round(b.plannedMins),
      executedMins: Math.round(b.executedMins),
      samples: b.dates.size,
      adherence: b.plannedMins > 0 ? b.executedMins / b.plannedMins : null,
    });
  }
  out.sort((a, b) => a.weekday - b.weekday || a.hour - b.hour);
  return out;
}
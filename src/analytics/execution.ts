// src/analytics/execution.ts
import type { PlanBlock, RealityEntry } from '../domain/types';
import { normalizeCategory } from '../domain/categories';

export type ExecutionStatus = 'executed' | 'partial' | 'missed';

export interface BlockExecutionResult {
  blockId: string;
  coveredMins: number;
  status: ExecutionStatus;
}

export interface ExecutionResult {
  plannedMins: number;
  executedMins: number;
  adherence: number;
  blocks: BlockExecutionResult[];
}

const MS_PER_MIN = 60_000;
const EXECUTED_THRESHOLD = 0.8;

/**
 * Union of overlap intervals between a block and a set of matching entries,
 * clipped to the block boundaries, in minutes.
 */
function unionOverlapMins(block: PlanBlock, entries: RealityEntry[]): number {
  const blockStart = block.startTimestamp;
  const blockEnd = block.startTimestamp + block.durationMins * MS_PER_MIN;

  const intervals: Array<[number, number]> = [];
  for (const entry of entries) {
    const start = Math.max(entry.startTimestamp, blockStart);
    const end = Math.min(entry.endTimestamp, blockEnd);
    if (end > start) intervals.push([start, end]);
  }

  if (intervals.length === 0) return 0;

  intervals.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Array<[number, number]> = [];
  for (const [start, end] of intervals) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) {
      if (end > last[1]) last[1] = end;
    } else {
      merged.push([start, end]);
    }
  }

  let totalMs = 0;
  for (const [start, end] of merged) totalMs += end - start;
  return totalMs / MS_PER_MIN;
}

function overlapsInTime(entry: RealityEntry, block: PlanBlock): boolean {
  const blockStart = block.startTimestamp;
  const blockEnd = block.startTimestamp + block.durationMins * MS_PER_MIN;
  return entry.startTimestamp < blockEnd && entry.endTimestamp > blockStart;
}

function entryMatchesBlock(entry: RealityEntry, block: PlanBlock): boolean {
  if (!overlapsInTime(entry, block)) return false;

  if (entry.linkedPlanBlockId === block.id) return true;

  if (entry.linkedPlanBlockId) return false;

  if (entry.planned === false) return false;

  return (
    normalizeCategory(entry.category) === normalizeCategory(block.category)
  );
}

/**
 * The single adherence definition. For each plan block, collects matching
 * reality entries, unions their overlap with the block, and classifies the
 * block as executed (>= 80% covered), partial (some coverage), or missed
 * (no coverage).
 */
export function getExecution(
  plan: PlanBlock[],
  reality: RealityEntry[]
): ExecutionResult {
  let plannedMins = 0;
  let executedMins = 0;
  const blocks: BlockExecutionResult[] = [];

  for (const block of plan) {
    plannedMins += block.durationMins;

    if (block.durationMins <= 0) {
      blocks.push({ blockId: block.id, coveredMins: 0, status: 'missed' });
      continue;
    }

    const matching = reality.filter((entry) => entryMatchesBlock(entry, block));
    const coveredMins = unionOverlapMins(block, matching);

    let status: ExecutionStatus;
    if (coveredMins === 0) {
      status = 'missed';
    } else if (coveredMins / block.durationMins >= EXECUTED_THRESHOLD) {
      status = 'executed';
    } else {
      status = 'partial';
    }

    if (status === 'executed') executedMins += coveredMins;

    blocks.push({ blockId: block.id, coveredMins, status });
  }

  const adherence =
    plannedMins > 0 ? Math.min(1, Math.max(0, executedMins / plannedMins)) : 0;

  return { plannedMins, executedMins, adherence, blocks };
}
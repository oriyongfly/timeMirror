// src/analytics/linking.ts — one-line guard added in the map callback
import type { PlanBlock, RealityEntry } from '../domain/types';
import { blockExecution } from './metrics';
import { normalizeCategory } from '../domain/categories';

const MS_PER_MIN = 60_000;

/** Overlap between two half-open intervals, in ms. Returns 0 if disjoint. */
function overlapMs(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): number {
  const start = Math.max(aStart, bStart);
  const end = Math.min(aEnd, bEnd);
  return end > start ? end - start : 0;
}

export function linkEntriesToBlocks(
  plan: PlanBlock[],
  reality: RealityEntry[]
): RealityEntry[] {
  if (reality.length === 0) return [];
  if (plan.length === 0) return reality.map((entry) => ({ ...entry }));

  return reality.map((entry) => {
    if (entry.linkedPlanBlockId) return { ...entry };
    if (entry.planned === false) return { ...entry };

    const entryStart = entry.startTimestamp;
    const entryEnd = entry.endTimestamp;
    const entryCategory = normalizeCategory(entry.category);

    // 1. Category match + time overlap — greatest overlap wins.
    let bestOverlapBlock: PlanBlock | null = null;
    let bestOverlapMs = 0;

    for (const block of plan) {
      if (normalizeCategory(block.category) !== entryCategory) continue;
      const blockStart = block.startTimestamp;
      const blockEnd = block.startTimestamp + block.durationMins * MS_PER_MIN;
      const overlap = overlapMs(entryStart, entryEnd, blockStart, blockEnd);
      if (overlap > bestOverlapMs) {
        bestOverlapMs = overlap;
        bestOverlapBlock = block;
      }
    }

    if (bestOverlapBlock) {
      return { ...entry, linkedPlanBlockId: bestOverlapBlock.id };
    }

    // 2. Category match only — nearest by startTimestamp.
    let nearestBlock: PlanBlock | null = null;
    let nearestDist = Infinity;

    for (const block of plan) {
      if (normalizeCategory(block.category) !== entryCategory) continue;
      const dist = Math.abs(block.startTimestamp - entryStart);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestBlock = block;
      }
    }

    if (nearestBlock) {
      return { ...entry, linkedPlanBlockId: nearestBlock.id };
    }

    // 3. No match — leave unlinked.
    return { ...entry, linkedPlanBlockId: entry.linkedPlanBlockId ?? undefined };
  });
}

export function computeBlockExecutionMap(
  plan: PlanBlock[],
  linkedReality: RealityEntry[]
): Map<string, number> {
  const result = new Map<string, number>();
  for (const block of plan) {
    result.set(block.id, blockExecution(block, linkedReality));
  }
  return result;
}
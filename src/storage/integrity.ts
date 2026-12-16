import type {
  AppState,
  PlanBlock,
  RealityEntry,
  Completion,
} from '../domain/types';

export type ViolationType =
  | 'duplicate-id'
  | 'missing-plan-ref'
  | 'negative-duration'
  | 'overlap';

export interface Violation {
  type: ViolationType;
  entityKind: 'plan' | 'reality' | 'completion';
  ids: string[];
  message: string;
}

export function checkIntegrity(state: AppState): Violation[] {
  const violations: Violation[] = [];

  // ----- Duplicate IDs — plan -----
  const planIdCounts = new Map<string, number>();
  for (const block of state.plan) {
    planIdCounts.set(block.id, (planIdCounts.get(block.id) ?? 0) + 1);
  }
  for (const [id, count] of planIdCounts) {
    if (count > 1) {
      violations.push({
        type: 'duplicate-id',
        entityKind: 'plan',
        ids: [id],
        message: `Plan block id "${id}" appears ${count} times.`,
      });
    }
  }

  // ----- Duplicate IDs — reality -----
  const realityIdCounts = new Map<string, number>();
  for (const entry of state.reality) {
    realityIdCounts.set(entry.id, (realityIdCounts.get(entry.id) ?? 0) + 1);
  }
  for (const [id, count] of realityIdCounts) {
    if (count > 1) {
      violations.push({
        type: 'duplicate-id',
        entityKind: 'reality',
        ids: [id],
        message: `Reality entry id "${id}" appears ${count} times.`,
      });
    }
  }

  // ----- Negative/zero duration — plan -----
  for (const block of state.plan) {
    if (block.durationMins <= 0) {
      violations.push({
        type: 'negative-duration',
        entityKind: 'plan',
        ids: [block.id],
        message: `Plan block "${block.label || block.id}" has non-positive duration (${block.durationMins}m).`,
      });
    }
  }

  // ----- Negative/zero duration — reality -----
  for (const entry of state.reality) {
    const durationMs = entry.endTimestamp - entry.startTimestamp;
    if (durationMs <= 0) {
      violations.push({
        type: 'negative-duration',
        entityKind: 'reality',
        ids: [entry.id],
        message: `Reality entry "${entry.description || entry.id}" has non-positive duration.`,
      });
    }
  }

  // ----- Missing plan references — completions -----
  const planIds = new Set(state.plan.map((b) => b.id));
  for (const completion of state.completions) {
    if (!planIds.has(completion.planBlockId)) {
      violations.push({
        type: 'missing-plan-ref',
        entityKind: 'completion',
        ids: [completion.planBlockId],
        message: `Completion refers to missing plan block "${completion.planBlockId}".`,
      });
    }
  }

  // ----- Missing plan references — reality linkedPlanBlockId -----
  for (const entry of state.reality) {
    if (
      entry.linkedPlanBlockId !== undefined &&
      entry.linkedPlanBlockId !== null &&
      !planIds.has(entry.linkedPlanBlockId)
    ) {
      violations.push({
        type: 'missing-plan-ref',
        entityKind: 'reality',
        ids: [entry.id, entry.linkedPlanBlockId],
        message: `Reality entry "${entry.id}" links to missing plan block "${entry.linkedPlanBlockId}".`,
      });
    }
  }

  // ----- Overlapping reality entries -----
  const sorted = [...state.reality].sort(
    (a, b) => a.startTimestamp - b.startTimestamp
  );
  for (let i = 0; i < sorted.length - 1; i++) {
    const current = sorted[i];
    const next = sorted[i + 1];
    // Same id + same timestamps is already reported as duplicate-id; skip
    // the overlap report to avoid double-counting.
    if (current.id === next.id) continue;
    if (current.endTimestamp > next.startTimestamp) {
      violations.push({
        type: 'overlap',
        entityKind: 'reality',
        ids: [current.id, next.id],
        message: `Reality entries "${current.id}" and "${next.id}" overlap in time.`,
      });
    }
  }

  return violations;
}

export function repairState(
  state: AppState,
  violations: Violation[]
): AppState {
  const duplicatePlanIds = new Set<string>();
  const duplicateRealityIds = new Set<string>();
  const negativePlanIds = new Set<string>();
  const negativeRealityIds = new Set<string>();
  const orphanedCompletions = new Set<string>();

  for (const v of violations) {
    if (v.type === 'duplicate-id') {
      if (v.entityKind === 'plan') duplicatePlanIds.add(v.ids[0]);
      if (v.entityKind === 'reality') duplicateRealityIds.add(v.ids[0]);
    } else if (v.type === 'negative-duration') {
      if (v.entityKind === 'plan') negativePlanIds.add(v.ids[0]);
      if (v.entityKind === 'reality') negativeRealityIds.add(v.ids[0]);
    } else if (v.type === 'missing-plan-ref' && v.entityKind === 'completion') {
      orphanedCompletions.add(v.ids[0]);
    }
    // 'overlap' violations are intentionally not repaired — user judgment.
  }

  // Deduplicate plan: keep first occurrence, drop duplicates; also drop
  // negative-duration blocks.
  const seenPlan = new Set<string>();
  const repairedPlan: PlanBlock[] = [];
  for (const block of state.plan) {
    if (seenPlan.has(block.id)) continue;      // duplicate
    seenPlan.add(block.id);
    if (negativePlanIds.has(block.id)) continue; // negative-duration
    repairedPlan.push(block);
  }

  // Deduplicate reality + drop negative-duration entries.
  const seenReality = new Set<string>();
  const repairedReality: RealityEntry[] = [];
  for (const entry of state.reality) {
    if (seenReality.has(entry.id)) continue;
    seenReality.add(entry.id);
    if (negativeRealityIds.has(entry.id)) continue;
    repairedReality.push(entry);
  }

  // Remove orphaned completions. Also remove completions whose plan block
  // was dropped by the plan repairs above — that's a second class of orphan
  // that the violation list wouldn't catch if the block was present at
  // violation-check time but removed during repair.
  const repairedPlanIds = new Set(repairedPlan.map((b) => b.id));
  const repairedCompletions: Completion[] = state.completions.filter((c) => {
    if (orphanedCompletions.has(c.planBlockId)) return false;
    return repairedPlanIds.has(c.planBlockId);
  });

  return {
    ...state,
    plan: repairedPlan,
    reality: repairedReality,
    completions: repairedCompletions,
  };
}
import { describe, it, expect } from 'vitest';
import { checkIntegrity, repairState } from '../../src/storage/integrity';
import type {
  AppState,
  PlanBlock,
  RealityEntry,
  Completion,
} from '../../src/domain/types';
import {
  SAMPLE_PLAN,
  SAMPLE_REALITY,
  REFERENCE_MS,
  MIN_MS,
  DATE_KEY,
} from '../fixtures/sampleDay';

function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    plan: [...SAMPLE_PLAN],
    reality: [...SAMPLE_REALITY],
    completions: [{ planBlockId: 'pb-exercise', completed: true }],
    templates: [],
    days: [],
    summaries: [],
    settings: {
      timeFormat: '12h',
      dayStartHour: 8,
      theme: 'system',
    },
    meta: {
      version: 3,
      createdAt: REFERENCE_MS,
      lastMigratedAt: REFERENCE_MS,
    },
    currentView: 'morning',
    activeTimer: null,
    ...overrides,
    activeExperiment: overrides.activeExperiment ?? null,
    experiments: overrides.experiments ?? [],
    selectedDateKey: overrides.selectedDateKey ?? '2025-01-15',
    editOverride: overrides.editOverride ?? false,
  };
}

// -------------------- Clean state --------------------

describe('checkIntegrity — clean state', () => {
  it('returns no violations for the sample state', () => {
    const violations = checkIntegrity(makeState());
    expect(violations).toEqual([]);
  });

  it('returns no violations for empty state', () => {
    const empty = makeState({ plan: [], reality: [], completions: [] });
    expect(checkIntegrity(empty)).toEqual([]);
  });
});

// -------------------- Duplicate IDs --------------------

describe('checkIntegrity — duplicate IDs', () => {
  it('reports duplicate plan block IDs', () => {
    const dupe: PlanBlock = { ...SAMPLE_PLAN[0] };
    const state = makeState({ plan: [...SAMPLE_PLAN, dupe] });
    const violations = checkIntegrity(state);
    const dupes = violations.filter((v) => v.type === 'duplicate-id');
    expect(dupes).toHaveLength(1);
    expect(dupes[0].entityKind).toBe('plan');
    expect(dupes[0].ids).toContain(SAMPLE_PLAN[0].id);
  });

  it('reports duplicate reality entry IDs', () => {
    const dupe: RealityEntry = { ...SAMPLE_REALITY[0] };
    const state = makeState({ reality: [...SAMPLE_REALITY, dupe] });
    const violations = checkIntegrity(state);
    const dupes = violations.filter((v) => v.type === 'duplicate-id');
    expect(dupes).toHaveLength(1);
    expect(dupes[0].entityKind).toBe('reality');
    expect(dupes[0].ids).toContain(SAMPLE_REALITY[0].id);
  });
});

// -------------------- Negative / zero duration --------------------

describe('checkIntegrity — negative/zero duration', () => {
  it('reports a zero-duration reality entry', () => {
    const zero: RealityEntry = {
      ...SAMPLE_REALITY[0],
      id: 'r-zero',
      startTimestamp: REFERENCE_MS + 500 * MIN_MS,
      endTimestamp: REFERENCE_MS + 500 * MIN_MS,
    };
    const state = makeState({ reality: [...SAMPLE_REALITY, zero] });
    const violations = checkIntegrity(state);
    const neg = violations.filter((v) => v.type === 'negative-duration');
    expect(neg.length).toBeGreaterThanOrEqual(1);
    expect(neg.some((v) => v.ids.includes('r-zero'))).toBe(true);
    expect(neg.find((v) => v.ids.includes('r-zero'))!.entityKind).toBe('reality');
  });

  it('reports a zero-duration plan block', () => {
    const zeroBlock: PlanBlock = {
      ...SAMPLE_PLAN[0],
      id: 'pb-zero',
      durationMins: 0,
    };
    const state = makeState({ plan: [...SAMPLE_PLAN, zeroBlock] });
    const violations = checkIntegrity(state);
    const neg = violations.filter((v) => v.type === 'negative-duration');
    expect(neg.some((v) => v.ids.includes('pb-zero'))).toBe(true);
    expect(neg.find((v) => v.ids.includes('pb-zero'))!.entityKind).toBe('plan');
  });
});

// -------------------- Missing plan references --------------------

describe('checkIntegrity — missing plan references', () => {
  it('reports an orphaned completion', () => {
    const orphan: Completion = {
      planBlockId: 'pb-nonexistent',
      completed: true,
    };
    const state = makeState({
      completions: [{ planBlockId: 'pb-exercise', completed: true }, orphan],
    });
    const violations = checkIntegrity(state);
    const missing = violations.filter((v) => v.type === 'missing-plan-ref');
    expect(missing).toHaveLength(1);
    expect(missing[0].entityKind).toBe('completion');
    expect(missing[0].ids).toContain('pb-nonexistent');
  });

  it('reports an orphaned linkedPlanBlockId on a reality entry', () => {
    const orphaned: RealityEntry = {
      ...SAMPLE_REALITY[0],
      id: 'r-orphan',
      linkedPlanBlockId: 'pb-missing',
    };
    const state = makeState({ reality: [...SAMPLE_REALITY, orphaned] });
    const violations = checkIntegrity(state);
    const missing = violations.filter(
      (v) => v.type === 'missing-plan-ref' && v.entityKind === 'reality'
    );
    expect(missing).toHaveLength(1);
    expect(missing[0].ids).toContain('r-orphan');
    expect(missing[0].ids).toContain('pb-missing');
  });

  it('does not report a valid linkedPlanBlockId', () => {
    const valid: RealityEntry = {
      ...SAMPLE_REALITY[0],
      id: 'r-valid',
      linkedPlanBlockId: SAMPLE_PLAN[0].id,
    };
    const state = makeState({ reality: [...SAMPLE_REALITY, valid] });
    const violations = checkIntegrity(state);
    const missing = violations.filter(
      (v) => v.type === 'missing-plan-ref' && v.entityKind === 'reality'
    );
    expect(missing).toHaveLength(0);
  });

  it('ignores an undefined linkedPlanBlockId', () => {
    const state = makeState();
    const violations = checkIntegrity(state);
    expect(violations.filter((v) => v.type === 'missing-plan-ref')).toEqual([]);
  });
});

// -------------------- Overlaps --------------------

describe('checkIntegrity — overlaps', () => {
  it('reports overlapping reality entries', () => {
    const a: RealityEntry = {
      id: 'r-a',
      dateKey: DATE_KEY,
      startTimestamp: REFERENCE_MS,
      endTimestamp: REFERENCE_MS + 60 * MIN_MS,
      description: 'A',
      planned: false,
      category: 'other',
      source: 'manual',
    };
    const b: RealityEntry = {
      id: 'r-b',
      dateKey: DATE_KEY,
      startTimestamp: REFERENCE_MS + 30 * MIN_MS,
      endTimestamp: REFERENCE_MS + 90 * MIN_MS,
      description: 'B',
      planned: false,
      category: 'other',
      source: 'manual',
    };
    const state = makeState({ reality: [a, b] });
    const violations = checkIntegrity(state);
    const overlaps = violations.filter((v) => v.type === 'overlap');
    expect(overlaps).toHaveLength(1);
    expect(overlaps[0].ids).toEqual(expect.arrayContaining(['r-a', 'r-b']));
  });

  it('does not report adjacent non-overlapping entries', () => {
    const a: RealityEntry = {
      id: 'r-a',
      dateKey: DATE_KEY,
      startTimestamp: REFERENCE_MS,
      endTimestamp: REFERENCE_MS + 30 * MIN_MS,
      description: 'A',
      planned: false,
      category: 'other',
      source: 'manual',
    };
    const b: RealityEntry = {
      id: 'r-b',
      dateKey: DATE_KEY,
      startTimestamp: REFERENCE_MS + 30 * MIN_MS,
      endTimestamp: REFERENCE_MS + 60 * MIN_MS,
      description: 'B',
      planned: false,
      category: 'other',
      source: 'manual',
    };
    const state = makeState({ reality: [a, b] });
    const violations = checkIntegrity(state);
    expect(violations.filter((v) => v.type === 'overlap')).toHaveLength(0);
  });
});

// -------------------- repairState --------------------

describe('repairState', () => {
  it('removes a negative-duration reality entry', () => {
    const zero: RealityEntry = {
      ...SAMPLE_REALITY[0],
      id: 'r-zero',
      startTimestamp: REFERENCE_MS + 500 * MIN_MS,
      endTimestamp: REFERENCE_MS + 500 * MIN_MS,
    };
    const state = makeState({ reality: [...SAMPLE_REALITY, zero] });
    const violations = checkIntegrity(state);
    const repaired = repairState(state, violations);
    expect(repaired.reality.some((e) => e.id === 'r-zero')).toBe(false);
    expect(repaired.reality).toHaveLength(SAMPLE_REALITY.length);
  });

  it('removes an orphaned completion', () => {
    const orphan: Completion = {
      planBlockId: 'pb-ghost',
      completed: true,
    };
    const state = makeState({
      completions: [{ planBlockId: 'pb-exercise', completed: true }, orphan],
    });
    const violations = checkIntegrity(state);
    const repaired = repairState(state, violations);
    expect(repaired.completions).toHaveLength(1);
    expect(repaired.completions[0].planBlockId).toBe('pb-exercise');
  });

  it('removes duplicate plan blocks keeping the first occurrence', () => {
    const first = SAMPLE_PLAN[0];
    const dupe: PlanBlock = { ...first, label: 'DUPLICATE' };
    const state = makeState({ plan: [...SAMPLE_PLAN, dupe] });
    const violations = checkIntegrity(state);
    const repaired = repairState(state, violations);
    expect(repaired.plan).toHaveLength(SAMPLE_PLAN.length);
    const found = repaired.plan.find((b) => b.id === first.id);
    expect(found!.label).toBe(first.label);
  });

  it('removes duplicate reality entries keeping the first occurrence', () => {
    const first = SAMPLE_REALITY[0];
    const dupe: RealityEntry = { ...first, description: 'DUPLICATE' };
    const state = makeState({ reality: [...SAMPLE_REALITY, dupe] });
    const violations = checkIntegrity(state);
    const repaired = repairState(state, violations);
    expect(repaired.reality).toHaveLength(SAMPLE_REALITY.length);
    const found = repaired.reality.find((e) => e.id === first.id);
    expect(found!.description).toBe(first.description);
  });

  it('does not remove overlapping entries', () => {
    const a: RealityEntry = {
      id: 'r-a',
      dateKey: DATE_KEY,
      startTimestamp: REFERENCE_MS,
      endTimestamp: REFERENCE_MS + 60 * MIN_MS,
      description: 'A',
      planned: false,
      category: 'other',
      source: 'manual',
    };
    const b: RealityEntry = {
      id: 'r-b',
      dateKey: DATE_KEY,
      startTimestamp: REFERENCE_MS + 30 * MIN_MS,
      endTimestamp: REFERENCE_MS + 90 * MIN_MS,
      description: 'B',
      planned: false,
      category: 'other',
      source: 'manual',
    };
    const state = makeState({ reality: [a, b] });
    const violations = checkIntegrity(state);
    expect(violations.some((v) => v.type === 'overlap')).toBe(true);
    const repaired = repairState(state, violations);
    expect(repaired.reality.find((e) => e.id === 'r-a')).toBeDefined();
    expect(repaired.reality.find((e) => e.id === 'r-b')).toBeDefined();
  });

  it('returns a new object — input is not mutated', () => {
    const state = makeState();
    const snapshot = JSON.parse(JSON.stringify(state));
    const violations = checkIntegrity(state);
    const repaired = repairState(state, violations);
    expect(repaired).not.toBe(state);
    expect(state).toEqual(snapshot);
  });

  it('handles multiple violations in one state', () => {
    const zero: RealityEntry = {
      ...SAMPLE_REALITY[0],
      id: 'r-zero',
      startTimestamp: REFERENCE_MS + 500 * MIN_MS,
      endTimestamp: REFERENCE_MS + 500 * MIN_MS,
    };
    const dupeBlock: PlanBlock = { ...SAMPLE_PLAN[0] };
    const orphan: Completion = { planBlockId: 'pb-ghost', completed: true };
    const state = makeState({
      plan: [...SAMPLE_PLAN, dupeBlock],
      reality: [...SAMPLE_REALITY, zero],
      completions: [
        { planBlockId: 'pb-exercise', completed: true },
        orphan,
      ],
    });
    const violations = checkIntegrity(state);
    expect(violations.length).toBeGreaterThanOrEqual(3);
    const repaired = repairState(state, violations);
    expect(repaired.plan).toHaveLength(SAMPLE_PLAN.length);
    expect(repaired.reality.some((e) => e.id === 'r-zero')).toBe(false);
    expect(repaired.completions.some((c) => c.planBlockId === 'pb-ghost')).toBe(false);
  });

  it('empty state returns equivalent empty state', () => {
    const empty = makeState({ plan: [], reality: [], completions: [] });
    const violations = checkIntegrity(empty);
    const repaired = repairState(empty, violations);
    expect(repaired.plan).toEqual([]);
    expect(repaired.reality).toEqual([]);
    expect(repaired.completions).toEqual([]);
  });
});
import { describe, it, expect } from 'vitest';
import { createMemoryAdapter } from '../../src/storage/memory';
import type { AppState, RealityEntry, PlanBlock } from '../../src/domain/types';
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
    completions: [
      { planBlockId: 'pb-exercise', completed: true },
      { planBlockId: 'pb-emails', completed: true },
    ],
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

const NEW_ENTRY: RealityEntry = {
  id: 'r-new',
  dateKey: DATE_KEY,
  startTimestamp: REFERENCE_MS + 300 * MIN_MS,
  endTimestamp: REFERENCE_MS + 330 * MIN_MS,
  description: 'Extra',
  planned: false,
  category: 'extra',
  source: 'manual',
};

const NEW_BLOCK: PlanBlock = {
  id: 'pb-new',
  dateKey: DATE_KEY,
  startTimestamp: REFERENCE_MS + 400 * MIN_MS,
  durationMins: 30,
  label: 'New Block',
  category: 'other',
  priority: 'should-do',
  mustDo: false,
};

describe('createMemoryAdapter', () => {
  describe('readAll', () => {
    it('returns the initial state when no initial is provided', async () => {
      const adapter = createMemoryAdapter();
      const state = await adapter.readAll();
      expect(state.plan).toEqual([]);
      expect(state.reality).toEqual([]);
      expect(state.completions).toEqual([]);
      expect(state.currentView).toBe('morning');
    });

    it('returns the initial state when initial is provided', async () => {
      const initial = makeState();
      const adapter = createMemoryAdapter(initial);
      const state = await adapter.readAll();
      expect(state.plan).toEqual(SAMPLE_PLAN);
      expect(state.reality).toEqual(SAMPLE_REALITY);
      expect(state.completions).toEqual(initial.completions);
    });

    it('returns a copy — mutating the result does not affect subsequent reads', async () => {
      const adapter = createMemoryAdapter(makeState());
      const first = await adapter.readAll();
      first.reality.push(NEW_ENTRY);
      first.plan[0].label = 'MUTATED';
      first.settings.theme = 'dark';

      const second = await adapter.readAll();
      expect(second.reality).toHaveLength(SAMPLE_REALITY.length);
      expect(second.plan[0].label).toBe(SAMPLE_PLAN[0].label);
      expect(second.settings.theme).toBe('system');
    });

    it('accepts a dateRange parameter and ignores it', async () => {
      const adapter = createMemoryAdapter(makeState());
      const state = await adapter.readAll({
        from: '2020-01-01',
        to: '2020-01-01',
      });
      expect(state.reality).toHaveLength(SAMPLE_REALITY.length);
    });
  });

  describe('writeEntry', () => {
    it('appends an entry with a new id', async () => {
      const adapter = createMemoryAdapter(makeState());
      await adapter.writeEntry(NEW_ENTRY);
      const state = await adapter.readAll();
      expect(state.reality).toHaveLength(SAMPLE_REALITY.length + 1);
      expect(state.reality.at(-1)).toEqual(NEW_ENTRY);
    });

    it('replaces an entry with an existing id', async () => {
      const adapter = createMemoryAdapter(makeState());
      const updated: RealityEntry = {
        ...SAMPLE_REALITY[0],
        description: 'Updated description',
      };
      await adapter.writeEntry(updated);
      const state = await adapter.readAll();
      expect(state.reality).toHaveLength(SAMPLE_REALITY.length);
      const found = state.reality.find((e) => e.id === SAMPLE_REALITY[0].id);
      expect(found?.description).toBe('Updated description');
    });
  });

  describe('deleteEntry', () => {
    it('removes the entry by id', async () => {
      const adapter = createMemoryAdapter(makeState());
      await adapter.deleteEntry(SAMPLE_REALITY[2].id);
      const state = await adapter.readAll();
      expect(state.reality).toHaveLength(SAMPLE_REALITY.length - 1);
      expect(state.reality.find((e) => e.id === SAMPLE_REALITY[2].id)).toBeUndefined();
    });

    it('is a no-op for a non-existent id', async () => {
      const adapter = createMemoryAdapter(makeState());
      await adapter.deleteEntry('does-not-exist');
      const state = await adapter.readAll();
      expect(state.reality).toHaveLength(SAMPLE_REALITY.length);
    });
  });

  describe('writePlanBlock', () => {
    it('appends a block with a new id', async () => {
      const adapter = createMemoryAdapter(makeState());
      await adapter.writePlanBlock(NEW_BLOCK);
      const state = await adapter.readAll();
      expect(state.plan).toHaveLength(SAMPLE_PLAN.length + 1);
      expect(state.plan.at(-1)).toEqual(NEW_BLOCK);
    });

    it('replaces a block with an existing id', async () => {
      const adapter = createMemoryAdapter(makeState());
      const updated: PlanBlock = {
        ...SAMPLE_PLAN[0],
        label: 'Updated label',
        durationMins: 45,
      };
      await adapter.writePlanBlock(updated);
      const state = await adapter.readAll();
      expect(state.plan).toHaveLength(SAMPLE_PLAN.length);
      const found = state.plan.find((b) => b.id === SAMPLE_PLAN[0].id);
      expect(found?.label).toBe('Updated label');
      expect(found?.durationMins).toBe(45);
    });
  });

  describe('deletePlanBlock', () => {
    it('removes the block by id', async () => {
      const adapter = createMemoryAdapter(makeState());
      const targetId = SAMPLE_PLAN[0].id;
      await adapter.deletePlanBlock(targetId);
      const state = await adapter.readAll();
      expect(state.plan).toHaveLength(SAMPLE_PLAN.length - 1);
      expect(state.plan.find((b) => b.id === targetId)).toBeUndefined();
    });

    it('cascades to remove associated completions', async () => {
      const adapter = createMemoryAdapter(makeState());
      const targetId = SAMPLE_PLAN[0].id;
      const before = await adapter.readAll();
      expect(before.completions.some((c) => c.planBlockId === targetId)).toBe(true);

      await adapter.deletePlanBlock(targetId);
      const after = await adapter.readAll();
      expect(after.completions.some((c) => c.planBlockId === targetId)).toBe(false);
    });

    it('is a no-op for a non-existent id', async () => {
      const adapter = createMemoryAdapter(makeState());
      await adapter.deletePlanBlock('does-not-exist');
      const state = await adapter.readAll();
      expect(state.plan).toHaveLength(SAMPLE_PLAN.length);
      expect(state.completions).toHaveLength(2);
    });
  });

  describe('replaceAll', () => {
    it('overwrites the state entirely', async () => {
      const adapter = createMemoryAdapter(makeState());
      const fresh = makeState({
        plan: [SAMPLE_PLAN[0]],
        reality: [],
        completions: [],
        currentView: 'night',
      });
      await adapter.replaceAll(fresh);
      const state = await adapter.readAll();
      expect(state.plan).toHaveLength(1);
      expect(state.plan[0]).toEqual(SAMPLE_PLAN[0]);
      expect(state.reality).toEqual([]);
      expect(state.completions).toEqual([]);
      expect(state.currentView).toBe('night');
    });

    it('stores a defensive copy — mutating the argument after replaceAll does not affect state', async () => {
      const adapter = createMemoryAdapter();
      const fresh = makeState();
      await adapter.replaceAll(fresh);
      fresh.plan[0].label = 'MUTATED';
      fresh.reality.push(NEW_ENTRY);

      const state = await adapter.readAll();
      expect(state.plan[0].label).toBe('Exercise');
      expect(state.reality).toHaveLength(SAMPLE_REALITY.length);
    });
  });

  describe('clear', () => {
    it('resets to empty arrays and default settings', async () => {
      const adapter = createMemoryAdapter(makeState());
      await adapter.clear();
      const state = await adapter.readAll();
      expect(state.plan).toEqual([]);
      expect(state.reality).toEqual([]);
      expect(state.completions).toEqual([]);
      expect(state.templates).toEqual([]);
      expect(state.days).toEqual([]);
      expect(state.settings).toEqual({
        timeFormat: '12h',
        dayStartHour: 8,
        theme: 'system',
      });
      expect(state.currentView).toBe('morning');
      expect(state.meta.version).toBe(3);
    });

    it('clear then readAll has no persisted entries', async () => {
      const adapter = createMemoryAdapter(makeState());
      await adapter.clear();
      await adapter.writeEntry(NEW_ENTRY);
      const state = await adapter.readAll();
      expect(state.reality).toHaveLength(1);
      expect(state.reality[0]).toEqual(NEW_ENTRY);
    });
  });
});
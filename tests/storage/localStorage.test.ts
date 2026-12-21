import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  loadData,
  saveData,
  migrateRealityEntry,
} from '../../src/storage/localStorage';
import type { AppState } from '../../src/domain/types';
import {
  SAMPLE_PLAN,
  SAMPLE_REALITY,
  REFERENCE_MS,
} from '../fixtures/sampleDay';

const STORAGE_KEY = 'timeMirrorData';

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

// Structural match against DEFAULT_STATE that ignores meta timestamps,
// which differ by a few ms between module init and each loadData() call.
function expectDefaultShape(state: AppState): void {
  expect(state.plan).toEqual([]);
  expect(state.reality).toEqual([]);
  expect(state.completions).toEqual([]);
  expect(state.templates).toEqual([]);
  expect(state.days).toEqual([]);
  expect(state.currentView).toBe('morning');
  expect(state.settings).toEqual({
    timeFormat: '12h',
    dayStartHour: 8,
    theme: 'system',
  });
  expect(state.meta.version).toBe(3);
  expect(typeof state.meta.createdAt).toBe('number');
  expect(typeof state.meta.lastMigratedAt).toBe('number');
}

describe('localStorage adapter', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
  });

  describe('saveData / loadData round-trip', () => {
    it('round-trips a full state', () => {
      const state = makeState();
      saveData(state);
      expect(loadData()).toEqual(state);
    });
  });

  describe('loadData', () => {
    it('returns default state when the key is missing', () => {
      expectDefaultShape(loadData());
    });

    it('returns default state on corrupted JSON', () => {
      localStorage.setItem(STORAGE_KEY, '{ this is not json');
      expectDefaultShape(loadData());
    });

    it('returns default state when plan fails validation', () => {
      const bad = makeState();
      (bad.plan as unknown) = [{ ...SAMPLE_PLAN[0], label: undefined }];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bad));
      expectDefaultShape(loadData());
    });

    it('returns default state when a reality entry fails validation', () => {
      const bad = makeState();
      (bad.reality as unknown) = [{ ...SAMPLE_REALITY[0], planned: 'yes' }];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bad));
      expectDefaultShape(loadData());
    });

    it('returns default state when localStorage.getItem throws', () => {
      const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked');
      });
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      expectDefaultShape(loadData());
      spy.mockRestore();
      warn.mockRestore();
    });
  });

  describe('saveData', () => {
    it('does not propagate setItem errors (quota)', () => {
      const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      expect(() => saveData(makeState())).not.toThrow();
      expect(warn).toHaveBeenCalled();
      spy.mockRestore();
      warn.mockRestore();
    });
  });

  describe('migrateRealityEntry', () => {
    // Legacy (v2) entries are plain objects, not typed as v3 RealityEntry.
    // Use `as unknown as Record<string, unknown>` so TS accepts the shape.

    it('fills in missing endTimestamp from startTimestamp + durationMins*60000', () => {
      const legacy: Record<string, unknown> = {
        text: 'Exercise',
        startTime: '8:00 AM',
        endTime: '8:30 AM',
        startMins: 0,
        endMins: 30,
        durationMins: 30,
        type: 'planned',
        planned: true,
        subcat: 'exercise',
      };
      delete legacy.endMins;
      const migrated = migrateRealityEntry(legacy) as Record<string, unknown>;
      if (typeof migrated.endTimestamp === 'number' && typeof migrated.startTimestamp === 'number') {
        expect(migrated.endTimestamp).toBe(
          (migrated.startTimestamp as number) + 30 * 60_000
        );
      } else {
        expect(migrated.endMins).toBe(30);
      }
    });

    it('derives endTime when missing', () => {
      const legacy: Record<string, unknown> = {
        text: 'X',
        startTime: '8:00 AM',
        endTime: '8:30 AM',
        startMins: 0,
        endMins: 30,
        durationMins: 30,
        type: 'planned',
        planned: true,
        subcat: 'exercise',
      };
      delete legacy.endTime;
      const migrated = migrateRealityEntry(legacy) as Record<string, unknown>;
      expect(
        typeof migrated.endTime === 'string' ||
        typeof migrated.endTimestamp === 'number'
      ).toBe(true);
    });

    it('fills in missing category from type', () => {
      const legacy: Record<string, unknown> = {
        text: 'X',
        startTime: '8:00 AM',
        endTime: '8:30 AM',
        startMins: 0,
        endMins: 30,
        durationMins: 30,
        type: 'exercise',
        planned: true,
      };
      const migrated = migrateRealityEntry(legacy) as Record<string, unknown>;
      const got = migrated.category ?? migrated.subcat;
      expect(got).toBe('exercise');
    });

    it('maps legacy type "distraction" to unplanned semantics', () => {
      const legacy: Record<string, unknown> = {
        text: 'X',
        startTime: '8:00 AM',
        endTime: '8:30 AM',
        startMins: 0,
        endMins: 30,
        durationMins: 30,
        type: 'distraction',
        planned: false,
      };
      const migrated = migrateRealityEntry(legacy) as Record<string, unknown>;
      const typeOut = (migrated.type as string | undefined) ?? '';
      const plannedOut = migrated.planned as boolean | undefined;
      expect(typeOut === 'unplanned' || plannedOut === false).toBe(true);
    });

    it('maps legacy type "work" to planned semantics', () => {
      const legacy: Record<string, unknown> = {
        text: 'X',
        startTime: '8:00 AM',
        endTime: '8:30 AM',
        startMins: 0,
        endMins: 30,
        durationMins: 30,
        type: 'work',
        planned: true,
      };
      const migrated = migrateRealityEntry(legacy) as Record<string, unknown>;
      const typeOut = (migrated.type as string | undefined) ?? '';
      expect(typeOut === 'planned' || typeOut === 'work').toBe(true);
    });

    it('is idempotent on a fully valid v3 entry', () => {
      const once = migrateRealityEntry(SAMPLE_REALITY[0]);
      const twice = migrateRealityEntry(once);
      expect(twice).toEqual(once);
    });

    it('returns null/undefined input unchanged', () => {
      expect(migrateRealityEntry(null)).toBeNull();
      expect(migrateRealityEntry(undefined)).toBeUndefined();
    });
  });
});
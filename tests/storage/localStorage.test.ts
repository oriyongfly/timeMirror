import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  loadData,
  saveData,
  migrateRealityEntry,
  DEFAULT_STATE,
} from '../../src/storage/localStorage';
import type { AppState } from '../../src/domain/types';
import { SAMPLE_PLAN, SAMPLE_REALITY } from '../fixtures/sampleDay';

const STORAGE_KEY = 'timeMirrorData';

function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    date: '2025-01-01',
    plan: [...SAMPLE_PLAN],
    reality: [...SAMPLE_REALITY],
    completions: { 0: true },
    settings: {},
    ...overrides,
  };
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
      const loaded = loadData();
      expect(loaded).toEqual(state);
    });
  });

  describe('loadData', () => {
    it('returns default state when the key is missing', () => {
      expect(loadData()).toEqual(DEFAULT_STATE);
    });

    it('returns default state on corrupted JSON', () => {
      localStorage.setItem(STORAGE_KEY, '{ this is not json');
      expect(loadData()).toEqual(DEFAULT_STATE);
    });

    it('returns default state when plan fails validation', () => {
      const bad = makeState();
      // Force-invalid plan: missing label.
      (bad.plan as unknown) = [{ time: '8:00 AM', durationMins: 30, startMins: 0 }];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bad));
      expect(loadData()).toEqual(DEFAULT_STATE);
    });

    it('returns default state when a reality entry fails validation', () => {
      const bad = makeState();
      (bad.reality as unknown) = [
        { ...SAMPLE_REALITY[0], planned: 'yes' }, // wrong type
      ];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bad));
      expect(loadData()).toEqual(DEFAULT_STATE);
    });

    it('returns default state when localStorage.getItem throws', () => {
      const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked');
      });
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      expect(loadData()).toEqual(DEFAULT_STATE);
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
    it('fills in missing endMins from startMins + durationMins', () => {
      const legacy = { ...SAMPLE_REALITY[0] };
      delete (legacy as Record<string, unknown>).endMins;
      const migrated = migrateRealityEntry(legacy) as Record<string, unknown>;
      expect(migrated.endMins).toBe(legacy.startMins + legacy.durationMins);
    });

    it('fills in missing endTime from formatMinutesToTime(endMins)', () => {
      const legacy = { ...SAMPLE_REALITY[0] };
      delete (legacy as Record<string, unknown>).endTime;
      const migrated = migrateRealityEntry(legacy) as Record<string, unknown>;
      expect(typeof migrated.endTime).toBe('string');
      expect((migrated.endTime as string).length).toBeGreaterThan(0);
    });

    it('fills in missing subcat from type', () => {
      const legacy = { ...SAMPLE_REALITY[0] };
      delete (legacy as Record<string, unknown>).subcat;
      const migrated = migrateRealityEntry(legacy) as Record<string, unknown>;
      expect(migrated.subcat).toBe(legacy.type);
    });

    it('maps legacy type "distraction" to "unplanned"', () => {
      const legacy = { ...SAMPLE_REALITY[0], type: 'distraction' };
      const migrated = migrateRealityEntry(legacy) as Record<string, unknown>;
      expect(migrated.type).toBe('unplanned');
    });

    it('maps legacy type "drift" to "unplanned"', () => {
      const legacy = { ...SAMPLE_REALITY[0], type: 'drift' };
      const migrated = migrateRealityEntry(legacy) as Record<string, unknown>;
      expect(migrated.type).toBe('unplanned');
    });

    it('maps legacy type "work" to "planned"', () => {
      const legacy = { ...SAMPLE_REALITY[0], type: 'work' };
      const migrated = migrateRealityEntry(legacy) as Record<string, unknown>;
      expect(migrated.type).toBe('planned');
    });

    it('maps legacy type "admin" to "planned"', () => {
      const legacy = { ...SAMPLE_REALITY[0], type: 'admin' };
      const migrated = migrateRealityEntry(legacy) as Record<string, unknown>;
      expect(migrated.type).toBe('planned');
    });

    it('leaves "break" unchanged (already valid)', () => {
      const legacy = { ...SAMPLE_REALITY[5], type: 'break' };
      const migrated = migrateRealityEntry(legacy) as Record<string, unknown>;
      expect(migrated.type).toBe('break');
    });

    it('is idempotent on a fully valid entry', () => {
      const once = migrateRealityEntry(SAMPLE_REALITY[0]);
      const twice = migrateRealityEntry(once);
      expect(twice).toEqual(once);
      expect(twice).toEqual(SAMPLE_REALITY[0]);
    });

    it('returns null/undefined input unchanged', () => {
      expect(migrateRealityEntry(null)).toBeNull();
      expect(migrateRealityEntry(undefined)).toBeUndefined();
    });
  });
});
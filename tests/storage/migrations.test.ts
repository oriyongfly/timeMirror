import { describe, it, expect } from 'vitest';
import { runMigrations, migrateV2ToV3 } from '../../src/storage/migrations';
import type {
  AppState,
  RealityEntry,
  Completion,
} from '../../src/domain/types';

// Hand-crafted v2 fixture: Phase 1 timeMirrorData shape.
function makeV2Fixture() {
  return {
    plan: [
      { time: '8:00 AM',  label: 'Exercise',   durationMins: 30,  startMins: 0   },
      { time: '8:30 AM',  label: 'Deep Work',  durationMins: 120, startMins: 30  },
      { time: '10:30 AM', label: 'Emails',     durationMins: 30,  startMins: 150 },
    ],
    reality: [
      {
        text: 'Exercise', startTime: '8:00 AM', endTime: '8:30 AM',
        startMins: 0, endMins: 30, durationMins: 30,
        type: 'planned', planned: true, subcat: 'exercise',
      },
      {
        text: 'Notifications', startTime: '10:00 AM', endTime: '10:15 AM',
        startMins: 120, endMins: 135, durationMins: 15,
        type: 'unplanned', planned: false, subcat: 'notifications',
      },
    ],
    completions: { 0: true } as Record<number, boolean>,
  };
}

describe('migrateV2ToV3', () => {
  it('migrates plan items to PlanBlock[]', () => {
    const v2 = makeV2Fixture();
    const out = migrateV2ToV3(v2) as AppState;

    expect(out.plan).toHaveLength(3);
    for (const block of out.plan) {
      expect(typeof block.id).toBe('string');
      expect(block.id.length).toBeGreaterThan(0);
      expect(typeof block.startTimestamp).toBe('number');
      expect(typeof block.dateKey).toBe('string');
      expect(block.dateKey).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(block.priority).toBe('should-do');
      expect(block.mustDo).toBe(false);
    }
    expect(out.plan[0].label).toBe('Exercise');
    expect(out.plan[0].durationMins).toBe(30);
    expect(out.plan[1].label).toBe('Deep Work');
    expect(out.plan[1].durationMins).toBe(120);
    expect(out.plan[2].label).toBe('Emails');
    expect(out.plan[2].durationMins).toBe(30);
  });

  it('computes startTimestamp from startMins + today 8 AM base', () => {
    const v2 = makeV2Fixture();
    const out = migrateV2ToV3(v2) as AppState;
    const base = out.plan[0].startTimestamp; // startMins: 0 → base
    expect(out.plan[1].startTimestamp - base).toBe(30 * 60_000);
    expect(out.plan[2].startTimestamp - base).toBe(150 * 60_000);
  });

  it('migrates reality entries to v3 RealityEntry[]', () => {
    const v2 = makeV2Fixture();
    const out = migrateV2ToV3(v2) as AppState;

    expect(out.reality).toHaveLength(2);
    const first = out.reality[0] as RealityEntry;
    expect(typeof first.id).toBe('string');
    expect(first.id.length).toBeGreaterThan(0);
    expect(typeof first.startTimestamp).toBe('number');
    expect(typeof first.endTimestamp).toBe('number');
    expect(first.endTimestamp).toBeGreaterThan(first.startTimestamp);
    expect(first.description).toBe('Exercise');
    expect(first.category).toBe('exercise');
    expect(first.planned).toBe(true);
    expect(first.source).toBe('manual');

    const second = out.reality[1] as RealityEntry;
    expect(second.description).toBe('Notifications');
    expect(second.category).toBe('notifications');
    expect(second.planned).toBe(false);
  });

  it('migrates completions from index map to Completion[]', () => {
    const v2 = makeV2Fixture();
    const out = migrateV2ToV3(v2) as AppState;

    expect(out.completions).toHaveLength(1);
    const c = out.completions[0] as Completion;
    expect(c.planBlockId).toBe(out.plan[0].id);
    expect(c.completed).toBe(true);
  });

  it('migrates completion at index 2 to the third plan block', () => {
    const v2 = makeV2Fixture();
    v2.completions = { 2: true };
    const out = migrateV2ToV3(v2) as AppState;
    expect(out.completions).toHaveLength(1);
    expect(out.completions[0].planBlockId).toBe(out.plan[2].id);
  });

  it('skips completions with out-of-range indexes silently', () => {
    const v2 = makeV2Fixture();
    v2.completions = { 0: true, 99: true };
    const out = migrateV2ToV3(v2) as AppState;
    expect(out.completions).toHaveLength(1);
    expect(out.completions[0].planBlockId).toBe(out.plan[0].id);
  });

  it('sets meta, settings, templates, days, currentView defaults', () => {
    const v2 = makeV2Fixture();
    const out = migrateV2ToV3(v2) as AppState;
    expect(out.meta.version).toBe(3);
    expect(typeof out.meta.createdAt).toBe('number');
    expect(typeof out.meta.lastMigratedAt).toBe('number');
    expect(out.settings).toEqual({
      timeFormat: '12h',
      dayStartHour: 8,
      theme: 'system',
    });
    expect(out.templates).toEqual([]);
    expect(out.days).toEqual([]);
    expect(out.currentView).toBe('morning');
  });

  it('handles a reality entry missing endMins (falls back to startMins + durationMins)', () => {
    const v2 = makeV2Fixture();
    delete (v2.reality[0] as Record<string, unknown>).endMins;
    const out = migrateV2ToV3(v2) as AppState;
    const first = out.reality[0] as RealityEntry;
    expect(first.endTimestamp).toBe(first.startTimestamp + 30 * 60_000);
  });

  it('handles empty plan and reality without crashing', () => {
    const out = migrateV2ToV3({
      plan: [],
      reality: [],
      completions: {},
    }) as AppState;
    expect(out.plan).toEqual([]);
    expect(out.reality).toEqual([]);
    expect(out.completions).toEqual([]);
    expect(out.meta.version).toBe(3);
  });
});

describe('runMigrations', () => {
  it('migrates v2 data when meta is absent but plan items have startMins', () => {
    const v2 = makeV2Fixture();
    const out = runMigrations(v2) as AppState;
    expect(out.meta.version).toBe(3);
    expect(out.plan[0].id).toBeDefined();
  });

  it('returns unchanged data when meta.version is already 3', () => {
    const v3 = {
      plan: [],
      reality: [],
      completions: [],
      templates: [],
      days: [],
      settings: { timeFormat: '12h', dayStartHour: 8, theme: 'system' },
      meta: { version: 3, createdAt: 1, lastMigratedAt: 1 },
      currentView: 'morning',
    };
    const out = runMigrations(v3);
    expect(out).toBe(v3); // same reference — untouched
  });

  it('returns unchanged data when meta.version is 4 (future, unknown)', () => {
    const future = {
      plan: [],
      reality: [],
      completions: [],
      templates: [],
      days: [],
      settings: { timeFormat: '12h', dayStartHour: 8, theme: 'system' },
      meta: { version: 4, createdAt: 1, lastMigratedAt: 1 },
      currentView: 'morning',
    };
    const out = runMigrations(future);
    expect(out).toBe(future);
  });

  it('returns null/non-object input unchanged', () => {
    expect(runMigrations(null)).toBeNull();
    expect(runMigrations(undefined)).toBeUndefined();
    expect(runMigrations(42)).toBe(42);
    expect(runMigrations('string')).toBe('string');
  });

  it('detects v2 via top-level version field (older format)', () => {
    const v2 = { ...makeV2Fixture(), version: 2 };
    const out = runMigrations(v2) as AppState;
    expect(out.meta.version).toBe(3);
    expect(out.plan).toHaveLength(3);
  });
});
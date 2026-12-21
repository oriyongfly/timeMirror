import { describe, it, expect } from 'vitest';
import {
  exportData,
  importData,
  MAX_IMPORT_BYTES,
  MAX_IMPORT_ENTITIES,
} from '../../src/storage/backup';
import type {
  AppState,
  PlanBlock,
  RealityEntry,
} from '../../src/domain/types';

const DATE_KEY = '2025-01-15';
const MIN = 60_000;
const BASE = Date.UTC(2025, 0, 15, 8);

function block(offset: number): PlanBlock {
  return {
    id: `p-${offset}`,
    dateKey: DATE_KEY,
    startTimestamp: BASE + offset * MIN,
    durationMins: 30,
    label: 'Block',
    category: 'work',
    priority: 'should-do',
    mustDo: false,
  };
}

function entry(offset: number): RealityEntry {
  return {
    id: `r-${offset}`,
    dateKey: DATE_KEY,
    startTimestamp: BASE + offset * MIN,
    endTimestamp: BASE + (offset + 30) * MIN,
    description: 'Entry',
    planned: true,
    category: 'work',
    source: 'manual',
  };
}

function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    plan: [block(0), block(60)],
    reality: [entry(0), entry(90)],
    completions: [],
    templates: [],
    days: [],
    summaries: [],
    settings: { timeFormat: '12h', dayStartHour: 8, theme: 'system' },
    meta: { version: 3, createdAt: BASE, lastMigratedAt: BASE },
    currentView: 'morning',
    activeTimer: null,
    activeExperiment: null,
    experiments: [],
    selectedDateKey: DATE_KEY,
    editOverride: false,
    ...overrides,
  };
}

function envelopeJson(data: unknown): string {
  return JSON.stringify({
    schemaVersion: 3,
    exportedAt: BASE,
    data,
  });
}

describe('importData hardening gates', () => {
  it('rejects an oversized raw string before parse semantics matter', () => {
    const oversized = 'x'.repeat(MAX_IMPORT_BYTES + 1);
    const result = importData(oversized, 3);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('too large');
  });

  it('rejects an envelope carrying an unexpected top-level key, naming it', () => {
    const json = JSON.stringify({
      schemaVersion: 3,
      exportedAt: BASE,
      data: makeState(),
      evilExtra: 1,
    });
    const result = importData(json, 3);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('unexpected top-level key');
    expect(result.error).toContain('evilExtra');
  });

  it('rejects a backup whose total entity count exceeds the ceiling', () => {
    const json = envelopeJson({
      ...makeState(),
      plan: new Array(MAX_IMPORT_ENTITIES + 1).fill(null),
      reality: [],
      summaries: [],
      experiments: [],
    });
    const result = importData(json, 3);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('too many entries');
  });

  it('lets an exactly-at-ceiling entity count through the count gate', () => {
    // The count gate is inclusive at the limit: a total of exactly
    // MAX_IMPORT_ENTITIES must NOT trip it. Validation runs after the gate,
    // so the failure mode proving passage is the plan validator's message.
    const json = envelopeJson({
      ...makeState(),
      plan: new Array(MAX_IMPORT_ENTITIES).fill(null),
      reality: [],
      summaries: [],
      experiments: [],
    });
    const result = importData(json, 3);
    expect(result.valid).toBe(false);
    expect(result.error).toBe('Backup contains invalid plan data.');
  });

  it('round-trips a normal export through the gates untouched', () => {
    const state = makeState();
    const result = importData(exportData(state), 3);
    expect(result.valid).toBe(true);
    expect(result.summary?.planCount).toBe(2);
    expect(result.summary?.realityCount).toBe(2);
    expect(result.summary?.dateRange).toBe(DATE_KEY);
    expect(result.state?.plan.length).toBe(2);
  });
});

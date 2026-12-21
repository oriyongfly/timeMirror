import { describe, it, expect } from 'vitest';
import { exportData, importData } from '../../src/storage/backup';
import type { AppState, RealityEntry } from '../../src/domain/types';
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

describe('exportData', () => {
  it('returns valid JSON with schemaVersion 3 and exportedAt', () => {
    const state = makeState();
    const json = exportData(state);
    const parsed = JSON.parse(json);
    expect(parsed.schemaVersion).toBe(3);
    expect(typeof parsed.exportedAt).toBe('number');
    expect(parsed.data).toEqual(state);
  });

  it('is round-trippable via importData', () => {
    const state = makeState();
    const json = exportData(state);
    const result = importData(json, 3);
    expect(result.valid).toBe(true);
    expect(result.state).toEqual(state);
  });
});

describe('importData — error paths', () => {
  it('rejects corrupt JSON', () => {
    const result = importData('{ not valid json', 3);
    expect(result.valid).toBe(false);
    expect(result.error).toBe('File could not be read.');
  });

  it('rejects a future schema version', () => {
    const state = makeState();
    const future = JSON.stringify({
      schemaVersion: 99,
      exportedAt: Date.now(),
      data: state,
    });
    const result = importData(future, 3);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('newer version');
  });

  it('rejects missing schemaVersion', () => {
    const result = importData(JSON.stringify({ data: {} }), 3);
    expect(result.valid).toBe(false);
  });

  it('rejects an invalid plan (missing label)', () => {
    const badPlan = [{ ...SAMPLE_PLAN[0], label: undefined }];
    const state = makeState({ plan: badPlan as unknown as typeof SAMPLE_PLAN });
    const json = JSON.stringify({
      schemaVersion: 3,
      exportedAt: Date.now(),
      data: state,
    });
    const result = importData(json, 3);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('plan');
  });
  it('preserves experiment history through export/import', () => {
    const state = makeState({
      experiments: [
        {
          id: 'exp-1',
          title: 'Protect my focus',
          metric: 'planFidelity',
          startedAt: REFERENCE_MS,
          startedDateKey: DATE_KEY,
          targetDays: 14,
          status: 'active',
        },
      ],
      activeExperiment: {
        id: 'exp-1',
        title: 'Protect my focus',
        metric: 'planFidelity',
        startedAt: REFERENCE_MS,
        startedDateKey: DATE_KEY,
        targetDays: 14,
        status: 'active',
      },
    });

    const json = exportData(state);
    const result = importData(json, 3);
    expect(result.valid).toBe(true);
    expect(result.state!.experiments).toHaveLength(1);
    expect(result.state!.activeExperiment?.id).toBe('exp-1');
  });
});

describe('importData — success paths', () => {
  it('returns a summary with correct counts and a dateRange string', () => {
    const state = makeState();
    const json = exportData(state);
    const result = importData(json, 3);
    expect(result.valid).toBe(true);
    expect(result.summary!.planCount).toBe(SAMPLE_PLAN.length);
    expect(result.summary!.realityCount).toBe(SAMPLE_REALITY.length);
    expect(result.summary!.dateRange).not.toBe('');
    // Fixture is single-day, so dateRange is just the date.
    expect(result.summary!.dateRange).toBe(DATE_KEY);
  });

  it('accepts an exportedAt in the past', () => {
    const state = makeState();
    const json = JSON.stringify({
      schemaVersion: 3,
      exportedAt: REFERENCE_MS - 1_000_000,
      data: state,
    });
    const result = importData(json, 3);
    expect(result.valid).toBe(true);
  });

  it('accepts an exportedAt in the future (clock skew)', () => {
    const state = makeState();
    const json = JSON.stringify({
      schemaVersion: 3,
      exportedAt: REFERENCE_MS + 10_000_000,
      data: state,
    });
    const result = importData(json, 3);
    expect(result.valid).toBe(true);
  });

  it('handles empty plan and reality', () => {
    const state = makeState({ plan: [], reality: [] });
    const json = exportData(state);
    const result = importData(json, 3);
    expect(result.valid).toBe(true);
    expect(result.summary!.planCount).toBe(0);
    expect(result.summary!.realityCount).toBe(0);
    expect(result.summary!.dateRange).toBe('');
  });

  it('collapses dateRange to a single date when all entries share one dateKey', () => {
    const state = makeState();
    const json = exportData(state);
    const result = importData(json, 3);
    expect(result.summary!.dateRange).toBe(DATE_KEY);
  });

  it('formats dateRange as "from to to" when entries span multiple dates', () => {
    const laterEntry: RealityEntry = {
      id: 'r-later',
      dateKey: '2025-01-17',
      startTimestamp: REFERENCE_MS + 2 * 24 * 60 * MIN_MS,
      endTimestamp: REFERENCE_MS + 2 * 24 * 60 * MIN_MS + 30 * MIN_MS,
      description: 'Later',
      planned: false,
      category: 'other',
      source: 'manual',
    };
    const state = makeState({ reality: [...SAMPLE_REALITY, laterEntry] });
    const json = exportData(state);
    const result = importData(json, 3);
    expect(result.valid).toBe(true);
    expect(result.summary!.dateRange).toBe(`${DATE_KEY} to 2025-01-17`);
  });
});
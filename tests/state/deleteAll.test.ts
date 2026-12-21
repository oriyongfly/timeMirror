import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createStore, reducer } from '../../src/state/store';
import type { AppState } from '../../src/domain/types';

function makeDirtyState(): AppState {
  return {
    plan: [
      {
        id: 'p1',
        dateKey: '2025-01-15',
        startTimestamp: Date.UTC(2025, 0, 15, 9, 0),
        durationMins: 30,
        label: 'Keep me?',
        category: 'other',
        priority: 'should-do',
        mustDo: false,
      },
    ],
    reality: [
      {
        id: 'r1',
        dateKey: '2025-01-15',
        startTimestamp: Date.UTC(2025, 0, 15, 9, 0),
        endTimestamp: Date.UTC(2025, 0, 15, 10, 0),
        description: 'Log entry',
        planned: false,
        category: 'other',
        source: 'manual',
      },
    ],
    completions: [{ planBlockId: 'p1', completed: true, completedAt: 1 }],
    templates: [],
    days: [],
    summaries: [],
    settings: { timeFormat: '12h', dayStartHour: 8, theme: 'system' },
    meta: { version: 3, createdAt: 1, lastMigratedAt: 1 },
    currentView: 'week',
    activeTimer: {
      startTimestamp: Date.UTC(2025, 0, 15, 9, 0),
      description: 'Active',
      category: 'other',
      planned: false,
    },
    activeExperiment: {
      id: 'e1',
      title: 'Trial',
      metric: 'planFidelity',
      startedAt: 1,
      startedDateKey: '2025-01-15',
      targetDays: 14,
      status: 'active',
    },
    experiments: [],
    selectedDateKey: '2025-01-15',
    editOverride: true,
  };
}

describe('DeleteAllData', () => {
  let loadMock: ReturnType<typeof vi.fn>;
  let saveMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    loadMock = vi.fn(() => makeDirtyState());
    saveMock = vi.fn();
  });

  it('reducer returns a fresh default state with empty collections and null session', () => {
    const out = reducer(makeDirtyState(), { type: 'DeleteAllData' });

    expect(out.plan).toEqual([]);
    expect(out.reality).toEqual([]);
    expect(out.completions).toEqual([]);
    expect(out.templates).toEqual([]);
    expect(out.days).toEqual([]);
    expect(out.summaries).toEqual([]);
    expect(out.experiments).toEqual([]);
    expect(out.activeTimer).toBeNull();
    expect(out.activeExperiment).toBeNull();
    expect(out.currentView).toBe('morning');
    expect(out.editOverride).toBe(false);
    expect(out.selectedDateKey).toBe(
      new Date().toISOString().slice(0, 10)
    );
  });

  it('reducer sets default settings and fresh meta timestamps', () => {
    const out = reducer(makeDirtyState(), { type: 'DeleteAllData' });
    expect(out.settings).toEqual({
      timeFormat: '12h',
      dayStartHour: 8,
      theme: 'system',
    });
    expect(out.meta.version).toBe(3);
    expect(out.meta.createdAt).toBeGreaterThan(0);
    expect(out.meta.lastMigratedAt).toBeGreaterThan(0);
  });

  it('store dispatch persists exactly once', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    store.dispatch({ type: 'DeleteAllData' });
    expect(saveMock).toHaveBeenCalledTimes(1);
  });

  it('state after dispatch equals a freshly constructed default except timestamps', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    store.dispatch({ type: 'DeleteAllData' });
    const after = store.getState();

    // Compare shape against the reducer's fresh default, ignoring timestamps
    // that legitimately differ per call.
    const fresh = reducer(makeDirtyState(), { type: 'DeleteAllData' });
    expect({ ...after, meta: { ...after.meta, createdAt: 0, lastMigratedAt: 0 } })
      .toEqual({ ...fresh, meta: { ...fresh.meta, createdAt: 0, lastMigratedAt: 0 } });
  });

  it('dispatching twice is idempotent in shape', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    store.dispatch({ type: 'DeleteAllData' });
    const first = store.getState();
    store.dispatch({ type: 'DeleteAllData' });
    const second = store.getState();

    expect(second.plan).toEqual([]);
    expect(second.reality).toEqual([]);
    expect(second.activeTimer).toBeNull();
    expect(second.activeExperiment).toBeNull();
    expect(second.selectedDateKey).toBe(first.selectedDateKey);
    expect(second.currentView).toBe('morning');
  });
});
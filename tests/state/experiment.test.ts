import { describe, it, expect, vi } from 'vitest';
import { createStore, reducer } from '../../src/state/store';
import type { AppState, Experiment } from '../../src/domain/types';

function makeInitialState(overrides: Partial<AppState> = {}): AppState {
  return {
    plan: [],
    reality: [],
    completions: [],
    templates: [],
    days: [],
    settings: {
      timeFormat: '12h',
      dayStartHour: 8,
      theme: 'system',
    },
    meta: {
      version: 3,
      createdAt: 1000,
      lastMigratedAt: 1000,
    },
    currentView: 'morning',
    activeTimer: null,
    summaries: [],
    activeExperiment: null,
    experiments: [],
    ...overrides,
    selectedDateKey: overrides.selectedDateKey ?? '2025-01-15',
    editOverride: overrides.editOverride ?? false,
  };
}

function makeExperiment(overrides: Partial<Experiment> = {}): Experiment {
  return {
    id: 'exp-1',
    title: 'Protect my morning focus',
    metric: 'planFidelity',
    startedAt: 1000,
    startedDateKey: '2025-01-15',
    targetDays: 14,
    status: 'active',
    ...overrides,
  };
}

describe('experiment actions', () => {
  it('StartExperiment sets activeExperiment and appends to history', () => {
    const load = vi.fn(() => makeInitialState());
    const save = vi.fn();
    const store = createStore({ load, save });

    const experiment = makeExperiment();
    store.dispatch({ type: 'StartExperiment', experiment });

    expect(store.getState().activeExperiment).toEqual(experiment);
    expect(store.getState().experiments).toHaveLength(1);
    expect(store.getState().experiments[0]).toEqual(experiment);
  });

  it('starting a second experiment cancels the first', () => {
    const load = vi.fn(() => makeInitialState());
    const save = vi.fn();
    const store = createStore({ load, save });

    const first = makeExperiment({ id: 'exp-1', title: 'First' });
    const second = makeExperiment({ id: 'exp-2', title: 'Second' });

    store.dispatch({ type: 'StartExperiment', experiment: first });
    store.dispatch({ type: 'StartExperiment', experiment: second });

    const state = store.getState();
    expect(state.activeExperiment).toEqual(second);
    expect(state.experiments).toHaveLength(2);

    const firstEntry = state.experiments.find((e) => e.id === 'exp-1')!;
    expect(firstEntry.status).toBe('cancelled');

    const secondEntry = state.experiments.find((e) => e.id === 'exp-2')!;
    expect(secondEntry.status).toBe('active');
  });

  it('CompleteExperiment stamps the result and updates history', () => {
    const load = vi.fn(() => makeInitialState());
    const save = vi.fn();
    const store = createStore({ load, save });

    const experiment = makeExperiment();
    store.dispatch({ type: 'StartExperiment', experiment });

    const result = { beforeAvg: 60, afterAvg: 80, daysCompared: 14 };
    store.dispatch({ type: 'CompleteExperiment', result });

    const state = store.getState();
    expect(state.activeExperiment).toBeNull();
    expect(state.experiments).toHaveLength(1);

    const entry = state.experiments[0];
    expect(entry.status).toBe('completed');
    expect(entry.result).toEqual(result);
  });

  it('CancelExperiment marks the active experiment cancelled and clears the field', () => {
    const load = vi.fn(() => makeInitialState());
    const save = vi.fn();
    const store = createStore({ load, save });

    const experiment = makeExperiment();
    store.dispatch({ type: 'StartExperiment', experiment });
    store.dispatch({ type: 'CancelExperiment' });

    const state = store.getState();
    expect(state.activeExperiment).toBeNull();
    expect(state.experiments[0].status).toBe('cancelled');
  });

  it('CompleteExperiment with nothing active is a no-op returning the same reference', () => {
    const initial = makeInitialState();
    const out = reducer(initial, { type: 'CompleteExperiment', result: undefined });
    expect(out).toBe(initial);
  });

  it('CancelExperiment with nothing active is a no-op returning the same reference', () => {
    const initial = makeInitialState();
    const out = reducer(initial, { type: 'CancelExperiment' });
    expect(out).toBe(initial);
  });

  it('persists once per dispatch', () => {
    const load = vi.fn(() => makeInitialState());
    const save = vi.fn();
    const store = createStore({ load, save });

    store.dispatch({ type: 'StartExperiment', experiment: makeExperiment() });
    expect(save).toHaveBeenCalledTimes(1);

    store.dispatch({ type: 'CancelExperiment' });
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('completing twice consecutively changes nothing the second time', () => {
    const load = vi.fn(() => makeInitialState());
    const save = vi.fn();
    const store = createStore({ load, save });

    store.dispatch({ type: 'StartExperiment', experiment: makeExperiment() });
    const result = { beforeAvg: 60, afterAvg: 80, daysCompared: 14 };
    store.dispatch({ type: 'CompleteExperiment', result });

    const afterFirst = store.getState();
    store.dispatch({ type: 'CompleteExperiment', result });

    // The reducer returns the same state reference when nothing is active.
    expect(store.getState()).toBe(afterFirst);
  });
});
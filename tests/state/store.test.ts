import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createStore, reducer, type AppAction } from '../../src/state/store';
import type { AppState, RealityEntry } from '../../src/domain/types';
import {
  SAMPLE_PLAN,
  SAMPLE_REALITY,
  REFERENCE_MS,
  MIN_MS,
  DATE_KEY,
} from '../fixtures/sampleDay';

function makeInitialState(overrides: Partial<AppState> = {}): AppState {
  return {
    plan: [...SAMPLE_PLAN],
    reality: [...SAMPLE_REALITY],
    completions: [],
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

describe('createStore', () => {
  let loadMock: ReturnType<typeof vi.fn>;
  let saveMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    loadMock = vi.fn(() => makeInitialState());
    saveMock = vi.fn();
  });

  it('initializes state by calling load()', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    expect(loadMock).toHaveBeenCalledTimes(1);
    expect(store.getState().plan).toHaveLength(SAMPLE_PLAN.length);
  });

  it('AddRealityEntry appends and notifies subscriber', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    const listener = vi.fn();
    store.subscribe(listener);

    store.dispatch({ type: 'AddRealityEntry', entry: NEW_ENTRY });

    expect(store.getState().reality).toHaveLength(SAMPLE_REALITY.length + 1);
    expect(store.getState().reality.at(-1)).toEqual(NEW_ENTRY);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0].reality).toHaveLength(SAMPLE_REALITY.length + 1);
  });

  it('DeleteRealityEntry removes the correct index', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    const before = store.getState().reality[2];
    store.dispatch({ type: 'DeleteRealityEntry', index: 2 });
    expect(store.getState().reality).toHaveLength(SAMPLE_REALITY.length - 1);
    expect(store.getState().reality).not.toContain(before);
  });

  it('DeleteRealityEntry out-of-range leaves state unchanged', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    const before = store.getState();
    store.dispatch({ type: 'DeleteRealityEntry', index: 99 });
    expect(store.getState()).toBe(before);
  });

  it('dispatch fires subscriber and calls save', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    const listener = vi.fn();
    store.subscribe(listener);

    store.dispatch({ type: 'AddRealityEntry', entry: NEW_ENTRY });
    store.dispatch({ type: 'ClearReality' });

    expect(listener).toHaveBeenCalledTimes(2);
    expect(saveMock).toHaveBeenCalledTimes(2);
  });

  it('reload() replaces state with load() output', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    const fresh = makeInitialState({ reality: [SAMPLE_REALITY[0]] });
    loadMock.mockReturnValueOnce(fresh);
    store.reload();
    expect(store.getState()).toEqual(fresh);
  });

  it('unsubscribe stops notifications', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    const listener = vi.fn();
    const unsub = store.subscribe(listener);
    store.dispatch({ type: 'ClearReality' });
    unsub();
    store.dispatch({ type: 'ClearReality' });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('two subscribers are both notified', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    const a = vi.fn();
    const b = vi.fn();
    store.subscribe(a);
    store.subscribe(b);
    store.dispatch({ type: 'ClearReality' });
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('subscriber that throws does not prevent other subscribers', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    const bad = vi.fn(() => { throw new Error('boom'); });
    const good = vi.fn();
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    store.subscribe(bad);
    store.subscribe(good);
    store.dispatch({ type: 'ClearReality' });
    expect(good).toHaveBeenCalledTimes(1);
    errSpy.mockRestore();
  });

  it('dispatch does not throw when a subscriber throws', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    store.subscribe(() => { throw new Error('boom'); });
    expect(() => store.dispatch({ type: 'ClearReality' })).not.toThrow();
    errSpy.mockRestore();
  });

  // ----- Timer actions -----

  it('StartTimer sets activeTimer with the correct description, category, planned, and a recent startTimestamp', () => {
    const store = createStore({ load: loadMock, save: saveMock });

    const before = Date.now();
    store.dispatch({
      type: 'StartTimer',
      description: 'Writing spec',
      category: 'deep-work',
      planned: true,
    });
    const after = Date.now();

    const timer = store.getState().activeTimer;
    expect(timer).not.toBeNull();
    expect(timer!.description).toBe('Writing spec');
    expect(timer!.category).toBe('deep-work');
    expect(timer!.planned).toBe(true);
    expect(timer!.startTimestamp).toBeGreaterThanOrEqual(before);
    expect(timer!.startTimestamp).toBeLessThanOrEqual(after);
  });

  it('StartTimer replaces an existing active timer without throwing', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    store.dispatch({
      type: 'StartTimer',
      description: 'First',
      category: 'admin',
      planned: false,
    });
    expect(() =>
      store.dispatch({
        type: 'StartTimer',
        description: 'Second',
        category: 'emails',
        planned: true,
      })
    ).not.toThrow();

    const timer = store.getState().activeTimer;
    expect(timer!.description).toBe('Second');
    expect(timer!.category).toBe('emails');
    expect(timer!.planned).toBe(true);
  });

  it('StopTimer creates a RealityEntry with source "timer" and clears activeTimer', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    store.dispatch({
      type: 'StartTimer',
      description: 'Deep work',
      category: 'deep-work',
      planned: true,
    });
    const started = store.getState().activeTimer!;
    const realityBefore = store.getState().reality.length;
    const endTimestamp = started.startTimestamp + 25 * MIN_MS;

    store.dispatch({ type: 'StopTimer', endTimestamp });

    const state = store.getState();
    expect(state.activeTimer).toBeNull();
    expect(state.reality).toHaveLength(realityBefore + 1);

    const entry = state.reality.at(-1)!;
    expect(entry.source).toBe('timer');
    expect(entry.startTimestamp).toBe(started.startTimestamp);
    expect(entry.endTimestamp).toBe(endTimestamp);
    expect(entry.description).toBe('Deep work');
    expect(entry.category).toBe('deep-work');
    expect(entry.planned).toBe(true);
  });

  it('StopTimer when no timer is active returns state unchanged', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    const before = store.getState();
    store.dispatch({ type: 'StopTimer', endTimestamp: Date.now() });
    expect(store.getState()).toBe(before);
    expect(store.getState().reality).toHaveLength(SAMPLE_REALITY.length);
  });
});

describe('reducer — pure', () => {
  it('does not mutate the input state', () => {
    const initial = makeInitialState();
    const snapshot = JSON.parse(JSON.stringify(initial));
    const actions: AppAction[] = [
      { type: 'AddRealityEntry', entry: NEW_ENTRY },
      { type: 'DeleteRealityEntry', index: 0 },
    ];
    for (const a of actions) reducer(initial, a);
    expect(initial).toEqual(snapshot);
  });

  it('returns the same reference on out-of-range delete', () => {
    const initial = makeInitialState();
    const out = reducer(initial, { type: 'DeleteRealityEntry', index: 99 });
    expect(out).toBe(initial);
  });

  it('returns the same reference on out-of-range plan delete', () => {
    const initial = makeInitialState();
    const out = reducer(initial, { type: 'DeletePlanItem', index: 99 });
    expect(out).toBe(initial);
  });
});
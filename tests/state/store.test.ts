import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createStore, reducer, type AppAction } from '../../src/state/store';
import type { AppState, RealityEntry } from '../../src/domain/types';
import { SAMPLE_PLAN, SAMPLE_REALITY } from '../fixtures/sampleDay';

function makeInitialState(overrides: Partial<AppState> = {}): AppState {
  return {
    date: '2025-01-01',
    plan: [...SAMPLE_PLAN],
    reality: [...SAMPLE_REALITY],
    completions: {},
    settings: {},
    ...overrides,
  };
}

const NEW_ENTRY: RealityEntry = {
  text: 'Extra',
  startTime: '1:00 PM',
  endTime: '1:30 PM',
  startMins: 300,
  endMins: 330,
  durationMins: 30,
  type: 'unplanned',
  planned: false,
  subcat: 'extra',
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

  it('ToggleCompletion flips the correct index', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    store.dispatch({ type: 'ToggleCompletion', index: 0 });
    expect(store.getState().completions[0]).toBe(true);
    store.dispatch({ type: 'ToggleCompletion', index: 0 });
    expect(store.getState().completions[0]).toBeUndefined();
  });

  it('SetView changes currentView via settings', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    store.dispatch({ type: 'SetView', view: 'night' });
    expect(store.getState().settings.view).toBe('night');
  });

  it('reload() replaces state with load() output', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    const fresh = makeInitialState({ reality: [SAMPLE_REALITY[0]] });
    loadMock.mockReturnValueOnce(fresh);
    store.reload();
    expect(store.getState()).toEqual(fresh);
  });

  it('save is called once per dispatch', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    store.dispatch({ type: 'SetView', view: 'capture' });
    store.dispatch({ type: 'SetView', view: 'admin' });
    expect(saveMock).toHaveBeenCalledTimes(2);
  });

  it('subscriber receives new state after each dispatch', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    const seen: string[] = [];
    store.subscribe((s) => seen.push(s.settings.view as string ?? ''));
    store.dispatch({ type: 'SetView', view: 'morning' });
    store.dispatch({ type: 'SetView', view: 'night' });
    expect(seen).toEqual(['morning', 'night']);
  });

  it('unsubscribe stops notifications', () => {
    const store = createStore({ load: loadMock, save: saveMock });
    const listener = vi.fn();
    const unsub = store.subscribe(listener);
    store.dispatch({ type: 'SetView', view: 'capture' });
    unsub();
    store.dispatch({ type: 'SetView', view: 'admin' });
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
});

describe('reducer — pure', () => {
  it('does not mutate the input state', () => {
    const initial = makeInitialState();
    const snapshot = JSON.parse(JSON.stringify(initial));
    const actions: AppAction[] = [
      { type: 'AddRealityEntry', entry: NEW_ENTRY },
      { type: 'DeleteRealityEntry', index: 0 },
      { type: 'ToggleCompletion', index: 0 },
      { type: 'SetView', view: 'night' },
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
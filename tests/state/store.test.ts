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
import { DEFAULT_TEMPLATES } from '../../src/domain/defaultTemplates';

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

  it('SetSelectedDate updates selectedDateKey and resets editOverride', () => {
    const load = vi.fn(() => makeInitialState());
    const save = vi.fn();
    const store = createStore({ load, save });

    store.dispatch({ type: 'ToggleEditOverride' });
    expect(store.getState().editOverride).toBe(true);

    store.dispatch({ type: 'SetSelectedDate', dateKey: '2025-01-10' });
    expect(store.getState().selectedDateKey).toBe('2025-01-10');
    expect(store.getState().editOverride).toBe(false);
  });

  it('ToggleEditOverride flips the flag both directions', () => {
    const load = vi.fn(() => makeInitialState());
    const save = vi.fn();
    const store = createStore({ load, save });

    expect(store.getState().editOverride).toBe(false);

    store.dispatch({ type: 'ToggleEditOverride' });
    expect(store.getState().editOverride).toBe(true);

    store.dispatch({ type: 'ToggleEditOverride' });
    expect(store.getState().editOverride).toBe(false);
  });

  it('persists once per dispatch for the new actions', () => {
    const load = vi.fn(() => makeInitialState());
    const save = vi.fn();
    const store = createStore({ load, save });

    store.dispatch({ type: 'SetSelectedDate', dateKey: '2025-01-10' });
    expect(save).toHaveBeenCalledTimes(1);

    store.dispatch({ type: 'ToggleEditOverride' });
    expect(save).toHaveBeenCalledTimes(2);
  });
});

describe('ApplyTemplateToWeek', () => {
  it('creates plan blocks for each of the seven days in the window', () => {
    const load = vi.fn(() => makeInitialState({ plan: [] }));
    const save = vi.fn();
    const store = createStore({ load, save });

    const template = DEFAULT_TEMPLATES[0];
    store.dispatch({
      type: 'ApplyTemplateToWeek',
      template,
      startDateKey: '2025-01-15',
    });

    const state = store.getState();
    expect(state.plan).toHaveLength(template.blocks.length * 7);

    const keys = new Set(state.plan.map((b) => b.dateKey));
    expect(keys).toEqual(
      new Set([
        '2025-01-15',
        '2025-01-16',
        '2025-01-17',
        '2025-01-18',
        '2025-01-19',
        '2025-01-20',
        '2025-01-21',
      ])
    );
  });

  it('leaves blocks dated outside the window untouched', () => {
    const load = vi.fn(() =>
      makeInitialState({
        plan: [
          {
            id: 'outside-1',
            dateKey: '2025-01-10',
            startTimestamp: REFERENCE_MS,
            durationMins: 30,
            label: 'Before window',
            category: 'other',
            priority: 'should-do',
            mustDo: false,
          },
          {
            id: 'outside-2',
            dateKey: '2025-01-25',
            startTimestamp: REFERENCE_MS,
            durationMins: 30,
            label: 'After window',
            category: 'other',
            priority: 'should-do',
            mustDo: false,
          },
        ],
      })
    );
    const save = vi.fn();
    const store = createStore({ load, save });

    const template = DEFAULT_TEMPLATES[0];
    store.dispatch({
      type: 'ApplyTemplateToWeek',
      template,
      startDateKey: '2025-01-15',
    });

    const plan = store.getState().plan;
    expect(plan.find((b) => b.id === 'outside-1')).toBeDefined();
    expect(plan.find((b) => b.id === 'outside-2')).toBeDefined();
    expect(plan.filter((b) => b.dateKey === '2025-01-15')).toHaveLength(
      template.blocks.length
    );
  });

  it('replaces blocks inside the window wholesale', () => {
    const load = vi.fn(() =>
      makeInitialState({
        plan: [
          {
            id: 'inside-1',
            dateKey: '2025-01-16',
            startTimestamp: REFERENCE_MS,
            durationMins: 30,
            label: 'Old block',
            category: 'other',
            priority: 'should-do',
            mustDo: false,
          },
        ],
      })
    );
    const save = vi.fn();
    const store = createStore({ load, save });

    const template = DEFAULT_TEMPLATES[0];
    store.dispatch({
      type: 'ApplyTemplateToWeek',
      template,
      startDateKey: '2025-01-15',
    });

    const plan = store.getState().plan;
    expect(plan.find((b) => b.id === 'inside-1')).toBeUndefined();
    expect(plan.filter((b) => b.dateKey === '2025-01-16')).toHaveLength(
      template.blocks.length
    );
  });

  it('stamps block timestamps on the correct day at the day-start hour plus each offset', () => {
    const load = vi.fn(() => makeInitialState({ plan: [] }));
    const save = vi.fn();
    const store = createStore({ load, save });

    const template = DEFAULT_TEMPLATES[0];
    store.dispatch({
      type: 'ApplyTemplateToWeek',
      template,
      startDateKey: '2025-01-15',
    });

    const state = store.getState();
    const dayStartHour = state.settings.dayStartHour;

    const dayBlocks = state.plan.filter((b) => b.dateKey === '2025-01-17');
    expect(dayBlocks).toHaveLength(template.blocks.length);

    const base = Date.UTC(2025, 0, 17, dayStartHour, 0, 0);

    // Match positionally by offset, not by label: labels in DEFAULT_TEMPLATES[0]
    // are not guaranteed unique, so `find` by label can resolve to the wrong block.
    const expected = template.blocks
      .map((b) => base + b.offsetMins * 60_000)
      .sort((a, b) => a - b);
    const actual = dayBlocks
      .map((b) => b.startTimestamp)
      .sort((a, b) => a - b);

    expect(actual).toEqual(expected);
  });

  it('persists exactly once for the dispatch', () => {
    const load = vi.fn(() => makeInitialState({ plan: [] }));
    const save = vi.fn();
    const store = createStore({ load, save });

    store.dispatch({
      type: 'ApplyTemplateToWeek',
      template: DEFAULT_TEMPLATES[0],
      startDateKey: '2025-01-15',
    });

    expect(save).toHaveBeenCalledTimes(1);
  });

  it('produces the exact seven-key sequence across a month boundary', () => {
    const load = vi.fn(() => makeInitialState({ plan: [] }));
    const save = vi.fn();
    const store = createStore({ load, save });

    const template = DEFAULT_TEMPLATES[0];
    store.dispatch({
      type: 'ApplyTemplateToWeek',
      template,
      startDateKey: '2025-01-28',
    });

    const keys = Array.from(new Set(store.getState().plan.map((b) => b.dateKey)));
    expect(keys).toEqual([
      '2025-01-28',
      '2025-01-29',
      '2025-01-30',
      '2025-01-31',
      '2025-02-01',
      '2025-02-02',
      '2025-02-03',
    ]);
  });
});

describe('TrimHistoryBefore', () => {
  it('removes records strictly before the cutoff across all four arrays', () => {
    const state = makeInitialState({
      plan: [
        { id: 'p-old', dateKey: '2025-01-01' } as never,
        { id: 'p-keep', dateKey: '2025-01-10' } as never,
      ],
      reality: [
        { id: 'r-old', dateKey: '2025-01-01' } as never,
        { id: 'r-keep', dateKey: '2025-01-10' } as never,
      ],
      summaries: [
        { dateKey: '2025-01-01' } as never,
        { dateKey: '2025-01-10' } as never,
      ],
      completions: [
        { planBlockId: 'p-old' } as never,
        { planBlockId: 'p-keep' } as never,
      ],
    });
    const out = reducer(state, {
      type: 'TrimHistoryBefore',
      cutoffDateKey: '2025-01-10',
    });
    expect(out.plan.map((b) => b.id)).toEqual(['p-keep']);
    expect(out.reality.map((e) => e.id)).toEqual(['r-keep']);
    expect(out.summaries.map((s) => s.dateKey)).toEqual(['2025-01-10']);
    expect(out.completions.map((c) => c.planBlockId)).toEqual(['p-keep']);
  });

  it('cutoff-day records survive', () => {
    const state = makeInitialState({
      plan: [{ id: 'p-cutoff', dateKey: '2025-01-10' } as never],
    });
    const out = reducer(state, {
      type: 'TrimHistoryBefore',
      cutoffDateKey: '2025-01-10',
    });
    expect(out.plan).toHaveLength(1);
  });

  it('removes completions orphaned by plan trimming', () => {
    const state = makeInitialState({
      plan: [{ id: 'p-keep', dateKey: '2025-01-10' } as never],
      completions: [
        { planBlockId: 'p-orphan' } as never,
        { planBlockId: 'p-keep' } as never,
      ],
    });
    const out = reducer(state, {
      type: 'TrimHistoryBefore',
      cutoffDateKey: '2025-01-10',
    });
    expect(out.completions.map((c) => c.planBlockId)).toEqual(['p-keep']);
  });

  it('leaves session fields untouched', () => {
    const state = makeInitialState({
      selectedDateKey: '2025-01-15',
      activeTimer: null,
      activeExperiment: null,
      settings: { timeFormat: '12h', dayStartHour: 8, theme: 'system' },
    });
    const out = reducer(state, {
      type: 'TrimHistoryBefore',
      cutoffDateKey: '2025-01-10',
    });
    expect(out.selectedDateKey).toBe('2025-01-15');
    expect(out.activeTimer).toBeNull();
    expect(out.activeExperiment).toBeNull();
    expect(out.settings).toEqual(state.settings);
  });

  it('persists once per dispatch', () => {
    const load = vi.fn(() => makeInitialState());
    const save = vi.fn();
    const store = createStore({ load, save });
    store.dispatch({ type: 'TrimHistoryBefore', cutoffDateKey: '2025-01-10' });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('trim with an empty history returns a content-identical state without error', () => {
    const state = makeInitialState();
    const out = reducer(state, {
      type: 'TrimHistoryBefore',
      cutoffDateKey: '2025-01-10',
    });
    expect(out).not.toBe(state); // uniform immutability
    expect(out.plan).toEqual(state.plan);
    expect(out.reality).toEqual(state.reality);
    expect(out.completions).toEqual(state.completions);
    expect(out.summaries).toEqual(state.summaries);
  });
});
import type {
  AppState,
  PlanBlock,
  RealityEntry,
  Completion,
  ActiveTimer,
  DailySummary,
} from '../domain/types';
import type { StorageAdapter } from '../storage/interface';
import { loadData, saveData } from '../storage/localStorage';

// ----- Actions -----

export type AppAction =
  | { type: 'AddRealityEntry'; entry: RealityEntry }
  | { type: 'UpdateRealityEntry'; index: number; entry: RealityEntry }
  | { type: 'DeleteRealityEntry'; index: number }
  | { type: 'ClearReality' }
  | { type: 'AddPlanItem'; item: PlanBlock }
  | { type: 'UpdatePlanItem'; index: number; item: PlanBlock }
  | { type: 'DeletePlanItem'; index: number }
  | { type: 'ReorderPlanItem'; from: number; to: number }
  | { type: 'ReplacePlan'; plan: PlanBlock[] }
  | { type: 'ResetPlan' }
  | { type: 'ToggleCompletion'; planBlockId: string }
  | { type: 'ClearCompletions' }
  | { type: 'SetView'; view: string }
  | { type: 'ReplaceAll'; state: AppState }
  | { type: 'StartTimer'; description: string; category: string; planned: boolean }
  | { type: 'StopTimer'; endTimestamp: number }
  | { type: 'AddSummary'; summary: DailySummary };

// ----- Reducer -----

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `r-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function todayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function reducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'AddRealityEntry':
      return { ...state, reality: [...state.reality, action.entry] };

    case 'UpdateRealityEntry': {
      if (action.index < 0 || action.index >= state.reality.length) return state;
      const reality = state.reality.slice();
      reality[action.index] = action.entry;
      return { ...state, reality };
    }

    case 'DeleteRealityEntry': {
      if (action.index < 0 || action.index >= state.reality.length) return state;
      const reality = state.reality.slice();
      reality.splice(action.index, 1);
      return { ...state, reality };
    }

    case 'ClearReality':
      return { ...state, reality: [] };

    case 'AddPlanItem':
      return { ...state, plan: [...state.plan, action.item] };

    case 'UpdatePlanItem': {
      if (action.index < 0 || action.index >= state.plan.length) return state;
      const plan = state.plan.slice();
      plan[action.index] = action.item;
      return { ...state, plan };
    }

    case 'DeletePlanItem': {
      if (action.index < 0 || action.index >= state.plan.length) return state;
      const plan = state.plan.slice();
      plan.splice(action.index, 1);
      return { ...state, plan };
    }

    case 'ReorderPlanItem': {
      const { from, to } = action;
      if (
        from < 0 || from >= state.plan.length ||
        to < 0 || to >= state.plan.length ||
        from === to
      ) {
        return state;
      }
      const plan = state.plan.slice();
      const [moved] = plan.splice(from, 1);
      plan.splice(to, 0, moved);
      return { ...state, plan };
    }

    case 'ReplacePlan':
      return { ...state, plan: action.plan };

    case 'ResetPlan':
      return { ...state, plan: [] };

    case 'ToggleCompletion': {
      const existing = state.completions.find(
        (c) => c.planBlockId === action.planBlockId
      );
      if (!existing) {
        const next: Completion[] = [
          ...state.completions,
          {
            planBlockId: action.planBlockId,
            completed: true,
            completedAt: Date.now(),
          },
        ];
        return { ...state, completions: next };
      }
      if (existing.completed) {
        return {
          ...state,
          completions: state.completions.filter(
            (c) => c.planBlockId !== action.planBlockId
          ),
        };
      }
      return {
        ...state,
        completions: state.completions.map((c) =>
          c.planBlockId === action.planBlockId
            ? { ...c, completed: true, completedAt: Date.now() }
            : c
        ),
      };
    }

    case 'ReplaceAll':
      return action.state;

    case 'ClearCompletions':
      return { ...state, completions: [] };

    case 'SetView':
      return { ...state, currentView: action.view };

    case 'StartTimer': {
      const activeTimer: ActiveTimer = {
        startTimestamp: Date.now(),
        description: action.description,
        category: action.category,
        planned: action.planned,
      };
      return { ...state, activeTimer };
    }

    case 'StopTimer': {
      const active = state.activeTimer;
      if (active === null) return state;

      // Defend against sub-second timers: ensure endTimestamp is strictly
      // greater than startTimestamp so the entry passes validation.
      const endTimestamp =
        action.endTimestamp > active.startTimestamp
          ? action.endTimestamp
          : active.startTimestamp + 1;

      const entry: RealityEntry = {
        id: newId(),
        dateKey: todayDateKey(),
        startTimestamp: active.startTimestamp,
        endTimestamp,
        description: active.description,
        planned: active.planned,
        category: active.category,
        source: 'timer',
      };

      return {
        ...state,
        reality: [...state.reality, entry],
        activeTimer: null,
      };
    }
    case 'AddSummary': {
      const { summary } = action;
      const existingIndex = state.summaries.findIndex(
        (s) => s.dateKey === summary.dateKey
      );
      if (existingIndex === -1) {
        return { ...state, summaries: [...state.summaries, summary] };
      }
      const summaries = state.summaries.slice();
      summaries[existingIndex] = summary;
      return { ...state, summaries };
    }

    default:
      return state;
  }
}


// ----- Store -----

export type Listener = (state: AppState) => void;

export interface Store {
  getState(): AppState;
  dispatch(action: AppAction): void;
  subscribe(fn: Listener): () => void;
  reload(): void;
}

export interface StoreOptions {
  load?: () => AppState;
  save?: (state: AppState) => void;
  adapter?: StorageAdapter;
}

export function createStore(options: StoreOptions = {}): Store {
  // Resolution order:
  //   1. Explicit load/save (tests, custom backends) — highest priority.
  //   2. adapter — wrap it with a local cache so dispatch stays synchronous:
  //      we read once at construction, then fire-and-forget replaceAll on
  //      each dispatch (rejections are logged, never thrown into dispatch).
  //   3. Default sync localStorage loadData/saveData.
  let load: () => AppState;
  let save: (state: AppState) => void;

  if (options.load && options.save) {
    load = options.load;
    save = options.save;
  } else if (options.load) {
    load = options.load;
    save = options.adapter
      ? (state) => {
          options.adapter!.replaceAll(state).catch((err) => {
            console.error('[store] adapter.replaceAll failed', err);
          });
        }
      : saveData;
  } else if (options.save) {
    load = options.adapter
      ? () => {
          // Synchronous fallback: adapter.readAll is async and we can't await
          // here. Use the default sync loader for the initial snapshot; the
          // adapter takes over for subsequent writes.
          return loadData();
        }
      : loadData;
    save = options.save;
  } else if (options.adapter) {
    load = () => loadData();
    save = (state) => {
      options.adapter!.replaceAll(state).catch((err) => {
        console.error('[store] adapter.replaceAll failed', err);
      });
    };
  } else {
    load = loadData;
    save = saveData;
  }

  let state: AppState = load();
  const listeners = new Set<Listener>();

  function getState(): AppState {
    return state;
  }

  function notify(): void {
    for (const fn of listeners) {
      try {
        fn(state);
      } catch (err) {
        console.error('[store] subscriber threw', err);
      }
    }
  }

  function dispatch(action: AppAction): void {
    state = reducer(state, action);
    save(state);
    notify();
  }

  function subscribe(fn: Listener): () => void {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }

  function reload(): void {
    state = load();
    save(state);
    notify();
  }

  return { getState, dispatch, subscribe, reload };
}
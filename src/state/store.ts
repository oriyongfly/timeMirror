import type {
  AppState,
  PlanItem,
  RealityEntry,
  Completions,
} from '../domain/types';
import { loadData, saveData } from '../storage/localStorage';

// ----- Actions -----

export type AppAction =
  | { type: 'AddRealityEntry'; entry: RealityEntry }
  | { type: 'UpdateRealityEntry'; index: number; entry: RealityEntry }
  | { type: 'DeleteRealityEntry'; index: number }
  | { type: 'ClearReality' }
  | { type: 'AddPlanItem'; item: PlanItem }
  | { type: 'UpdatePlanItem'; index: number; item: PlanItem }
  | { type: 'DeletePlanItem'; index: number }
  | { type: 'ReorderPlanItem'; from: number; to: number }
  | { type: 'ReplacePlan'; plan: PlanItem[] }
  | { type: 'ResetPlan' }
  | { type: 'ToggleCompletion'; index: number }
  | { type: 'ClearCompletions' }
  | { type: 'SetView'; view: string };

// ----- Reducer -----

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
      const completions: Completions = { ...state.completions };
      if (completions[action.index]) {
        delete completions[action.index];
      } else {
        completions[action.index] = true;
      }
      return { ...state, completions };
    }

    case 'ClearCompletions':
      return { ...state, completions: {} };

    case 'SetView':
      return {
        ...state,
        settings: { ...state.settings, view: action.view },
      };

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
}

export function createStore(options: StoreOptions = {}): Store {
  const load = options.load ?? loadData;
  const save = options.save ?? saveData;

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
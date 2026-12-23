// src/state/store.ts
import type {
  AppState,
  PlanBlock,
  RealityEntry,
  Completion,
  ActiveTimer,
  DailySummary,
  Experiment,
  Template,
  UnplannedReason,
} from '../domain/types';
import type { StorageAdapter } from '../storage/interface';
import { loadData, saveData, cloneDefault, wipeAll } from '../storage/localStorage';
import { shiftDateKey } from '../domain/dates';
import { buildDailySummary } from '../analytics/dailySummary';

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
  | { type: 'DiscardTimer' }
  | { type: 'AddSummary'; summary: DailySummary }
  | { type: 'StartExperiment'; experiment: Experiment }
  | { type: 'CompleteExperiment'; result: Experiment['result'] }
  | { type: 'CancelExperiment' }
  | { type: 'SetSelectedDate'; dateKey: string }
  | { type: 'ToggleEditOverride' }
  | { type: 'TrimHistoryBefore'; cutoffDateKey: string }
  | { type: 'ApplyTemplateToWeek'; template: Template; startDateKey: string }
  | { type: 'SetUnplannedReason'; id: string; reason: UnplannedReason; note?: string }
  | { type: 'SetPerformance'; dateKey: string; score: number; captureCompleteness: number }
  | { type: 'UpdateSettings'; dayStartHour: number }
  | { type: 'DeleteAllData' };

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

    case 'DiscardTimer':
      return { ...state, activeTimer: null };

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

    case 'StartExperiment': {
      const { experiment } = action;

      let experiments = state.experiments;
      if (state.activeExperiment) {
        experiments = experiments.map((e) =>
          e.id === state.activeExperiment!.id
            ? { ...e, status: 'cancelled' as const }
            : e
        );
      }

      experiments = [...experiments, experiment];

      return {
        ...state,
        activeExperiment: experiment,
        experiments,
      };
    }

    case 'CompleteExperiment': {
      const active = state.activeExperiment;
      if (active === null) return state;

      const completed: Experiment = {
        ...active,
        status: 'completed',
        result: action.result,
      };

      const experiments = state.experiments.map((e) =>
        e.id === completed.id ? completed : e
      );

      return {
        ...state,
        activeExperiment: null,
        experiments,
      };
    }

    case 'CancelExperiment': {
      const active = state.activeExperiment;
      if (active === null) return state;

      const cancelled: Experiment = {
        ...active,
        status: 'cancelled',
      };

      const experiments = state.experiments.map((e) =>
        e.id === cancelled.id ? cancelled : e
      );

      return {
        ...state,
        activeExperiment: null,
        experiments,
      };
    }

    case 'SetSelectedDate':
      return {
        ...state,
        selectedDateKey: action.dateKey,
        editOverride: false,
      };

    case 'ToggleEditOverride':
      return { ...state, editOverride: !state.editOverride };

    case 'ApplyTemplateToWeek': {
      const { template, startDateKey } = action;

      const windowKeys: string[] = [];
      for (let offset = 0; offset < 7; offset += 1) {
        windowKeys.push(shiftDateKey(startDateKey, offset));
      }
      const windowSet = new Set(windowKeys);

      const keptBlocks = state.plan.filter((b) => !windowSet.has(b.dateKey));

      const newBlocks: PlanBlock[] = [];
      for (const dateKey of windowKeys) {
        const [y, mo, d] = dateKey.split('-').map(Number);
        const baseMs = Date.UTC(
          y,
          mo - 1,
          d,
          state.settings.dayStartHour,
          0,
          0
        );
        for (const block of template.blocks) {
          newBlocks.push({
            id: newId(),
            dateKey,
            startTimestamp: baseMs + block.offsetMins * 60_000,
            durationMins: block.durationMins,
            label: block.label,
            category: block.category,
            priority: block.priority,
            mustDo: block.mustDo,
            estimatedMins: block.estimatedMins,
          });
        }
      }

      return {
        ...state,
        plan: [...keptBlocks, ...newBlocks],
      };
    }

    case 'TrimHistoryBefore': {
      const cutoff = action.cutoffDateKey;

      const plan = state.plan.filter((b) => b.dateKey >= cutoff);
      const reality = state.reality.filter((e) => e.dateKey >= cutoff);
      const summaries = state.summaries.filter((s) => s.dateKey >= cutoff);

      const survivingPlanIds = new Set(plan.map((b) => b.id));
      const completions = state.completions.filter((c) =>
        survivingPlanIds.has(c.planBlockId)
      );

      return {
        ...state,
        plan,
        reality,
        completions,
        summaries,
      };
    }

    case 'DeleteAllData': {
      return cloneDefault();
    }

    case 'SetUnplannedReason': {
      const idx = state.reality.findIndex((e) => e.id === action.id);
      if (idx === -1) return state;
      const reality = state.reality.slice();
      const existing = reality[idx];
      const note =
        action.reason === 'OTHER' &&
        action.note !== undefined &&
        action.note !== ''
          ? action.note
          : undefined;
      reality[idx] = {
        ...existing,
        unplannedReason: action.reason,
        unplannedReasonNote: note,
      };
      return { ...state, reality };
    }

    case 'SetPerformance': {
      const idx = state.summaries.findIndex(
        (s) => s.dateKey === action.dateKey
      );
      if (idx === -1) return state;
      const summaries = state.summaries.slice();
      summaries[idx] = {
        ...summaries[idx],
        performanceScore: action.score,
        captureCompleteness: action.captureCompleteness,
      };
      return { ...state, summaries };
    }

    case 'UpdateSettings':
      return {
        ...state,
        settings: {
          ...state.settings,
          dayStartHour: Math.max(0, Math.min(23, action.dayStartHour)),
        },
      };

    default:
      return state;

  }
}

// ----- Summary rebuild helper -----

const PLAN_MUTATING: ReadonlySet<AppAction['type']> = new Set([
  'AddPlanItem',
  'UpdatePlanItem',
  'DeletePlanItem',
  'ReorderPlanItem',
  'ReplacePlan',
  'ResetPlan',
  'ApplyTemplateToWeek',
]);

const REALITY_MUTATING: ReadonlySet<AppAction['type']> = new Set([
  'AddRealityEntry',
  'UpdateRealityEntry',
  'DeleteRealityEntry',
  'ClearReality',
  'StopTimer',
  'SetUnplannedReason',
]);

function collectAffectedDateKeys(
  action: AppAction,
  next: AppState
): string[] {
  const keys = new Set<string>();

  switch (action.type) {
    case 'AddPlanItem':
    case 'UpdatePlanItem':
      keys.add(action.item.dateKey);
      break;
    case 'DeletePlanItem':
    case 'ReorderPlanItem':
    case 'ReplacePlan':
    case 'ResetPlan':
      // Block/index-only actions: affected days are whatever days the new
      // plan still has entries for, plus any day that lost one. Simplest
      // correct approach: rebuild every day present in either the new plan
      // or the new reality, since these actions can touch any day.
      for (const b of next.plan) keys.add(b.dateKey);
      break;
    case 'ApplyTemplateToWeek': {
      const start = action.startDateKey;
      for (let offset = 0; offset < 7; offset += 1) {
        keys.add(shiftDateKey(start, offset));
      }
      break;
    }
    case 'AddRealityEntry':
    case 'UpdateRealityEntry':
      keys.add(action.entry.dateKey);
      break;
    case 'DeleteRealityEntry':
    case 'ClearReality':
    case 'StopTimer':
      for (const e of next.reality) keys.add(e.dateKey);
      break;
    case 'SetUnplannedReason': {
      const entry = next.reality.find((e) => e.id === action.id);
      if (entry) keys.add(entry.dateKey);
      break;
    }
    default:
      break;
  }

  return Array.from(keys).sort();
}

function upsertSummary(next: AppState, dateKey: string): void {
  const hasPlan = next.plan.some((b) => b.dateKey === dateKey);
  const hasReality = next.reality.some((e) => e.dateKey === dateKey);

  if (!hasPlan && !hasReality) {
    next.summaries = next.summaries.filter((s) => s.dateKey !== dateKey);
    return;
  }

  const summary = buildDailySummary(
    dateKey,
    next.plan,
    next.reality,
    next.settings,
    next.summaries
  );

  const idx = next.summaries.findIndex((s) => s.dateKey === dateKey);
  if (idx === -1) {
    next.summaries = [...next.summaries, summary];
  } else {
    const summaries = next.summaries.slice();
    summaries[idx] = summary;
    next.summaries = summaries;
  }
}

function rebuildSummaries(action: AppAction, next: AppState): void {
  if (PLAN_MUTATING.has(action.type) || REALITY_MUTATING.has(action.type)) {
    if (action.type === 'ClearReality') {
      // Destructive wipe; no specific date context. Skip the rebuild.
      return;
    }
    const dateKeys = collectAffectedDateKeys(action, next);
    for (const dateKey of dateKeys) {
      upsertSummary(next, dateKey);
    }
    return;
  }

  if (action.type === 'UpdateSettings') {
    upsertSummary(next, next.selectedDateKey);
    return;
  }

  // All other actions (ReplaceAll, DeleteAllData, TrimHistoryBefore,
  // UI-only, etc.) skip the rebuild.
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
      ? () => loadData()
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
    const next = reducer(state, action);
    rebuildSummaries(action, next);
    state = next;
    if (action.type === 'DeleteAllData') {
      wipeAll();
    }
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
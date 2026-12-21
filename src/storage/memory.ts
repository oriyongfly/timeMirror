import type { AppState, Settings, SchemaMeta } from '../domain/types';
import type { StorageAdapter } from './interface';
import { todayKey } from '../domain/dates';

const DEFAULT_SETTINGS: Settings = {
  timeFormat: '12h',
  dayStartHour: 8,
  theme: 'system',
};

function freshMeta(): SchemaMeta {
  const now = Date.now();
  return { version: 3, createdAt: now, lastMigratedAt: now };
}

function cloneDefault(): AppState {
  return {
    plan: [],
    reality: [],
    completions: [],
    templates: [],
    days: [],
    summaries: [],
    settings: { ...DEFAULT_SETTINGS },
    meta: freshMeta(),
    currentView: 'morning',
    activeTimer: null,
    activeExperiment: null,
    experiments: [],
    selectedDateKey: todayKey(),
    editOverride: false,
  };
}

function cloneState(state: AppState): AppState {
  return {
    plan: state.plan.map((b) => ({ ...b })),
    reality: state.reality.map((e) => ({ ...e })),
    completions: state.completions.map((c) => ({ ...c })),
    templates: state.templates.map((t) => ({ ...t, blocks: t.blocks.map((b) => ({ ...b })) })),
    days: state.days.map((d) => ({ ...d })),
    summaries: state.summaries.map((s) => ({ ...s })),
    settings: { ...state.settings },
    meta: { ...state.meta },
    currentView: state.currentView,
    activeTimer: state.activeTimer ? { ...state.activeTimer } : null,
    activeExperiment: state.activeExperiment
      ? { ...state.activeExperiment }
      : null,
    experiments: state.experiments.map((e) => ({ ...e })),
    selectedDateKey: state.selectedDateKey,
    editOverride: state.editOverride,
  };
}

export function createMemoryAdapter(initial?: AppState): StorageAdapter {
  let state: AppState = initial ? cloneState(initial) : cloneDefault();

  return {
    async readAll(_dateRange) {
      return cloneState(state);
    },

    async writeEntry(entry) {
      const idx = state.reality.findIndex((e) => e.id === entry.id);
      const reality =
        idx === -1
          ? [...state.reality, entry]
          : state.reality.map((e) => (e.id === entry.id ? entry : e));
      state = { ...state, reality };
    },

    async deleteEntry(id) {
      state = {
        ...state,
        reality: state.reality.filter((e) => e.id !== id),
      };
    },

    async writePlanBlock(block) {
      const idx = state.plan.findIndex((b) => b.id === block.id);
      const plan =
        idx === -1
          ? [...state.plan, block]
          : state.plan.map((b) => (b.id === block.id ? block : b));
      state = { ...state, plan };
    },

    async deletePlanBlock(id) {
      state = {
        ...state,
        plan: state.plan.filter((b) => b.id !== id),
        completions: state.completions.filter((c) => c.planBlockId !== id),
      };
    },

    async replaceAll(next) {
      state = cloneState(next);
    },

    async clear() {
      state = cloneDefault();
    },
  };
}
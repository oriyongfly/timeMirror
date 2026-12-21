import type {
  AppState,
  PlanBlock,
  RealityEntry,
  Completion,
  Template,
  Day,
  SchemaMeta,
  Settings,
  DailySummary,
  Experiment,
} from '../domain/types';
import type { StorageAdapter } from './interface';
import { validatePlan, validateRealityEntry } from '../domain/validation';
import { formatMinutesToTime } from '../domain/time';
import { runMigrations } from './migrations';
import { todayKey } from '../domain/dates';
import { showErrorBanner } from '../ui/banner';
import { t } from '../i18n';

const STORAGE_KEY = 'timeMirrorData';

const DEFAULT_SETTINGS: Settings = {
  timeFormat: '12h',
  dayStartHour: 8,
  theme: 'system',
};

function freshMeta(): SchemaMeta {
  const now = Date.now();
  return { version: 3, createdAt: now, lastMigratedAt: now };
}

export const DEFAULT_STATE: AppState = {
  plan: [],
  reality: [],
  completions: [],
  templates: [],
  days: [],
  summaries: [],
  settings: DEFAULT_SETTINGS,
  meta: freshMeta(),
  currentView: 'morning',
  activeTimer: null,
  activeExperiment: null,
  experiments: [],
  selectedDateKey: todayKey(),
  editOverride: false,
};

// Legacy type → current type mapping.
const LEGACY_TYPE_MAP: Record<string, string> = {
  distraction: 'unplanned',
  drift: 'unplanned',
  work: 'planned',
  admin: 'planned',
};

function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch (err) {
    console.warn('[localStorage] getItem failed', err);
    showErrorBanner(
      'Saved data could not be read on this device. Logging still works for this session — try exporting a backup when storage becomes available.'
    );
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    console.warn('[localStorage] setItem failed', err);
    showErrorBanner(t('banner.saveFailed'));
  }
}

function safeRemoveItem(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch (err) {
    console.warn('[localStorage] removeItem failed', err);
  }
}

export function cloneDefault(): AppState {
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

export function migrateRealityEntry(e: unknown): unknown {
  if (typeof e !== 'object' || e === null) return e;
  const entry = { ...(e as Record<string, unknown>) };

  if (
    typeof entry.endMins !== 'number' &&
    typeof entry.startMins === 'number' &&
    typeof entry.durationMins === 'number'
  ) {
    entry.endMins = entry.startMins + entry.durationMins;
  }

  if (typeof entry.endTime !== 'string' && typeof entry.endMins === 'number') {
    entry.endTime = formatMinutesToTime(entry.endMins);
  }

  if (typeof entry.subcat !== 'string' && typeof entry.type === 'string') {
    entry.subcat = entry.type;
  }

  if (
    typeof entry.type === 'string' &&
    Object.prototype.hasOwnProperty.call(LEGACY_TYPE_MAP, entry.type)
  ) {
    entry.type = LEGACY_TYPE_MAP[entry.type];
  }

  return entry;
}

const BACKUP_KEY = 'timeMirrorData_backup';

export function loadData(): AppState {
  const raw = safeGetItem(STORAGE_KEY);
  if (raw === null) return cloneDefault();

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    console.warn('[localStorage] JSON parse failed', err);
    return cloneDefault();
  }

  // ---- Migration gate ----
  const preVersion =
    typeof (parsed as Record<string, unknown>).meta === 'object' &&
    (parsed as Record<string, unknown>).meta !== null
      ? ((parsed as Record<string, { version?: unknown }>).meta!.version as number | undefined)
      : undefined;

  const looksV2 =
    preVersion === undefined ||
    preVersion === 2 ||
    (Array.isArray((parsed as Record<string, unknown>).plan) &&
      (parsed as Record<string, unknown[]>).plan.length > 0 &&
      'startMins' in ((parsed as Record<string, unknown[]>).plan[0] as object));

  const needsMigration = preVersion !== 3 && looksV2;

  let working: unknown = parsed;

  if (needsMigration) {
    safeSetItem(BACKUP_KEY, raw);
    try {
      working = runMigrations(parsed);
    } catch (err) {
      console.error('[localStorage] migration failed, restoring backup', err);
      const backup = safeGetItem(BACKUP_KEY);
      if (backup !== null) {
        safeSetItem(STORAGE_KEY, backup);
      }
      showErrorBanner(t('banner.migrationFailed'));
      return cloneDefault();
    }
  } else if (preVersion !== undefined && preVersion !== 3) {
    console.warn(`[localStorage] unsupported schema version ${preVersion}`);
    return cloneDefault();
  }

  const candidate = working as Partial<AppState>;

  if (!validatePlan(candidate.plan)) {
    console.warn('[localStorage] plan failed validation after migration');
    return cloneDefault();
  }

  const migratedReality: RealityEntry[] = [];
  if (Array.isArray(candidate.reality)) {
    for (const rawEntry of candidate.reality) {
      const migrated = migrateRealityEntry(rawEntry);
      if (!validateRealityEntry(migrated)) {
        console.warn('[localStorage] reality entry failed validation after migration');
        return cloneDefault();
      }
      migratedReality.push(migrated as RealityEntry);
    }
  }

  const completions: Completion[] = Array.isArray(candidate.completions)
    ? (candidate.completions as Completion[])
    : [];
  const templates: Template[] = Array.isArray(candidate.templates)
    ? (candidate.templates as Template[])
    : [];
  const days: Day[] = Array.isArray(candidate.days)
    ? (candidate.days as Day[])
    : [];

  const settings: Settings =
    typeof candidate.settings === 'object' && candidate.settings !== null
      ? { ...DEFAULT_SETTINGS, ...(candidate.settings as Partial<Settings>) }
      : { ...DEFAULT_SETTINGS };

  const meta: SchemaMeta =
    typeof candidate.meta === 'object' && candidate.meta !== null
      ? (candidate.meta as SchemaMeta)
      : freshMeta();

  const activeTimer =
    typeof candidate.activeTimer === 'object' &&
    candidate.activeTimer !== null &&
    typeof (candidate.activeTimer as { startTimestamp?: unknown }).startTimestamp === 'number'
      ? (candidate.activeTimer as AppState['activeTimer'])
      : null;

  const summaries: DailySummary[] = Array.isArray(candidate.summaries)
    ? (candidate.summaries as DailySummary[])
    : [];

  const activeExperiment: Experiment | null =
    typeof candidate.activeExperiment === 'object' &&
    candidate.activeExperiment !== null &&
    typeof (candidate.activeExperiment as { startedAt?: unknown }).startedAt === 'number'
      ? (candidate.activeExperiment as Experiment)
      : null;

  const experiments: Experiment[] = Array.isArray(candidate.experiments)
    ? (candidate.experiments as Experiment[])
    : [];

  const selectedDateKey: string =
    typeof candidate.selectedDateKey === 'string'
      ? candidate.selectedDateKey
      : todayKey();

  const editOverride: boolean =
    typeof candidate.editOverride === 'boolean' ? candidate.editOverride : false;

  return {
    plan: candidate.plan as PlanBlock[],
    reality: migratedReality,
    completions,
    templates,
    days,
    summaries,
    settings,
    meta,
    currentView: typeof candidate.currentView === 'string'
      ? candidate.currentView
      : 'morning',
    activeTimer,
    activeExperiment,
    experiments,
    selectedDateKey,
    editOverride,
  };
}

export function saveData(data: AppState): void {
  try {
    safeSetItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('[localStorage] saveData failed', err);
    showErrorBanner(t('banner.saveFailed'));
  }
}

/**
 * Removes the primary storage key and the migration backup key. Order matters
 * only for the caller: the store's DeleteAllData dispatch removes keys first
 * and then saves the fresh document, so the reset document is the sole
 * remaining value.
 */
export function wipeAll(): void {
  safeRemoveItem(STORAGE_KEY);
  safeRemoveItem(BACKUP_KEY);
}

// ----- Async StorageAdapter (forward-compatible with IndexedDB) -----

export const localStorageAdapter: StorageAdapter = {
  async readAll(_dateRange) {
    return loadData();
  },

  async writeEntry(entry) {
    const state = loadData();
    const idx = state.reality.findIndex((e) => e.id === entry.id);
    const reality =
      idx === -1
        ? [...state.reality, entry]
        : state.reality.map((e) => (e.id === entry.id ? entry : e));
    saveData({ ...state, reality });
  },

  async deleteEntry(id) {
    const state = loadData();
    saveData({
      ...state,
      reality: state.reality.filter((e) => e.id !== id),
    });
  },

  async writePlanBlock(block) {
    const state = loadData();
    const idx = state.plan.findIndex((b) => b.id === block.id);
    const plan =
      idx === -1
        ? [...state.plan, block]
        : state.plan.map((b) => (b.id === block.id ? block : b));
    saveData({ ...state, plan });
  },

  async deletePlanBlock(id) {
    const state = loadData();
    saveData({
      ...state,
      plan: state.plan.filter((b) => b.id !== id),
      completions: state.completions.filter((c) => c.planBlockId !== id),
    });
  },

  async replaceAll(state) {
    saveData(state);
  },

  async clear() {
    wipeAll();
  },
};
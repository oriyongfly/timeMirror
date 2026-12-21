import type {
  AppState,
  PlanBlock,
  RealityEntry,
  Completion,
  Settings,
  SchemaMeta,
} from '../domain/types';
import { migrateRealityEntry } from './localStorage';
import { todayKey } from '../domain/dates';

const MIN_MS = 60_000;

const DEFAULT_SETTINGS: Settings = {
  timeFormat: '12h',
  dayStartHour: 8,
  theme: 'system',
};

function freshMeta(): SchemaMeta {
  const now = Date.now();
  return { version: 3, createdAt: now, lastMigratedAt: now };
}

function todayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function todayAtDayStartMs(): number {
  const [y, mo, d] = todayDateKey().split('-').map(Number);
  return Date.UTC(y, mo - 1, d, 8, 0, 0);
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// ----- Migration steps -----

function migrateV2ToV3(data: unknown): unknown {
  if (typeof data !== 'object' || data === null) return data;
  const raw = data as Record<string, unknown>;

  const baseMs = todayAtDayStartMs();
  const dateKey = todayDateKey();

  // ----- Plan -----
  const rawPlan = Array.isArray(raw.plan) ? (raw.plan as Array<Record<string, unknown>>) : [];
  const plan: PlanBlock[] = rawPlan.map((item) => {
    const startMins = typeof item.startMins === 'number' ? item.startMins : 0;
    const durationMins =
      typeof item.durationMins === 'number' && item.durationMins > 0
        ? item.durationMins
        : 1;
    const label = typeof item.label === 'string' ? item.label : '';
    const category =
      typeof item.subcat === 'string'
        ? item.subcat
        : typeof item.type === 'string'
        ? item.type
        : 'other';
    return {
      id: newId(),
      dateKey,
      startTimestamp: baseMs + startMins * MIN_MS,
      durationMins,
      label,
      category,
      priority: 'should-do',
      mustDo: false,
      estimatedMins: durationMins,
    };
  });

  // ----- Reality -----
  const rawReality = Array.isArray(raw.reality)
    ? (raw.reality as Array<Record<string, unknown>>)
    : [];
  const reality: RealityEntry[] = rawReality.map((item) => {
    // Fill in legacy gaps (endMins, subcat, type remap) before mapping.
    const patched = migrateRealityEntry(item) as Record<string, unknown>;
    const startMins =
      typeof patched.startMins === 'number' ? patched.startMins : 0;
    const endMins =
      typeof patched.endMins === 'number'
        ? patched.endMins
        : startMins +
          (typeof patched.durationMins === 'number' ? patched.durationMins : 0);
    const description =
      typeof patched.text === 'string' ? patched.text : '';
    const category =
      typeof patched.subcat === 'string'
        ? patched.subcat
        : typeof patched.type === 'string'
        ? patched.type
        : 'other';
    const planned = patched.type === 'planned';
    return {
      id: newId(),
      dateKey,
      startTimestamp: baseMs + startMins * MIN_MS,
      endTimestamp: baseMs + endMins * MIN_MS,
      description,
      planned,
      category,
      source: 'manual',
    };
  });

  // ----- Completions -----
  // v2 stored `{ [planIndex]: true }`. Map each true key to the migrated
  // plan block at that index. Out-of-range indexes are skipped silently.
  const rawCompletions = raw.completions;
  const completions: Completion[] = [];
  if (
    typeof rawCompletions === 'object' &&
    rawCompletions !== null &&
    !Array.isArray(rawCompletions)
  ) {
    for (const [key, value] of Object.entries(
      rawCompletions as Record<string, unknown>
    )) {
      if (value !== true) continue;
      const idx = Number(key);
      if (!Number.isInteger(idx) || idx < 0 || idx >= plan.length) continue;
      completions.push({
        planBlockId: plan[idx].id,
        completed: true,
        completedAt: Date.now(),
      });
    }
  }

  return {
    plan,
    reality,
    completions,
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
  } satisfies AppState;
}

// ----- Version detection + dispatch -----

function detectVersion(raw: unknown): number | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const obj = raw as Record<string, unknown>;

  const meta = obj.meta;
  if (typeof meta === 'object' && meta !== null) {
    const v = (meta as Record<string, unknown>).version;
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }

  const topLevelVersion = obj.version;
  if (typeof topLevelVersion === 'number' && Number.isFinite(topLevelVersion)) {
    return topLevelVersion;
  }

  // No version marker: infer from shape. v2 had plan items with `startMins`.
  const plan = obj.plan;
  if (Array.isArray(plan) && plan.length > 0) {
    const first = plan[0];
    if (
      typeof first === 'object' &&
      first !== null &&
      'startMins' in (first as Record<string, unknown>)
    ) {
      return 2;
    }
  }
  // Empty plan with no version marker: treat as v2 (safe — empty migration
  // is a no-op except for filling in meta/settings).
  if (Array.isArray(plan)) return 2;

  return null;
}

export function runMigrations(raw: unknown): unknown {
  const version = detectVersion(raw);
  if (version === null) return raw;

  if (version === 3) return raw;

  if (version === 2) {
    return migrateV2ToV3(raw);
  }

  // Unknown future version (>3) — do not corrupt. Return unchanged.
  console.warn(`[migrations] unrecognized schema version: ${version}`);
  return raw;
}

export { migrateV2ToV3 };
import type { AppState, PlanItem, RealityEntry } from '../domain/types';
import { validatePlan, validateRealityEntry } from '../domain/validation';
import { formatMinutesToTime } from '../domain/time';

const STORAGE_KEY = 'timeMirrorData';

export const DEFAULT_STATE: AppState = {
  date: '',
  plan: [],
  reality: [],
  completions: {},
  settings: {},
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
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    console.warn('[localStorage] setItem failed', err);
  }
}

export function migrateRealityEntry(e: unknown): unknown {
  if (typeof e !== 'object' || e === null) return e;
  const entry = { ...(e as Record<string, unknown>) };

  // Derive endMins if missing.
  if (
    typeof entry.endMins !== 'number' &&
    typeof entry.startMins === 'number' &&
    typeof entry.durationMins === 'number'
  ) {
    entry.endMins = entry.startMins + entry.durationMins;
  }

  // Derive endTime if missing.
  if (typeof entry.endTime !== 'string' && typeof entry.endMins === 'number') {
    entry.endTime = formatMinutesToTime(entry.endMins);
  }

  // Derive subcat if missing.
  if (typeof entry.subcat !== 'string' && typeof entry.type === 'string') {
    entry.subcat = entry.type;
  }

  // Map legacy type values to current ones.
  if (
    typeof entry.type === 'string' &&
    Object.prototype.hasOwnProperty.call(LEGACY_TYPE_MAP, entry.type)
  ) {
    entry.type = LEGACY_TYPE_MAP[entry.type];
  }

  return entry;
}

export function loadData(): AppState {
  const raw = safeGetItem(STORAGE_KEY);
  if (raw === null) return { ...DEFAULT_STATE };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    console.warn('[localStorage] JSON parse failed', err);
    return { ...DEFAULT_STATE };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return { ...DEFAULT_STATE };
  }

  const candidate = parsed as Partial<AppState>;

  // Validate plan.
  if (!validatePlan(candidate.plan)) {
    return { ...DEFAULT_STATE };
  }

  // Migrate + validate each reality entry.
  const migratedReality: RealityEntry[] = [];
  if (Array.isArray(candidate.reality)) {
    for (const rawEntry of candidate.reality) {
      const migrated = migrateRealityEntry(rawEntry);
      if (!validateRealityEntry(migrated)) {
        return { ...DEFAULT_STATE };
      }
      migratedReality.push(migrated as RealityEntry);
    }
  }

  return {
    date: typeof candidate.date === 'string' ? candidate.date : '',
    plan: candidate.plan as PlanItem[],
    reality: migratedReality,
    completions:
      typeof candidate.completions === 'object' && candidate.completions !== null
        ? (candidate.completions as AppState['completions'])
        : {},
    settings:
      typeof candidate.settings === 'object' && candidate.settings !== null
        ? (candidate.settings as AppState['settings'])
        : {},
  };
}

export function saveData(data: AppState): void {
  try {
    safeSetItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    // Belt-and-suspenders: safeSetItem already swallows; JSON.stringify can
    // throw on circular refs, so guard here too.
    console.warn('[localStorage] saveData failed', err);
  }
}
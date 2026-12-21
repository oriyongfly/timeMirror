import type { AppState, PlanBlock, RealityEntry } from '../domain/types';
import { validatePlan, validateRealityEntry } from '../domain/validation';

export interface ExportEnvelope {
  schemaVersion: number;
  exportedAt: number;
  data: AppState;
}

export interface ImportSummary {
  planCount: number;
  realityCount: number;
  dateRange: string;
}

export interface ImportResult {
  valid: boolean;
  summary?: ImportSummary;
  state?: AppState;
  error?: string;
}

const CURRENT_SCHEMA_VERSION = 3;

// ----- Import hardening ceilings -----

/** Maximum raw JSON input length, in UTF-16 code units (string.length). */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MiB

/** Maximum total persisted entity count across plan + reality + summaries + experiments. */
export const MAX_IMPORT_ENTITIES = 50_000;

/** Exactly the top-level keys an export envelope may carry. */
const EXPECTED_ENVELOPE_KEYS = ['schemaVersion', 'exportedAt', 'data'] as const;

export function exportData(state: AppState): string {
  const envelope: ExportEnvelope = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: Date.now(),
    data: state,
  };
  return JSON.stringify(envelope);
}

function computeDateRange(
  plan: PlanBlock[],
  reality: RealityEntry[]
): string {
  const keys: string[] = [];
  for (const b of plan) if (typeof b.dateKey === 'string') keys.push(b.dateKey);
  for (const e of reality) if (typeof e.dateKey === 'string') keys.push(e.dateKey);
  if (keys.length === 0) return '';
  keys.sort();
  const first = keys[0];
  const last = keys[keys.length - 1];
  return first === last ? first : `${first} to ${last}`;
}

function isEnvelopeShape(value: unknown): value is ExportEnvelope {
  if (typeof value !== 'object' || value === null) return false;
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.schemaVersion === 'number' &&
    Number.isFinite(obj.schemaVersion) &&
    typeof obj.exportedAt === 'number' &&
    typeof obj.data === 'object' &&
    obj.data !== null
  );
}

function totalEntityCount(data: Partial<AppState>): number {
  const len = (v: unknown): number => (Array.isArray(v) ? v.length : 0);
  return (
    len(data.plan) +
    len(data.reality) +
    len(data.summaries) +
    len(data.experiments)
  );
}

export function importData(
  json: string,
  currentSchemaVersion: number
): ImportResult {
  // Gate 1: raw input length ceiling — checked before any parse cost is paid.
  if (json.length > MAX_IMPORT_BYTES) {
    return {
      valid: false,
      error: `File is too large to import (${json.length} chars, limit ${MAX_IMPORT_BYTES}).`,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { valid: false, error: 'File could not be read.' };
  }

  if (!isEnvelopeShape(parsed)) {
    return {
      valid: false,
      error: 'File does not look like a Time Mirror backup.',
    };
  }

  // Gate 2: exact top-level key set — any unexpected key rejects, naming it.
  const actualKeys = Object.keys(parsed);
  for (const key of actualKeys) {
    if (!(EXPECTED_ENVELOPE_KEYS as readonly string[]).includes(key)) {
      return {
        valid: false,
        error: `Backup contains an unexpected top-level key: "${key}".`,
      };
    }
  }

  // Gate 3: total persisted entity count ceiling.
  const dataForCount = parsed.data as Partial<AppState>;
  const entityCount = totalEntityCount(dataForCount);
  if (entityCount > MAX_IMPORT_ENTITIES) {
    return {
      valid: false,
      error: `Backup contains too many entries (${entityCount}, limit ${MAX_IMPORT_ENTITIES}).`,
    };
  }

  // ----- Existing logic unchanged below this line -----

  if (parsed.schemaVersion > currentSchemaVersion) {
    return {
      valid: false,
      error: 'File is from a newer version of the app. Please update.',
    };
  }

  const data = parsed.data as Partial<AppState>;

  if (!validatePlan(data.plan)) {
    return { valid: false, error: 'Backup contains invalid plan data.' };
  }

  const reality: RealityEntry[] = [];
  if (Array.isArray(data.reality)) {
    for (const entry of data.reality) {
      if (!validateRealityEntry(entry)) {
        return { valid: false, error: 'Backup contains invalid reality data.' };
      }
      reality.push(entry as RealityEntry);
    }
  }

  const activeExperiment =
    typeof data.activeExperiment === 'object' &&
    data.activeExperiment !== null &&
    typeof (data.activeExperiment as { startedAt?: unknown }).startedAt === 'number'
      ? (data.activeExperiment as AppState['activeExperiment'])
      : null;

  const experiments = Array.isArray(data.experiments) ? data.experiments : [];

  const selectedDateKey: string =
    typeof data.selectedDateKey === 'string'
      ? data.selectedDateKey
      : new Date().toISOString().slice(0, 10);

  const editOverride: boolean =
    typeof data.editOverride === 'boolean' ? data.editOverride : false;

  const state: AppState = {
    plan: data.plan as PlanBlock[],
    reality,
    completions: Array.isArray(data.completions) ? data.completions : [],
    templates: Array.isArray(data.templates) ? data.templates : [],
    days: Array.isArray(data.days) ? data.days : [],
    summaries: Array.isArray(data.summaries) ? data.summaries : [],
    settings:
      typeof data.settings === 'object' && data.settings !== null
        ? data.settings
        : { timeFormat: '12h', dayStartHour: 8, theme: 'system' },
    meta:
      typeof data.meta === 'object' && data.meta !== null
        ? data.meta
        : { version: CURRENT_SCHEMA_VERSION, createdAt: Date.now(), lastMigratedAt: Date.now() },
    currentView:
      typeof data.currentView === 'string' ? data.currentView : 'morning',
    activeTimer: null,
    activeExperiment,
    experiments,
    selectedDateKey,
    editOverride,
  };

  return {
    valid: true,
    summary: {
      planCount: state.plan.length,
      realityCount: state.reality.length,
      dateRange: computeDateRange(state.plan, state.reality),
    },
    state,
  };
}
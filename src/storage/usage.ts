// src/storage/usage.ts
import type { AppState } from '../domain/types';

export interface StorageUsage {
  planBlocks: number;
  realityEntries: number;
  completions: number;
  summaries: number;
  templates: number;
  experiments: number;
  approximateBytes: number;
}

/**
 * Counts the persisted collections and approximates the serialized size by
 * measuring the JSON string length of the document shape the storage layer
 * writes. Pure; safe at render time.
 */
export function computeStorageUsage(state: AppState): StorageUsage {
  const document = {
    plan: state.plan,
    reality: state.reality,
    completions: state.completions,
    templates: state.templates,
    days: state.days,
    summaries: state.summaries,
    experiments: state.experiments,
    settings: state.settings,
    meta: state.meta,
  };

  const approximateBytes = JSON.stringify(document).length;

  return {
    planBlocks: state.plan.length,
    realityEntries: state.reality.length,
    completions: state.completions.length,
    summaries: state.summaries.length,
    templates: state.templates.length,
    experiments: state.experiments.length,
    approximateBytes,
  };
}
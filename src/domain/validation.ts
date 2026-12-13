import type { PlanItem, RealityEntry } from './types';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPlanItem(value: unknown): value is PlanItem {
  if (!isPlainObject(value)) return false;
  return (
    typeof value.time === 'string' &&
    typeof value.label === 'string' &&
    isPositiveNumber(value.durationMins) &&
    isFiniteNumber(value.startMins)
  );
}

export function validatePlan(p: unknown): boolean {
  if (!Array.isArray(p)) return false;
  return p.every(isPlanItem);
}

export function validateRealityEntry(e: unknown): boolean {
  if (!isPlainObject(e)) return false;
  return (
    typeof e.text === 'string' &&
    typeof e.startTime === 'string' &&
    typeof e.endTime === 'string' &&
    isFiniteNumber(e.startMins) &&
    isFiniteNumber(e.endMins) &&
    (e.endMins as number) > (e.startMins as number) &&
    isPositiveNumber(e.durationMins) &&
    typeof e.type === 'string' &&
    typeof e.planned === 'boolean' &&
    typeof e.subcat === 'string'
  );
}

// Type re-exports so the storage layer can narrow cleanly.
export type { RealityEntry };
import type { PlanBlock, RealityEntry, Priority, EntrySource } from './types';

const VALID_PRIORITIES: Priority[] = ['must-do', 'should-do', 'nice-to-have'];
const VALID_SOURCES: EntrySource[] = ['manual', 'timer'];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPriority(value: unknown): value is Priority {
  return typeof value === 'string' && (VALID_PRIORITIES as string[]).includes(value);
}

function isSource(value: unknown): value is EntrySource {
  return typeof value === 'string' && (VALID_SOURCES as string[]).includes(value);
}

function isPlanBlock(value: unknown): value is PlanBlock {
  if (!isPlainObject(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.dateKey === 'string' &&
    isFiniteNumber(value.startTimestamp) &&
    isPositiveNumber(value.durationMins) &&
    typeof value.label === 'string' &&
    typeof value.category === 'string' &&
    isPriority(value.priority) &&
    typeof value.mustDo === 'boolean'
  );
}

export function validatePlan(p: unknown): boolean {
  if (!Array.isArray(p)) return false;
  return p.every(isPlanBlock);
}

export function validateRealityEntry(e: unknown): boolean {
  if (!isPlainObject(e)) return false;
  return (
    typeof e.id === 'string' &&
    typeof e.dateKey === 'string' &&
    isFiniteNumber(e.startTimestamp) &&
    isFiniteNumber(e.endTimestamp) &&
    (e.endTimestamp as number) > (e.startTimestamp as number) &&
    typeof e.description === 'string' &&
    typeof e.planned === 'boolean' &&
    typeof e.category === 'string' &&
    isSource(e.source)
  );
}

// Type re-exports so the storage layer can narrow cleanly.
export type { RealityEntry, PlanBlock };
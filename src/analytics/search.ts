// src/analytics/search.ts
import type {
  AppState,
  PlanBlock,
  RealityEntry,
} from '../domain/types';

export interface SearchFilters {
  text?: string;
  category?: string;
  fromDateKey?: string;
  toDateKey?: string;
}

function normalizeText(raw: string | undefined): string {
  return (raw ?? '').trim().toLowerCase();
}

function normalizeCategory(raw: string | undefined): string | null {
  const trimmed = (raw ?? '').trim().toLowerCase();
  if (trimmed === '' || trimmed === 'any') return null;
  return trimmed;
}

function matchesText(
  haystack: string,
  needle: string
): boolean {
  if (needle === '') return true;
  return haystack.toLowerCase().includes(needle);
}

function matchesCategory(
  category: string,
  wanted: string | null
): boolean {
  if (wanted === null) return true;
  // Compare after normalization: "Deep Work" → "deep-work" matches "deep-work".
  const normalized = category.trim().toLowerCase().replace(/\s+/g, '-');
  return normalized === wanted.replace(/\s+/g, '-');
}

function inDateRange(
  dateKey: string,
  fromKey: string | undefined,
  toKey: string | undefined
): boolean {
  if (fromKey !== undefined && fromKey !== '' && dateKey < fromKey) return false;
  if (toKey !== undefined && toKey !== '' && dateKey > toKey) return false;
  return true;
}

function byStartAsc<T extends { startTimestamp: number }>(
  a: T,
  b: T
): number {
  return a.startTimestamp - b.startTimestamp;
}

export function searchReality(
  reality: RealityEntry[],
  filters: SearchFilters
): RealityEntry[] {
  const text = normalizeText(filters.text);
  const category = normalizeCategory(filters.category);
  const fromKey = filters.fromDateKey;
  const toKey = filters.toDateKey;

  return reality
    .filter((entry) => {
      if (!matchesText(entry.description, text)) return false;
      if (!matchesCategory(entry.category, category)) return false;
      if (!inDateRange(entry.dateKey, fromKey, toKey)) return false;
      return true;
    })
    .sort(byStartAsc);
}

export function searchPlan(
  plan: PlanBlock[],
  filters: SearchFilters
): PlanBlock[] {
  const text = normalizeText(filters.text);
  const category = normalizeCategory(filters.category);
  const fromKey = filters.fromDateKey;
  const toKey = filters.toDateKey;

  return plan
    .filter((block) => {
      if (!matchesText(block.label, text)) return false;
      if (!matchesCategory(block.category, category)) return false;
      if (!inDateRange(block.dateKey, fromKey, toKey)) return false;
      return true;
    })
    .sort(byStartAsc);
}

export function searchAll(
  state: AppState,
  filters: SearchFilters
): { reality: RealityEntry[]; plan: PlanBlock[] } {
  return {
    reality: searchReality(state.reality, filters),
    plan: searchPlan(state.plan, filters),
  };
}
// src/domain/categories.ts
export const VALID_CATEGORIES: readonly string[] = [
  'sleep',
  'exercise',
  'deep-work',
  'emails',
  'lunch',
  'admin',
  'break',
  'notifications',
  'social',
  'learning',
  'planning',
  'meetings',
  'other',
] as const;

/**
 * Normalize a raw category string: lowercase, trim, collapse whitespace to
 * single hyphens, and trim leading/trailing hyphens. Does not validate —
 * call `isValidCategory` for that.
 */
export function normalizeCategory(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** True when `cat` is one of the 13 valid categories (after normalization). */
export function isValidCategory(cat: string): boolean {
  return VALID_CATEGORIES.includes(normalizeCategory(cat));
}
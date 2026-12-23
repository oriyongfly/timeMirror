// src/domain/dates.ts

/** Local-date ISO key (YYYY-MM-DD) for today. */
export function todayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Epoch-ms at UTC midnight for a YYYY-MM-DD key, or NaN if invalid. */
export function parseKey(key: string): number {
  if (!key || typeof key !== 'string') return NaN;
  const parts = key.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return NaN;
  const [y, m, d] = parts;
  return Date.UTC(y, m - 1, d);
}

/** Shift a YYYY-MM-DD key by deltaDays (positive or negative). Invalid keys return unchanged. */
export function shiftDateKey(key: string, deltaDays: number): string {
  const ms = parseKey(key);
  if (Number.isNaN(ms)) return key;
  const shifted = new Date(ms + deltaDays * 86_400_000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * True when the key is strictly before the reference day key.
 * `referenceKey` defaults to today's local key. Invalid keys return false.
 */
export function isPastKey(key: string, referenceKey?: string): boolean {
  const ms = parseKey(key);
  if (Number.isNaN(ms)) return false;
  return ms < parseKey(referenceKey ?? todayKey());
}
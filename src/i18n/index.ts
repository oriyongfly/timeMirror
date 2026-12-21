// src/i18n/index.ts

import { en } from './en';

/**
 * The catalog's shape is derived from the English catalog so every key is
 * type-checked at every t() call site. A future locale switch only changes
 * which catalog `t` reads; the call sites stay untouched.
 */
export type Messages = typeof en;

let activeCatalog: Messages = en;

/**
 * Interpolate `{placeholder}` tokens from `params`. Unresolved placeholders
 * render literally; this function never throws.
 */
export function t(
  key: keyof Messages,
  params?: Record<string, string | number>
): string {
  const template = activeCatalog[key];
  if (typeof template !== 'string') return String(key);

  if (!params) return template;

  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

/** Test seam: swap the active catalog. Production uses the single `en` catalog. */
export function setActiveCatalog(catalog: Messages): void {
  activeCatalog = catalog;
}
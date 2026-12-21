# Changelog

Delivered work by phase/milestone.

## Phase 1 — Refactor
- Split prototype into layered modules (`domain`, `storage`, `analytics`, `state`, `views`, `charts`, `ui`).
- Store/reducer/subscription model; pure reducers with uniform immutability.

## Phase 2 — v3 data model and storage layer
- Schema v3 document; migrations from v2 with backup key.
- Validation gates on load; default-state constructor; failure hooks.

## Phase 3 — Capture loop
- Timer start/stop writing reality entries; presets; duration chips; inline validation.

## Phase 4 — Analytics engine and metrics
- Daily summary, week summary, fidelity, best/worst day, activity patterns, month grid, history search.

## Phase 5 — SVG chart suite
- Execution bars, weekly heatmap, trend line, month calendar, with hidden data-table alternatives.

## Phase 6 — Rules-based Daily Review and experiments
- Weekly review with suggested action; two-week experiments with metrics.

## Phase 7 — Telegram integration
- WebApp bridge: theme params, viewport height, back/main buttons, ready/expand ordering.

## Phase 8 — Multi-day views and history tooling
- Week view, month calendar, history search, storage usage readout, retention trim.

## Phase 9 — Security hardening
- CSP meta (strict in production), import byte/entity ceilings and top-level key gate, error banner on save failures, offline service worker with build-generated manifest, two-step delete-all with key wipe.

## Phase 10 — i18n and documentation
- Flat dot-namespaced catalog, `t()` with `{placeholder}` interpolation, user text kept out of the catalog and on `textContent`.
- README, CHANGELOG, Help section, release-gate checklist.

## Current schema version
- `3`
# TimeMirror

A local-only day planner: plan the day, log what actually happened, review it, and look back over history. Data is stored on-device; export is the only transfer mechanism.

## Repo layout

| Layer | Responsibility |
|---|---|
| `src/domain/` | Types, validation, date/time helpers, default templates, categories |
| `src/storage/` | localStorage adapter, migrations, backup export/import, CSV serializers, usage readout |
| `src/analytics/` | Daily summary, week summary, patterns, month grid, search — pure functions |
| `src/state/` | Store, reducer, actions, subscriptions |
| `src/views/` | Morning, Capture, Night, Week, Admin, Help |
| `src/charts/` | SVG charts: execution bars, weekly heatmap, trend line, month calendar |
| `src/ui/` | Toast, date bar, error banner |
| `src/telegram/` | Telegram WebApp bridge (theme, viewport, back/main buttons) |
| `src/i18n/` | Message catalog and `t()` interpolation |

## Commands

- `npm run dev` — local dev server
- `npm run build` — typecheck and production build
- `npm run test` — test suite
- `npm run lint` — lint source and tests
- `npm run format` — format source and tests
- `npm run audit` — dependency security audit (fails on high/critical)

Release order: **build, test, lint, audit**.

## Docs

- `docs/DATA_MODEL.md` — persisted document shape and schema version
- `docs/METRICS.md` — metric definitions
- `docs/adr/` — architecture decision records
- `AI_PROTOCOL.md` — the working protocol for AI-assisted changes
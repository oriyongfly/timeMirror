# ADR 0005 — Chart Rendering

**Status:** Accepted

## Context

The app needs a small set of charts: bar charts (category breakdown, hourly
productivity), a waterfall (plan vs reality, interruption cost), a Gantt-style
timeline (plan blocks and reality entries), and a flow-chain diagram (activity
transitions). These are rendered inside the existing DOM-construction views
(`src/views/*`) that already build elements via `document.createElement` and
append them to a container.

The question is how to render these charts: a charting library, a canvas
renderer, or hand-built SVG.

## Decision

Render charts as **plain SVG built via DOM construction** — no charting
library. Each chart function receives a container element and a data array,
creates SVG elements with `document.createElementNS`, and appends them to the
container.

- **Tooltips** are plain `<title>` elements on SVG shapes, which the browser
  renders as native tooltips and which screen readers expose.
- **Responsive sizing** uses a `viewBox` with `preserveAspectRatio`, so the
  chart scales to its container without a resize observer.
- The Canvas stubs under `src/charts/` are replaced with SVG implementations
  one at a time, each behind the same typed function signature.

## Rationale

- **Simple shapes.** Every chart the app needs is a bar, a rectangle, a line,
  or a labelled group. SVG expresses these directly; a library would add an
  abstraction layer over primitives we already know how to emit.
- **Native accessibility.** SVG elements carry `<title>` and `role`/`aria-*`
  attributes that assistive technology reads without extra work. Canvas
  renders pixels with no accessible tree.
- **Zero bundle weight.** No charting library ships to the client. The app's
  bundle stays small, which matters for a Telegram Mini App loaded over mobile
  networks.
- **Consistency.** The views already construct DOM by hand. Building SVG the
  same way keeps one mental model across the codebase and avoids introducing a
  second rendering paradigm.
- **Full control.** Styling comes from the same CSS variables and theme
  tokens the rest of the app uses (`--tg-*`, body theme classes), so charts
  follow the Telegram theme automatically.

## Consequences

- Chart code is more verbose than the equivalent library call. Each chart
  function is a few dozen lines of element creation and attribute setting.
- The charts are fully controlled: no library upgrade churn, no opaque
  internal behavior, no version-pinning risk.
- Adding a charting library later is a **drop-in replacement**: the chart
  functions are isolated behind typed interfaces (`(container, data) => void`),
  so swapping the implementation does not touch the views or the analytics
  layer.
- Testing is straightforward: the SVG output is a DOM tree that can be
  inspected with the same queries used elsewhere in the test suite.
- The Canvas stubs in `src/charts/` are migrated to SVG one at a time; until
  then the stub signatures remain the contract.

## Alternatives rejected

- **D3** — powerful, but large bundle size and a steep API surface for charts
  this simple. Its data-join model is more than the bar/timeline shapes need.
- **uPlot** — fast and small, but time-series only; it cannot render the
  category bar chart, waterfall, or flow chains.
- **Canvas** — fast for dense data, but no accessibility tree, no native
  tooltips, and no CSS-variable theming without manual redraw on theme change.
  The app's data volumes are small enough that SVG's cost is negligible.
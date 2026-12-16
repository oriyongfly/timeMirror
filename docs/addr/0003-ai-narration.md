# ADR 0003: AI Narration is Opt-In and Deferred

## Status

Accepted

## Context

The verdict shown on the Night view is currently produced by a set of
deterministic, rule-based templates (`generateVerdict` in
`src/analytics/verdict.ts`). It reads `NightData` — a pure numeric summary of
the day — and produces four plain-string lines:

- `plannedLine` — planned vs tracked minutes, planned percentage
- `timeSinkLine` — biggest unplanned category
- `productiveHourLine` — the hour with the most planned minutes
- `distractionLine` — total distraction cost in minutes

These lines are stable, testable, and require no network access. They are a
core part of the app's value: users get an honest summary of their day without
sending any data anywhere.

There is obvious appeal in layering AI-generated narration on top of these
numbers — warmer tone, more context-aware phrasing, more natural language.
But it introduces cost, latency, privacy concerns, and an external dependency
that can fail. Doing this too early would compromise the project's ability to
ship a reliable, offline-first, zero-cost core product.

## Decision

**The deterministic rule-based verdict ships first. It remains the default and
the fallback forever.**

AI narration is:

- **Deferred to Phase 7.** No AI calls appear in any phase before Phase 7.
- **Opt-in.** Users must explicitly enable it in settings; the default is
  deterministic narration.
- **Aggregate-only.** When enabled, the AI receives only the numeric fields
  from `NightData` (`totalPlannedMins`, `plannedPercent`, `biggestTimeSink`,
  `unplannedMins`, `mostProductiveHour`, `topCategory`, `distractionCost`).
  It **never** receives raw `text` fields, subcat labels, or any other
  user-authored string. No activity descriptions leave the device.
- **Never a dependency.** If the AI call fails, times out, or is disabled,
  the deterministic verdict renders exactly as today. The Night view must
  never be empty because narration is unavailable.

## Consequences

### Phase 1–6

No AI-related code. `generateVerdict` in `src/analytics/verdict.ts` is the
only narration path. Tests for it are characterization tests on the
deterministic templates — no mocking of network calls is needed because there
are none.

### Phase 7 (when implemented)

- A new module, e.g. `src/analytics/aiNarration.ts`, wraps the AI call. Its
  only input is a `NightData` object; its only output is a
  `Partial<VerdictResult>` that *may* overlay the deterministic result.
- Settings gains `aiNarration: 'off' | 'on'`, defaulting to `'off'`.
- The Night view renders the deterministic verdict first, then optionally
  swaps lines in when the AI call resolves. Failure logs and leaves the
  deterministic lines in place.
- The AI response is capped at the same four-line shape as `VerdictResult` —
  no freeform paragraphs, no markdown, no code.

### Privacy boundary

Because only `NightData` is sent, the AI cannot leak what the user did.
At worst it can summarize "you spent 75 minutes unplanned, mostly on
notifications." That's the same information the deterministic verdict
already shows. No new exposure is created by enabling narration.

### Test impact

The deterministic tests (`tests/analytics/verdict.test.ts`) remain the
canonical behavior of the verdict. Phase 7 adds optional tests for the AI
wrapper using a mocked transport, but those tests are additive — they never
replace or weaken the deterministic suite.

## Alternatives considered

- **Ship AI narration as the default on day one.** Rejected: costs money per
  user, adds latency to a screen that must load instantly, and sends user
  behavior to a third party before the user has any reason to trust the app.
- **AI as a replacement for deterministic narration.** Rejected: makes the
  Night view fail whenever the network fails. The core product must work
  offline.
- **Send raw text to the AI for richer narration.** Rejected: the privacy
  cost is real and the marginal value over the deterministic verdict is
  small — the numbers are what matter, not the adjectives.
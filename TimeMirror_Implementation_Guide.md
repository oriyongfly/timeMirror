# Time Mirror: Detailed Implementation Guide

A step-by-step guide to taking Time Mirror from a single-file prototype to a production-grade Telegram Mini App. Each phase lists its goal, prerequisites, ordered steps, deliverables, and an acceptance check that tells you when to move on.

Convention: following your `AI_PROTOCOL.md`, every step below is described in plain language. Before implementing any step, run it through `/plan`, approve it, then use `/code`.

---

## 0. Starting point (what exists today)

| Area | Current state | Problem to solve |
|---|---|---|
| Structure | One `app.js` (~2,500 lines), global variables, inline `onclick` | Hard to test, extend, or secure |
| Time model | 12-hour strings ("9:15 AM") parsed by regex, stored as minutes after a hardcoded 8:00 AM | Breaks for early/late hours, 24h time, midnight, timezones |
| Scope | One day only, one `localStorage` key | No history, no weekly view |
| Plan vs reality | Compared by totals and categories | No block-by-block comparison |
| Verdict | Rule-based text called "AI Verdict" | Not tied to evidence; label is misleading |
| Admin | Edits by typing an index number | Error-prone, not usable on mobile |
| Telegram | No SDK code | Core platform goal not started |
| Privacy badge | "Local-Only / Ephemeral" while data persists | Claim does not match behavior |
| Duplication | `PLAN` and `DEFAULT_PLAN` identical; legacy entry types kept for compatibility | Dead weight and confusion |

---

## Phase 0: Decisions and project setup (Week 1)

**Goal:** make the choices that every later phase depends on, and set up the working environment.

**Steps**

1. **Choose the privacy model** and write it down in a decision record (`docs/adr/0001-privacy-model.md`). The options:
   - A. Fully on-device. Nothing leaves the phone. Simplest and strongest claim.
   - B. On-device plus optional end-to-end encrypted sync. More work, enables multiple devices.
   - C. Backend account. Most flexible, weakest privacy story.
2. **Choose the platform priority.** Recommended: Telegram Mini App first, with a normal browser mode kept working for development and as a fallback.
3. **Define the success metric.** Example: "A user logs at least 5 days a week, and the Night Review changes at least one thing in their next plan." Write it in `docs/PRODUCT.md`.
4. **Define the core user journey** in one paragraph each: Morning (plan), Day (capture), Night (review), Week (reflect).
5. **Create the repository.** Initialize version control, add the five existing files untouched in a first commit tagged `prototype-v0`. This is your rollback point.
6. **Set a branching rule:** `main` is always deployable, work happens on short-lived feature branches.
7. **Create the docs folder** with: `PRODUCT.md`, `adr/`, `ROADMAP.md` (this guide), and keep `AI_PROTOCOL.md` at the root.
8. **Write a baseline behavior list.** Open the prototype and record, in a checklist, exactly what each of the four views does today (every button, every chart). This becomes the regression checklist for the refactor.

**Deliverables:** decision records, product doc, tagged prototype commit, baseline checklist.

**Acceptance check:** you can state in one sentence who the app is for, where the data lives, and how you will know it works.

---

## Phase 1: Foundation refactor (Weeks 1–3)

**Goal:** same features, clean architecture, safety net of tests. No new user-facing features.

**Prerequisites:** Phase 0 complete.

**Steps**

1. **Introduce tooling.**
   1. Set up a Node project with Vite as the bundler.
   2. Convert to TypeScript with strict mode on.
   3. Add a linter and formatter with a shared config.
   4. Add Vitest for unit tests.
2. **Create the target folder layout:**

   ```
   src/
     domain/       types, time math, validation (no browser APIs)
     storage/      persistence adapters and migrations
     analytics/    pure metric and insight functions
     charts/       rendering code only
     views/        morning, capture, night, admin, later: week
     state/        the single store
     telegram/     SDK wrapper and fallbacks
     ui/           shared components (toast, chips, toggle, modal)
     main.ts       startup
   tests/
   ```
3. **Write characterization tests first.** Before moving any code, take the existing pure-ish functions and lock in their current outputs with fixed sample days:
   - time parsing and formatting
   - waterfall data generation
   - flow chain generation
   - Gantt data generation
   - category breakdown
   - verdict generation
   - day stats

   Record what they return today. These tests define "unchanged behavior" during the refactor.
4. **Extract the domain layer.** Move time parsing, duration math, and validation into `domain/`. Make each function take plain inputs and return plain outputs, with no reading of global state.
5. **Extract analytics.** Move waterfall, flow chains, Gantt data, category breakdown, stats, and verdict into `analytics/`. Change them to receive the plan and the reality list as arguments instead of reading globals.
6. **Build the state store.**
   1. Define one state object: plan, reality entries, completions, settings, current view.
   2. Define a fixed list of actions (add entry, update entry, delete entry, toggle completion, replace plan, and so on).
   3. Every change goes through an action, creates a new state object, and notifies subscribers.
   4. Views subscribe and re-render; they never edit state directly.
7. **Separate views from logic.** Each view module gets a render function and an event binding function. Remove every inline `onclick` and use event delegation on the view root. This also prepares a strict Content Security Policy.
8. **Clean legacy.**
   1. Delete the duplicate `PLAN` constant.
   2. Write a one-time migration that maps legacy types (`distraction`, `drift`, `break`, `work`) to current categories, then remove them from the valid types list.
   3. Remove the hidden legacy `stat-plan-count` element.
9. **Re-run the baseline checklist** from Phase 0 against the refactored app and fix differences.
10. **Add CI:** on every push run lint, type check, and tests; block merging on failure.

**Deliverables:** TypeScript app with the same features, a tested domain and analytics layer, a store, CI.

**Acceptance check:** all characterization tests pass, the baseline checklist is fully green, and no global mutable variables remain.

---

## Phase 2: Data model and storage (Weeks 3–5)

**Goal:** a durable, multi-day data model that supports linking plan to reality.

**Prerequisites:** Phase 1 complete.

**Steps**

1. **Design the entities.** Write them as a table in `docs/DATA_MODEL.md` before coding:

   | Entity | Key fields |
   |---|---|
   | Day | date key, timezone, day-start setting, notes |
   | PlanBlock | id, date key, start, duration, label, category, priority, must-do flag, estimated minutes, template origin |
   | RealityEntry | id, date key, start timestamp, end timestamp, description, planned flag, category, linked plan block id (optional), source (manual or timer) |
   | Completion | plan block id, completed flag, completed-at |
   | Template | id, name, weekday hint, list of plan block definitions |
   | Settings | time format (12h/24h), day start hour, theme, reminder times, privacy options |
   | SchemaMeta | version number, created-at, last-migrated-at |

2. **Fix the time model.**
   1. Store absolute timestamps plus a timezone, not "minutes after 8 AM".
   2. Derive display positions (chart offsets) from timestamps at render time.
   3. Add a configurable "day starts at" setting so night-shift and late-night users get correct days.
   4. Decide the rule for entries that cross midnight (recommended: split into two entries or assign to the day where they started, and document the choice).
   5. Test daylight-saving change days and timezone changes explicitly.
3. **Build the storage interface.** Define one small contract: read all for a date range, write one, delete one, bulk replace, and clear. All app code talks only to this contract.
4. **Implement adapters:**
   1. IndexedDB adapter (primary in the browser).
   2. Telegram CloudStorage or DeviceStorage adapter (used inside Telegram; check size and key limits and design around them, for example one record per day).
   3. `localStorage` adapter only as a last-resort fallback.
5. **Build migrations.**
   1. Keep a numbered list of migration steps, each one upgrading from version N to N+1.
   2. Write the first migration to convert the prototype's `timeMirrorData` key (version 2) into the new model, including assigning ids and converting minute offsets to timestamps using today's date.
   3. Take an automatic backup copy before running any migration, and restore it if a step fails.
6. **Build backup and restore.**
   1. Export produces a versioned file download containing everything.
   2. Import validates the file against the schema, shows a summary ("42 entries across 6 days"), and asks whether to merge or replace.
   3. Reject files from a newer schema version with a clear message.
7. **Add integrity checks.** A function that scans for overlapping entries, negative or zero durations, entries pointing to missing plan blocks, and duplicate ids, and reports them. Offer repair actions.
8. **Handle storage failure.** Detect quota errors and private-mode restrictions, tell the user plainly, and keep working in memory with a visible warning.

**Deliverables:** documented data model, adapters, migrations, import/export, integrity checker.

**Acceptance check:** a prototype-era saved day migrates correctly; killing the app mid-write never corrupts data; export then import on a clean install reproduces identical data.

---

## Phase 3: Plan engine (Weeks 5–7)

**Goal:** planning that takes seconds, not index numbers.

**Prerequisites:** Phase 2 data model.

**Steps**

1. **Build the timeline editor** (replaces the admin plan forms):
   1. Show the day as a vertical or horizontal scale.
   2. Tap-and-drag on empty space creates a block; drag edges to resize; drag the body to move.
   3. Snap to a configurable grid (5, 10, or 15 minutes).
   4. Tapping a block opens a small sheet to edit label, category, priority, estimate, and must-do flag.
2. **Conflict handling.** When blocks overlap, highlight both and offer: shorten, move after, or allow overlap with a warning. Flag blocks that leave no buffer.
3. **Templates.**
   1. Save any day's plan as a named template.
   2. Apply a template to a date or to a weekday.
   3. Allow recurring blocks ("every weekday 8:00 Exercise") with an "exceptions" list.
   4. Provide a few built-in starter templates so a new user is never facing a blank day.
4. **"Plan tomorrow" flow.** At the end of the Night Review, offer a guided step: show tomorrow's template, show the one insight worth acting on, and let the user adjust blocks. This links review to the next morning.
5. **Capacity check.** Warn when planned time exceeds available waking hours, or when more than a configurable share of the day is must-do.
6. **Estimates.** Prompt for an estimate on creating a block (optional, defaults to the block length). Store it for the later accuracy analysis.
7. **Morning view upgrade.**
   1. Show the day's blocks with check-off as now.
   2. Show the "current" and "next" block prominently.
   3. Link the check-off to reality: checking a block can offer to create the matching reality entry.

**Deliverables:** timeline editor, templates and recurrence, plan-tomorrow flow.

**Acceptance check:** a new user can build a realistic day in under two minutes on a phone; no step requires typing a number index.

---

## Phase 4: Capture experience (Weeks 6–8)

**Goal:** logging should cost almost no effort, because logging effort decides whether the data exists.

**Prerequisites:** Phase 2; can overlap Phase 3.

**Steps**

1. **Live timer mode.**
   1. A prominent Start control with a quick activity picker (recent and favorite activities first).
   2. Running entry visible at the top of every view with elapsed time.
   3. Stop writes the entry with exact timestamps.
   4. Starting a new activity while one is running offers to stop the previous one at the same instant (no gap, no overlap).
2. **Retroactive logging** for things you forgot:
   1. Replace typed time fields with native time pickers.
   2. Presets: "now", "5 minutes ago", "start where the last entry ended".
   3. Duration shortcut chips (5, 10, 15, 30, 60).
3. **Quick-log chips.** One tap logs a recurring unplanned item ("checked notifications, 5 min"), built from the user's own history.
4. **Planned vs unplanned in context.** Offer the currently scheduled block as the default match, so planned logging is one tap.
5. **Gap detection.**
   1. Find unaccounted spans longer than a threshold (default 15 minutes) between entries during waking hours.
   2. Show them in the feed as dashed placeholders.
   3. Tapping one opens quick fill: "what happened?" with chips, or "skip, mark as unaccounted".
6. **Overlap resolution.** On saving an entry that overlaps an existing one, show both and offer: trim the new one, trim the old one, or keep both flagged.
7. **Edit and delete from the feed**, with a short-lived undo.
8. **Validation messages** in plain language (end before start, future time, over 16 hours).
9. **Reality feed polish:** group by hour, show planned and unplanned visually, show running totals.
10. **Reminders (once Phase 8 exists):** an optional gentle nudge after 90 minutes with no entry.

**Deliverables:** timer, retroactive logging, gap filling, quick-log chips.

**Acceptance check:** logging a typical interruption takes three taps or fewer; a full day of logging takes under three minutes of total effort in a pilot test.

---

## Phase 5: Analytics engine (Weeks 8–11)

**Goal:** trustworthy numbers and real pattern detection, all in pure, tested functions.

**Prerequisites:** Phases 2 and 4 data.

**Steps**

1. **Define every metric in `docs/METRICS.md`** with a formula in words, inputs, edge cases, and an example. Do this before writing code. Core set:

   | Metric | Meaning |
   |---|---|
   | Block execution | Per plan block: time actually spent on it divided by planned time, capped sensibly |
   | Plan adherence | Share of planned blocks started within a tolerance of their scheduled time |
   | Plan fidelity | Share of the day spent on planned versus unplanned activity |
   | Interruption count and cost | Number of unplanned entries and their total minutes |
   | Unaccounted time | Waking minutes covered by no entry |
   | Context switches | Number of category changes per day |
   | Longest focus run | Longest stretch of planned work with no unplanned entry |
   | Recovery time | Minutes from the end of an interruption to resuming the interrupted block |
   | Estimate ratio | Actual minutes divided by estimated minutes, per category |

2. **Implement each metric** as an independent pure function that takes entries and blocks and returns a result object, with unit tests covering empty days, single entries, overlaps, and midnight spans.
3. **Replace "overall execution %" with block-level matching.** Use the plan-block link on each entry; for unlinked entries, use a documented fallback (match by category and time overlap).
4. **Rebuild the Sequence Snitch.**
   1. Count transitions: how often activity type A is directly followed by type B.
   2. Compare each transition's frequency with what you would expect if activities were randomly ordered.
   3. Show only patterns that appear on at least three separate days, so one bad day does not create a "pattern".
   4. Report each pattern with its evidence: "After notifications, you lost an average of 18 more minutes, on 5 of 7 days."
5. **Time-of-day analysis.** Build hourly buckets across the history to find the hours when focus is highest and plans fail most.
6. **Baselines.** Compute rolling 7-day and 30-day averages for the core metrics, and express today as "above or below your own normal".
7. **Fix known issues from the prototype:**
   1. The "biggest time sink is planned or unplanned" decision currently inspects only the first entry of that category; aggregate the category instead.
   2. Make sure category names are normalized in one place, so "bad-habit" and "Bad habits" never split.
8. **Performance:** precompute daily summaries when a day is closed, store them, and compute weekly and monthly views from the summaries instead of rescanning raw entries.
9. **Snapshot tests** for a library of fixture days (a perfect day, a chaotic day, an empty day, a midnight-crossing day, a DST day).

**Deliverables:** metrics document, tested analytics module, fixture library.

**Acceptance check:** every number shown in the UI can be traced to a documented formula and a test; fixture-day outputs are stable.

---

## Phase 6: Visualization (Weeks 9–12)

**Goal:** accessible, interactive, mobile-first charts.

**Prerequisites:** Phase 5 data shapes.

**Steps**

1. **Choose the rendering approach:** SVG for the three main charts (clearer accessibility and tooltips) or a small library such as D3 or uPlot. Decide in an ADR.
2. **Rebuild the Deviation Waterfall:** scheduled total, loss bars per unplanned category (top 4 plus "other"), planned-done result; add tap-to-reveal details and a clear zero-loss state.
3. **Rebuild the Overlay Gantt:** planned and unplanned lanes, gap shading, current-time marker on the live day, pinch or scroll for long days, tap for entry details.
4. **Rebuild the Sequence Snitch** as a proper flow diagram of the validated patterns from Phase 5, with the evidence line under each.
5. **Rebuild the Category Breakdown** with planned versus unplanned split and sort controls.
6. **Add new views:**
   1. Weekly heatmap (hour of day versus day of week, colored by planned versus unplanned share).
   2. Execution trend line over 30 days with the baseline band.
   3. "Ideal day versus actual day" ghost overlay.
7. **Accessibility:** every chart gets a text summary and a data table alternative; keyboard focus works for tooltips; color is never the only signal (add patterns or labels).
8. **Responsive behavior:** one layout path that handles resize, rotation, and Telegram viewport changes; verify on small Android screens.
9. **Share card:** generate an image summary of the day or week, containing no raw activity text unless the user opts in.

**Deliverables:** four rebuilt charts, three new views, accessible alternatives, share card.

**Acceptance check:** charts are usable with one thumb on a small phone, readable in light and dark themes, and pass a basic screen reader check.

---

## Phase 7: Insight engine and verdict (Weeks 11–14)

**Goal:** turn numbers into specific, honest, actionable guidance.

**Prerequisites:** Phase 5 metrics.

**Steps**

1. **Stage 1: deterministic rules.**
   1. Build a rule library. Each rule has: a trigger condition, severity, the evidence (specific numbers and days), and one concrete suggested action.
   2. Example rule types: a block that fails repeatedly at the same time, a high-cost trigger chain, an overloaded plan, an under-estimated category, a strong hour worth protecting.
   3. Rank rules by severity and recency, show at most three per review, and always include one positive finding.
2. **Rewrite the verdict** to be built from the top-ranked rules instead of one generated paragraph. Rename it honestly: call it "Daily Review" until real AI is involved.
3. **Tone guidelines** in `docs/VOICE.md`: direct but not shaming, no moralizing, data first.
4. **Stage 2: optional AI narration** (only after the privacy decision allows it):
   1. Send only aggregated numbers and rule outputs, never raw descriptions, by default.
   2. Offer a clear opt-in that shows exactly what would be sent.
   3. Keep the deterministic version as the fallback and the default.
   4. Validate any AI text against the numbers it was given; discard it if it states something not in the input.
5. **Experiments.**
   1. Let the user choose one change to try for two weeks (for example "no notifications before 10 AM").
   2. Define the metric that will judge it.
   3. At the end, show before and after with honest uncertainty ("2 weeks is a small sample").
6. **Quality evaluation:** run the rule library against the fixture days and review the output by hand; adjust thresholds until the guidance would have been useful and not noisy.

**Deliverables:** rule library, new review output, optional narration, experiments.

**Acceptance check:** in a small test with real users, most can name one action they took because of the review.

---

## Phase 8: Telegram Mini App integration (Weeks 8–13, in parallel)

**Goal:** a first-class Telegram experience. Per your protocol, platform quirks are called out explicitly.

**Prerequisites:** Phase 1 structure (the `telegram/` module).

**Steps**

1. **Create the bot** with BotFather, set the Mini App URL, and set up separate test and production bots.
2. **Wrap the SDK** in `telegram/` with a single interface used by the rest of the app, and a no-op fallback for normal browsers.
3. **Startup sequence:** signal readiness at the right moment, request full-height expansion, and read the viewport from the SDK's live value instead of fixed heights. Handle viewport-change events (keyboard opening, orientation).
4. **Theming:** map the SDK's theme values to your CSS variables; react to theme-change events; keep your own dark theme as the default outside Telegram.
5. **Native controls:**
   1. BackButton: show it on any screen deeper than the main views and hook it to your navigation stack.
   2. MainButton: use for the primary action on the current screen (Log, Save plan, Finish review); hide it when not needed.
   3. Haptics: light feedback on logging and completion.
6. **Safe areas:** respect top and bottom insets so the header and bottom controls are not hidden.
7. **Backend (small):**
   1. A service that validates `initData` signatures on every request. Never trust client-side identity.
   2. Reject stale `initData` (check the auth date).
   3. Store only what the chosen privacy model allows (for model A, store nothing beyond reminder preferences).
8. **Bot messages:**
   1. Morning brief reminder at the user's chosen time.
   2. Evening "time for your review" nudge.
   3. Deep links that open the Mini App directly on the Day or Night view.
   4. Respect quiet hours and an easy "stop reminders" command.
9. **Sharing:** let the user send the share card to a chat through Telegram's native sharing.
10. **Real-device testing matrix:** iOS, Android (a low-end device too), Telegram desktop, Telegram web. Test: cold start, background and return, keyboard open on the capture form, theme switch, poor network.
11. **Browser mode:** keep the app fully usable without Telegram for development and for users who open the link directly.

**Deliverables:** working Mini App, validated identity, reminders, deep links.

**Acceptance check:** the app behaves identically on all matrix devices; no blank screen on any platform; unauthorized requests are rejected.

---

## Phase 9: Multi-day and long-term features (Weeks 13–16)

**Goal:** the product becomes more valuable the longer it is used.

**Prerequisites:** Phases 2, 5, 6.

**Steps**

1. **Date navigation:** swipe or pick a date; past days open read-only with an explicit "edit" action; backfill missing days.
2. **Week view:** per-day execution bars, total planned versus unplanned, best and worst day, the week's top three patterns.
3. **Month view:** calendar heat view and trend lines.
4. **Weekly review flow** (a guided five-minute ritual): look at the week, pick one thing to change, set next week's template.
5. **Goals:** weekly targets per category (for example "8 hours of deep work"), with progress shown on the Morning view.
6. **Streaks:** reward logging consistency (days with a review completed), not perfection; allow a "rest day" that does not break the streak.
7. **Search and filter** history by text, category, and date range.
8. **CSV export** for spreadsheet analysis alongside the full JSON backup.
9. **Data lifecycle options:** archive or delete data older than a chosen period; show how much storage is used.

**Deliverables:** history, week and month views, weekly review, goals, streaks, export.

**Acceptance check:** a user with 30 days of data sees useful trends and the app stays fast.

---

## Phase 10: Security, privacy, and reliability (continuous; hard gate before launch)

**Goal:** make every claim the app makes true and every input safe.

**Steps**

1. **XSS audit.** List every place user text (activity names, template names, imported data) reaches the page. Render it as plain text, never as HTML. The verdict currently builds HTML strings, so rebuild it from safe parts.
2. **Content Security Policy:** disallow inline scripts and unknown origins; this relies on the Phase 1 removal of inline handlers.
3. **Dependency hygiene:** minimal dependencies, lockfile committed, automated vulnerability checks in CI, no third-party scripts at runtime.
4. **Import hardening:** size limits, schema validation, and rejection of unexpected fields.
5. **Encryption at rest (optional):** a user-set passphrase that encrypts stored data; document what happens if the passphrase is lost (data is unrecoverable, by design).
6. **Truthful privacy copy.** Replace "Local-Only | Ephemeral" with wording that matches reality, for example "Stored on your device" (adjust per the Phase 0 decision and per any backend use). Write a short plain-language privacy statement inside the app.
7. **Deletion:** one clear "delete all my data" action that also removes any server-side items such as reminder preferences.
8. **Offline support:** a service worker that caches the app shell so logging works with no connection; queue any server calls and retry.
9. **Error handling:** a visible, friendly error state for every failure (storage, parsing, network); no silent failures; privacy-safe error reports that never include activity text.
10. **Backups and recovery drills:** test restoring from a backup on a fresh device at least once per release.

**Acceptance check:** a written checklist of every claim in the UI, each verified against actual behavior.

---

## Phase 11: Quality, accessibility, and release (Weeks 16–18)

**Goal:** a stable launch.

**Steps**

1. **Test pyramid:**
   - Unit: domain and analytics (already built).
   - Integration: storage adapters and migrations, including upgrade from every prior schema version.
   - End-to-end (Playwright): the full morning to day to night loop, import/export, and a multi-day scenario.
2. **Accessibility audit:** contrast ratios, focus order, labels on all controls, reduced-motion support, text scaling at 200 percent.
3. **Performance budgets:** set targets for first load and interaction time on a low-end Android phone; measure; fix what exceeds the budget. Test with a year of synthetic data.
4. **Internationalization:** move every string into message files, support 12/24-hour display, locale date formats, and right-to-left layout; start with two languages to prove the system.
5. **Documentation:** a README for developers, a short help section in the app, and a changelog.
6. **Release pipeline:** automated build, versioned deploys, a staging environment connected to the test bot, and a one-step rollback.
7. **Closed beta:** 10 to 20 users for two weeks. Collect feedback through an in-app link, not analytics on their content.
8. **Measure against the Phase 0 success metric.** Decide go or no-go from evidence.
9. **Launch** gradually (10 percent, 50 percent, 100 percent of the audience), watching error rates at each step.
10. **After launch:** a regular cadence of one improvement release per two weeks, driven by the metric.

**Acceptance check:** all tests pass in CI, the audit checklists are closed, and beta users hit the success metric.

---

## Milestone map

| Milestone | Phases | Outcome |
|---|---|---|
| M1: Solid core | 1–2 | Same features, clean architecture, tested, new data model |
| M2: Better daily loop | 3–4 | Timeline planning and effortless capture |
| M3: Real insight | 5–7 | Trustworthy analytics, rich charts, useful review |
| M4: Telegram-ready | 8, 10 | Mini App in beta, secure and honest |
| M5: Long-term value | 9, 11 | Weekly and monthly reviews, public launch |

Dependencies in one line: 1 → 2 → (3, 4, 5 in parallel) → (6, 7) → 9 → 11, with 8 and 10 running alongside from Phase 1 onward.

---

## Risk register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Users stop logging because it is tedious | High | Fatal | Phase 4 timer, quick-log chips, gap fill; measure logging effort in beta |
| Time and timezone bugs corrupt analytics | Medium | High | Timestamps plus timezone, fixture days for DST and midnight, tests |
| Telegram behavior differs across devices | High | Medium | Early real-device testing, SDK wrapper, browser fallback |
| Privacy claim does not match behavior | Medium | High | Phase 0 decision, Phase 10 claim checklist |
| Insights feel generic or wrong | Medium | High | Evidence on every statement, minimum-days rule, fixture review |
| Scope creep | High | Medium | Strict phase gates; features not in this guide go to a backlog file |
| Data loss during migration | Low | High | Automatic backup before migrate, restore path, migration tests |

---

## Definition of done (for every step in this guide)

1. The step was planned with `/plan` and approved before coding.
2. It has tests (or, for UI, a checklist entry) and they pass in CI.
3. It works in Telegram on iOS and Android and in a plain browser.
4. It does not break the baseline checklist from Phase 0.
5. Any user-visible claim it makes is verified as true.
6. The relevant document (`DATA_MODEL.md`, `METRICS.md`, an ADR) is updated.

---

## Open decisions to resolve before Phase 2

1. Privacy model: on-device only, on-device with encrypted sync, or backend account.
2. Midnight rule: split entries at midnight, or assign to the starting day.
3. AI narration: ship deterministic-only first, or include the opt-in narration at launch.
4. Languages for launch.
5. Whether goals and streaks are in the first public release or follow it.

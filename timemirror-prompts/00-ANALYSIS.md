# TimeMirror: analysis before applying your prompts

**Answer: yes, other parts of the setup must change first.** Your five prompts depend on shared code that does not exist, contradict each other in places, and sit on top of existing bugs.

## How the scripts connect

```
index.html (nav buttons, view sections, CSP)
  -> src/main.ts (creates store, binds views, switches screens, builds summaries)
       -> state/store.ts  (actions -> reducer -> save -> re-render)
            -> storage/localStorage.ts (load, validate, migrate) , domain/types.ts
       -> views/morning, capture, night, week, admin(+help) ; ui/dateBar
            -> analytics/* (pure calculations) -> charts/* (SVG)
            -> i18n/en.ts (all text) ; telegram/index.ts
  src/style.css -> imports /style.css (the real theme)
  vite.config.ts -> writes src/sw-manifest.ts -> src/sw.ts (offline cache)
```

`app.js` in the root is not loaded by `index.html`. It is the old prototype; do not edit it.

Data flow: Admin writes `plan`; Capture writes `reality`; Night reads both; `main.ts` writes `summaries` only when you leave Night by the nav bar; Week reads summaries.

## Baseline today (run on a copy of your project)
- Type check and Vite build pass.
- Tests: 496 pass, 2 fail (`app.*` text keys unused; a text check flags `night.ts:73`).
- Lint: 4 errors (unused variables in `rules.ts`, `localStorage.ts`, `memory.ts`, `validation.test.ts`).

## Blockers: your prompts fail without these
1. **Screen switching.** The function that shows a screen is private to `main.ts`. A view can only dispatch `SetView`, which renders into a hidden section. Every "go to ..." button in your prompts needs a `main.ts` change. History search in Week already has this bug (read from code).
2. **The 24-hour plan can never be completed by hand.** Admin puts 00:00-07:59 on the selected calendar date, which is before the 08:00 day start. The Admin prompt would reject those times, so Morning would stay locked.
3. **No overnight entries.** Capture rejects end <= start, so 22:00-06:00 sleep cannot be logged.
4. **Admin form has no category.** Every hand-added block is `other`, so category matching on Night is meaningless. There is also no `sleep` category, and no screen to change the day start hour.
5. **Scores would be erased.** Leaving Night rebuilds the whole summary and drops `performanceScore` (reproduced).
6. **Night prompt says save the score during render.** A dispatch re-renders immediately, inside the render in progress.
7. **Night prompt asks for a new `charts/trendLine.ts`.** That file already exists and Week uses it.
8. **Capture edit is delete + add.** It builds a new object, so a saved "why" reason would be lost on edit.

## Conflicts between your prompts
| Topic | Conflict | Resolution used here |
|---|---|---|
| Day | Admin: 24h from sleep start. Night: UTC calendar hours 0-23 | One window: day start hour to the same hour next day |
| Night "covered hour" | "Starts in the hour" and "covers the hour" disagree | Hour counts only when fully covered |
| MUST entries | Capture says Night ignores them; Night prompt never mentions MUST | Excluded from unplanned penalties and reasons |
| Checkboxes | Admin says they live on Morning; Morning removes them | Removed |
| `plannedBlockId` | Duplicates existing `linkedPlanBlockId` | Reuse `linkedPlanBlockId` |
| Adherence | Three different formulas | One shared function |
| `radialGauge`, `planCompleteness` | Each prompt expects another to create them | Created once, early |
| "completeness" | Means plan coverage in one place, capture coverage in another | `planCoverage` and `captureCompleteness` |

## Existing bugs that affect the new screens
- **Import does nothing** and the Trim button is never disabled: listeners are attached before the elements exist (reproduced).
- **Applying a template in Admin deletes every other day's plan** (reproduced). Back up before using it.
- **Gantt times are offset by 8 hours**: data counts from 08:00, the chart from midnight (reproduced).
- **Telegram "Log" button stacks a handler on each re-render** (reproduced with a stub).
- **"Now" and "5 min ago" use UTC**, while typed times are your wall clock. At UTC+3 they fill a time 3 hours early.
- **"Plan was overloaded" will always fire** once you plan 24 hours (it triggers above 480 minutes).
- **Chart classes have no CSS** (`gantt-planned`, `bar-planned`, etc.), so they draw in default black.
- **Offline cache is one build behind.** `sw.js` lists the previous build's files (reproduced), so installed users may keep seeing the old UI after you deploy.

## Choices I made for you (change before running if you disagree)
- Day starts at `settings.dayStartHour` (default 8, editable in Admin). This differs from your "sleep start" wording; set it to your bedtime if you want that.
- "Executed as planned" means at least 80% of the block is covered by the same category.
- Night only unlocks at 100% capture, so `captureCompleteness` is always 1 there and gives a free 25 points. I kept your formula; consider reweighting.
- The streak contradicts ADR 0004 ("no streaks at launch"). The docs prompt records a new decision.
- Old entries logged before the day start hour fall outside the new window. No data migration is included.
- Week keeps its current "plan fidelity" metric, so it can differ from Night's adherence.

## Files that do not need changes
`week.ts` (fixed through `main.ts`), `storage/localStorage.ts`, `backup.ts`, `memory.ts` (optional new fields survive save and load; lint fixes only), `domain/validation.ts`, `ui/toast.ts`, `ui/banner.ts`, `package.json`, the CSP in `index.html`.

## Run order
Run prompts 02 to 22 one at a time, in number order. Paste `01-shared-rules.txt` above each one, and attach your original prompt where a file says "apply my original ...". Attach the project files it names and the files they import. After each: `npm run build && npm run test`, then commit.

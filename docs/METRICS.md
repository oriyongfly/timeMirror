# Metrics

This document defines every metric computed by Day Planner. Each section gives the metric's name, a one-line meaning, the formula in plain words, its inputs, its output type, edge cases, and a worked example using the `SAMPLE_DAY` values.

## SAMPLE_DAY reference values

Used in the worked examples throughout this document:

- **Planned minutes:** 300 (sum of `PlanBlock.durationMins`)
- **Reality minutes:** 300 (sum of all `RealityEntry` durations)
- **Planned reality minutes:** 270 (entries with `planned: true`)
- **Unplanned reality minutes:** 90 (entries with `planned: false`, including breaks)
- **Planned blocks:** 5
- **Reality entries:** 8
- **Day start:** 07:00 (`dayStartHour = 7`)
- **Day end:** 22:00 (default `dayEndHour = 22`)

> All metrics below are computed from absolute timestamps (`startTimestamp`, `endTimestamp`) and never from string parsing, so midnight-crossing and DST days are handled by timestamp arithmetic.

---

## 1. Block Execution

**Meaning:** Per plan block, the share of its planned duration that was actually spent on it, as a percentage.

**Formula (plain words):** For each plan block, sum the minutes of all reality entries whose `linkedPlanBlockId` equals that block's id. Divide by the block's `durationMins`. Multiply by 100. Cap the result at 200%. If no reality entries link to the block, the value is 0%.

**Inputs:**
- `PlanBlock.id`, `PlanBlock.durationMins`
- `RealityEntry.linkedPlanBlockId`, `RealityEntry.startTimestamp`, `RealityEntry.endTimestamp`

**Output type:** `Map<string, number>` keyed by `planBlockId`, values are percentages (`0`–`200`).

**Edge cases:**
- Empty plan → empty map.
- No linked entries for a block → `0` for that block.
- Multiple entries linked to the same block → their minutes are summed before dividing.
- Linked minutes exceeding 2× planned duration → capped at `200`.
- Unknown `linkedPlanBlockId` (no matching block) → ignored.
- Midnight-crossing entries → duration computed from timestamps, not strings.

**Worked example (SAMPLE_DAY):** A block planned for 60 mins has two linked entries totalling 75 mins → `75 / 60 × 100 = 125%`. A block planned for 30 mins with no linked entries → `0%`.

**Minimum days note:** Patterns derived from this metric are only surfaced after it appears on at least 3 separate days. Single-day values are shown as raw numbers but not presented as "patterns."

---

## 2. Plan Adherence

**Meaning:** The share of plan blocks that were actually started on time.

**Formula (plain words):** For each plan block, check whether at least one reality entry linked to it (`linkedPlanBlockId` matches) has a `startTimestamp` within `ADHERENCE_TOLERANCE_MINS` (15 minutes) of the block's scheduled start. Count the blocks that pass, divide by the total number of plan blocks, multiply by 100.

**Inputs:**
- `PlanBlock.id`, `PlanBlock.startTimestamp`
- `RealityEntry.linkedPlanBlockId`, `RealityEntry.startTimestamp`
- Constant `ADHERENCE_TOLERANCE_MINS = 15`

**Output type:** `number` (percentage, `0`–`100`).

**Edge cases:**
- Empty plan → `0` (explicitly not `NaN`).
- Block with no linked entries → not adherent.
- An entry starting early (before the block start) within tolerance → counts as adherent; the check is `|entryStart − blockStart| ≤ 15` minutes.
- Multiple linked entries → only the earliest (or any one) within tolerance is needed.
- Midnight-crossing blocks → compared by timestamp arithmetic.

**Worked example (SAMPLE_DAY):** 5 plan blocks; 3 have a linked entry starting within 15 minutes of the block start → `3 / 5 × 100 = 60%`.

**Minimum days note:** Patterns derived from this metric are only surfaced after it appears on at least 3 separate days. Single-day values are shown as raw numbers but not presented as "patterns."

---

## 3. Plan Fidelity

**Meaning:** The share of reality minutes that were planned.

**Formula (plain words):** Sum the minutes of all reality entries with `planned: true`. Divide by the sum of minutes of all reality entries. Multiply by 100. This is the existing `plannedPercent` in `getDayStats`, renamed.

**Inputs:**
- `RealityEntry.planned`, `RealityEntry.startTimestamp`, `RealityEntry.endTimestamp`

**Output type:** `number` (percentage, `0`–`100`).

**Edge cases:**
- Empty reality (no entries) → `0` (explicitly not `NaN`).
- All entries planned → `100`.
- All entries unplanned → `0`.
- Break entries count toward the denominator and, if `planned: true`, toward the numerator.
- Midnight-crossing entries → duration from timestamps.

**Worked example (SAMPLE_DAY):** Planned reality minutes `270`, total reality minutes `300` → `270 / 300 × 100 = 90%`.

**Minimum days note:** Patterns derived from this metric are only surfaced after it appears on at least 3 separate days. Single-day values are shown as raw numbers but not presented as "patterns."

---

## 4. Interruption Count and Cost

**Meaning:** How many unplanned, non-break interruptions occurred, and how many minutes they consumed.

**Formula (plain words):** Filter reality entries to those with `planned: false` AND `category !== 'break'`. The count is the number of such entries. The cost is the sum of their durations in minutes.

**Inputs:**
- `RealityEntry.planned`, `RealityEntry.category`, `RealityEntry.startTimestamp`, `RealityEntry.endTimestamp`

**Output type:** `{ count: number; costMins: number }`.

**Edge cases:**
- Empty reality → `{ count: 0, costMins: 0 }`.
- All entries planned → `{ count: 0, costMins: 0 }`.
- All entries breaks → `{ count: 0, costMins: 0 }` (breaks are excluded).
- Unplanned non-break entry → counted and summed.
- Midnight-crossing entries → duration from timestamps.

**Worked example (SAMPLE_DAY):** 3 unplanned non-break entries totalling 45 mins → `{ count: 3, costMins: 45 }`. (The 90 unplanned minutes include breaks; the interruption cost excludes them.)

**Minimum days note:** Patterns derived from this metric are only surfaced after it appears on at least 3 separate days. Single-day values are shown as raw numbers but not presented as "patterns."

---

## 5. Unaccounted Time

**Meaning:** Waking minutes not covered by any reality entry.

**Formula (plain words):** Take the waking window from `dayStartHour` (default 07:00) to `dayEndHour` (default 22:00). Clip every reality entry to that window; entries extending past `dayEndHour` are truncated at that boundary. Compute the total minutes covered by the union of clipped entries. Subtract from the total waking minutes. Gaps shorter than 5 minutes are ignored (not counted as unaccounted).

**Inputs:**
- `dayStartHour` (default 7)
- `dayEndHour` (default 22)
- `RealityEntry.startTimestamp`, `RealityEntry.endTimestamp`

**Output type:** `number` (minutes, ≥ 0).

**Edge cases:**
- Empty reality → full waking window (e.g. `15 × 60 = 900` mins) minus gaps < 5 min (none) → `900`.
- Entries extending past `dayEndHour` → clipped at `dayEndHour`.
- Entries starting before `dayStartHour` → clipped at `dayStartHour`.
- Overlapping entries → union is taken, not double-counted.
- Gaps < 5 minutes → ignored (not subtracted).
- Midnight-crossing entries → clipped to the waking window by timestamp arithmetic.
- DST days → absolute timestamps make the window and coverage correct.

**Worked example (SAMPLE_DAY):** Waking window 07:00–22:00 = 900 mins. Reality entries cover 300 mins within the window. One gap is 3 minutes (ignored). Unaccounted = `900 − 300 = 600` mins (the 3-minute gap is not separately removed since it is below the 5-minute threshold).

**Minimum days note:** Patterns derived from this metric are only surfaced after it appears on at least 3 separate days. Single-day values are shown as raw numbers but not presented as "patterns."

---

## 6. Context Switches

**Meaning:** How often the category of activity changed across the day.

**Formula (plain words):** Sort reality entries by `startTimestamp`. Walk consecutive pairs. If the earlier entry is a break (`category: 'break'`), skip it and compare the entry before the break with the entry after it. Count a switch whenever the compared categories differ.

**Inputs:**
- `RealityEntry.category`, `RealityEntry.startTimestamp`

**Output type:** `number` (count, ≥ 0).

**Edge cases:**
- Empty or single-entry reality → `0`.
- All entries same category → `0`.
- All entries breaks → `0` (breaks are transparent; nothing to compare).
- Break between two different categories → counts as one switch (the categories before and after differ).
- Break between two identical categories → no switch.
- Leading or trailing break → skipped (no category before/after to compare).
- Midnight-crossing entries → sorted by timestamp, handled by arithmetic.

**Worked example (SAMPLE_DAY):** Sorted entries: `work → work → break → email → break → work → commute`. Comparing across breaks: `work → email` (switch), `email → work` (switch), `work → commute` (switch) → `3` switches.

**Minimum days note:** Patterns derived from this metric are only surfaced after it appears on at least 3 separate days. Single-day values are shown as raw numbers but not presented as "patterns."

---

## 7. Longest Focus Run

**Meaning:** The longest uninterrupted stretch of planned work.

**Formula (plain words):** Walk the reality entries in time order. Accumulate the minutes of consecutive entries that have `planned: true`. A `planned: false` entry — including a break — ends the current run. Track the maximum run length in minutes.

**Inputs:**
- `RealityEntry.planned`, `RealityEntry.startTimestamp`, `RealityEntry.endTimestamp`

**Output type:** `number` (minutes, ≥ 0).

**Edge cases:**
- Empty reality → `0`.
- All planned → total planned minutes (one run).
- All unplanned → `0`.
- A `planned: false` break entry → interrupts the run (breaks are not transparent here).
- Multiple runs → the longest is returned.
- Midnight-crossing entries → duration from timestamps.

**Worked example (SAMPLE_DAY):** Runs: 60 mins, then a break, then 90 mins, then an interruption, then 120 mins → longest = `120` mins.

**Minimum days note:** Patterns derived from this metric are only surfaced after it appears on at least 3 separate days. Single-day values are shown as raw numbers but not presented as "patterns."

---

## 8. Recovery Time

**Meaning:** Average minutes between an interruption and the resumption of planned work.

**Formula (plain words):** For each interruption (a `planned: false`, non-break entry), find the start of the next `planned: true` entry after it. Recovery time is that gap in minutes. Average across all interruptions that have a following planned entry. An interruption at end of day with no following planned entry is excluded from the average. If there are no interruptions (or none with a following planned entry), return `undefined`.

**Inputs:**
- `RealityEntry.planned`, `RealityEntry.category`, `RealityEntry.startTimestamp`, `RealityEntry.endTimestamp`

**Output type:** `number | undefined` (minutes); displayed as `"—"` when `undefined`.

**Edge cases:**
- No interruptions → `undefined`.
- Interruption with no following planned entry → excluded from the average.
- All interruptions excluded → `undefined`.
- Multiple interruptions → averaged.
- Break entries → not interruptions (excluded).
- Midnight-crossing entries → gap from timestamps.

**Worked example (SAMPLE_DAY):** Two interruptions: one recovered after 10 mins, one after 20 mins; a third at end of day with no following planned entry (excluded). Average = `(10 + 20) / 2 = 15` mins.

**Minimum days note:** Patterns derived from this metric are only surfaced after it appears on at least 3 separate days. Single-day values are shown as raw numbers but not presented as "patterns."

---

## 9. Estimate Ratio

**Meaning:** Per category, how actual minutes compare to estimated minutes.

**Formula (plain words):** For each category, sum actual reality minutes in that category. Sum `PlanBlock.estimatedMins` for plan blocks in that category. Divide actual by estimated. Only categories with at least one block that has an explicit `estimatedMins` are included. A ratio above `2.0` is flagged as a significant underestimate.

**Inputs:**
- `PlanBlock.category`, `PlanBlock.estimatedMins`
- `RealityEntry.category`, `RealityEntry.startTimestamp`, `RealityEntry.endTimestamp`

**Output type:** `Map<string, number>` keyed by category; values are ratios (actual / estimated). Threshold constant `SIGNIFICANT_UNDERESTIMATE_RATIO = 2.0`.

**Edge cases:**
- No block with explicit `estimatedMins` in a category → category omitted from the map.
- Category has estimated blocks but no actual entries → ratio `0`.
- Estimated total of `0` → division by zero; category is omitted (cannot compute a ratio).
- Multiple blocks in a category → estimated minutes summed.
- Midnight-crossing entries → duration from timestamps.

**Worked example (SAMPLE_DAY):** Category `work`: actual 180 mins, estimated 90 mins → ratio `2.0` (flagged as a significant underestimate at the `> 2.0` threshold boundary — strictly greater than 2.0, so `2.0` itself is not flagged). Category `email`: actual 30 mins, estimated 40 mins → ratio `0.75`.

**Minimum days note:** Patterns derived from this metric are only surfaced after it appears on at least 3 separate days. Single-day values are shown as raw numbers but not presented as "patterns."

---

## 10. Distraction Cost

**Meaning:** The total minutes lost to unplanned, non-break distractions — the label used in the verdict.

**Formula (plain words):** Identical to the cost in Interruption Count and Cost: sum the durations of all reality entries with `planned: false` AND `category !== 'break'`. The name differs so it is not confused with broader "unplanned minutes" (which include breaks).

**Inputs:**
- `RealityEntry.planned`, `RealityEntry.category`, `RealityEntry.startTimestamp`, `RealityEntry.endTimestamp`

**Output type:** `number` (minutes, ≥ 0).

**Edge cases:**
- Empty reality → `0`.
- All planned → `0`.
- All breaks → `0` (breaks excluded).
- Unplanned non-break entries → summed.
- Midnight-crossing entries → duration from timestamps.

**Worked example (SAMPLE_DAY):** Unplanned non-break entries total `45` mins → Distraction Cost = `45` mins. (Unplanned minutes including breaks = `90`; the difference is the break time.)

**Minimum days note:** Patterns derived from this metric are only surfaced after it appears on at least 3 separate days. Single-day values are shown as raw numbers but not presented as "patterns."

---

## 11. Hourly Productivity

**Meaning:** Planned reality minutes per clock hour of the day.

**Formula (plain words):** For each reality entry with `planned: true`, derive its clock hour from `startTimestamp`. Add its minutes to that hour's bucket. If an entry spans multiple hours, split its minutes proportionally across the hours it covers. Return a map keyed by hour-of-day (`0`–`23`).

**Inputs:**
- `RealityEntry.planned`, `RealityEntry.startTimestamp`, `RealityEntry.endTimestamp`

**Output type:** `Map<number, number>` keyed by hour (`0`–`23`); values are minutes.

**Edge cases:**
- Empty reality → empty map.
- All unplanned → empty map.
- Entry spanning multiple hours → split proportionally (e.g. a 90-min entry starting at 09:30 contributes 30 mins to hour 9 and 60 mins to hour 10).
- Entry crossing midnight → split across hour 23 and hour 0 by timestamps.
- DST days → absolute timestamps give correct hour buckets.
- Hours with no planned activity → omitted from the map (or `0` if the consumer prefers dense output; the map omits them).

**Worked example (SAMPLE_DAY):** Planned entries: 09:00–10:00 (60), 10:30–12:00 (90 → 30 to hour 10, 60 to hour 11), 14:00–15:00 (60), 16:00–17:00 (60). Map: `{ 9: 60, 10: 30, 11: 60, 14: 60, 16: 60 }`.

**Minimum days note:** Patterns derived from this metric are only surfaced after it appears on at least 3 separate days. Single-day values are shown as raw numbers but not presented as "patterns."

---

## 12. Daily Summary

**Meaning:** A composite record of all computed metrics for a single day, stored when the day is closed.

**Formula (plain words):** When a day is "closed," compute every metric above for that day and store them together under the day's `dateKey`. Used by the Phase 9 weekly/monthly views.

**Inputs:**
- `dateKey` (the day identifier)
- All inputs required by metrics 1–11

**Output type:** A record with fields:

| Field | Type |
|---|---|
| `dateKey` | `string` |
| `blockExecution` | `Map<string, number>` (planBlockId → %) |
| `planAdherence` | `number` (%) |
| `planFidelity` | `number` (%) |
| `interruptionCount` | `number` |
| `interruptionCost` | `number` (mins) |
| `unaccountedMins` | `number` (mins) |
| `contextSwitches` | `number` |
| `longestFocusRun` | `number` (mins) |
| `avgRecoveryMins` | `number \| null` (`null` when undefined) |
| `estimateRatios` | `Map<string, number>` |
| `hourlyProductivity` | `Map<number, number>` |

**Edge cases:**
- A day with empty plan and empty reality → all numeric fields `0`, maps empty, `avgRecoveryMins: null`. No `NaN` anywhere.
- `avgRecoveryMins` is stored as `null` when the metric returns `undefined`, so the record is JSON-serialisable.
- Midnight-crossing and DST days → computed correctly by timestamp arithmetic.
- Re-closing a day → overwrites the stored record for that `dateKey`.

**Worked example (SAMPLE_DAY):**

```json
{
  "dateKey": "2025-01-15",
  "blockExecution": { "b1": 125, "b2": 0, "b3": 100, "b4": 80, "b5": 60 },
  "planAdherence": 60,
  "planFidelity": 90,
  "interruptionCount": 3,
  "interruptionCost": 45,
  "unaccountedMins": 600,
  "contextSwitches": 3,
  "longestFocusRun": 120,
  "avgRecoveryMins": 15,
  "estimateRatios": { "work": 2.0, "email": 0.75 },
  "hourlyProductivity": { "9": 60, "10": 30, "11": 60, "14": 60, "16": 60 }
}
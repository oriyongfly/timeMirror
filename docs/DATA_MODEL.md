# Data Model

This document describes the persistent schema for Time Mirror. It reflects
the decisions recorded in ADRs 0002 (midnight rule), 0003 (AI narration), and
0004 (launch scope). The current schema version is **3**.

The schema is a flat set of entities stored in a single JSON document under
the key `timeMirrorData` in `localStorage`. There is no relational store, no
secondary indexes, and no server-side component. All relationships are by
`id` string. All timestamps are **absolute** (milliseconds since the Unix
epoch); all display strings are **computed at read time**.

---

## SchemaMeta

Top-level metadata attached to the root of the stored document. Used to gate
migrations and to record when the schema last changed.

| Field            | Type   | Purpose                                       |
|------------------|--------|-----------------------------------------------|
| `version`        | number | Integer schema version. Current: `3`.         |
| `createdAt`      | number | Epoch ms when the store was first initialized.|
| `lastMigratedAt` | number | Epoch ms when the last migration ran.         |

---

## Settings

User-level preferences. Singleton (one object per store). Changing any field
recomputes derived views but never mutates stored entries.

| Field                  | Type                          | Purpose                                                      |
|------------------------|-------------------------------|--------------------------------------------------------------|
| `timeFormat`           | `"12h"` \| `"24h"`            | Display format for all time strings.                         |
| `dayStartHour`         | number (0–23)                 | Hour at which a new day begins. Default `6` (see ADR 0002).  |
| `theme`                | `"light"` \| `"dark"` \| `"system"` | UI theme preference.                                   |
| `reminderMorningTime`  | string (optional)             | Local `"HH:MM"` for the morning reminder.                    |
| `reminderEveningTime`  | string (optional)             | Local `"HH:MM"` for the evening reminder.                    |
| `quietHoursStart`      | string (optional)             | Local `"HH:MM"` start of the notification quiet window.      |
| `quietHoursEnd`        | string (optional)             | Local `"HH:MM"` end of the notification quiet window.        |

---

## Day

A lightweight index entry for one calendar day. **Does not** store plan or
reality data — those carry their own `dateKey`. A `Day` record exists only
when the user has overridden a setting for that specific date (e.g., a
weekend `dayStartHour` of `8` instead of `6`).

| Field          | Type   | Purpose                                                          |
|----------------|--------|------------------------------------------------------------------|
| `dateKey`      | string | ISO date `"YYYY-MM-DD"`. Primary key.                            |
| `timezone`     | string | IANA timezone (e.g. `"Europe/London"`) in effect for the day.    |
| `dayStartHour` | number | 0–23. Overrides `Settings.dayStartHour` for this date.           |
| `notes`        | string (optional) | Freeform user note for the day.                         |

**Invariant:** `dateKey` is always the result of applying the midnight rule
(ADR 0002) to every `PlanBlock` and `RealityEntry` assigned to that day.

---

## PlanBlock

A planned block of time on a specific day. Replaces the Phase 1 `PlanItem`.

| Field            | Type    | Purpose                                                        |
|------------------|---------|----------------------------------------------------------------|
| `id`             | string  | UUID. Stable primary key.                                      |
| `dateKey`        | string  | ISO date `"YYYY-MM-DD"` for the day this block belongs to.     |
| `startTimestamp` | number  | Epoch ms. Absolute start time.                                 |
| `durationMins`   | number  | Positive integer minutes. Planned length of the block.         |
| `label`          | string  | Human-readable title.                                          |
| `category`       | string  | One of the 12 valid subcats (e.g. `"deep-work"`, `"lunch"`).   |
| `priority`       | string  | `"must-do"` \| `"should-do"` \| `"nice-to-have"`.              |
| `mustDo`         | boolean | Convenience flag — `true` iff `priority === "must-do"`.        |
| `estimatedMins`  | number (optional) | Defaults to `durationMins` when absent.              |
| `templateOrigin` | string (optional) | ID of the `Template` this block was instantiated from.|

**Invariant:** `dateKey` is derived from `startTimestamp` + `Settings.dayStartHour` (or the per-day `Day.dayStartHour` override) at write time. It is not stored redundantly on the block's `startTimestamp` — the derivation is deterministic, but `dateKey` is persisted to allow indexing without recomputation on every read.

---

## RealityEntry

A logged block of actual time. Replaces the Phase 1 `RealityEntry` (same
entity, new schema).

| Field               | Type              | Purpose                                                          |
|---------------------|-------------------|------------------------------------------------------------------|
| `id`                | string            | UUID. Stable primary key.                                        |
| `dateKey`           | string            | Assigned from `startTimestamp` using the day's `dayStartHour`.   |
| `startTimestamp`    | number            | Epoch ms. Absolute start.                                        |
| `endTimestamp`      | number            | Epoch ms. Absolute end. Must be `> startTimestamp`.              |
| `description`       | string            | What happened. Replaces Phase 1 `text`.                          |
| `planned`           | boolean           | Whether this entry fulfills a planned intent.                    |
| `category`          | string            | One of the 12 valid subcats. Replaces Phase 1 `subcat`.          |
| `linkedPlanBlockId` | string (optional) | The `PlanBlock.id` this entry fulfills, if any.                  |
| `source`            | `"manual"` \| `"timer"` | How the entry was created.                                |

**Computed fields** — derived at read time, **never stored**:

| Field        | Derivation                                  |
|--------------|---------------------------------------------|
| `durationMins` | `(endTimestamp - startTimestamp) / 60000` |
| `startTime`    | Formatted from `startTimestamp` in the display timezone per `Settings.timeFormat` |
| `endTime`      | Formatted from `endTimestamp` in the display timezone per `Settings.timeFormat`   |

> **Storing `durationMins` directly is prohibited.** It is a pure function of
> the two timestamps. Persisting it creates a redundancy that can drift out
> of sync (e.g., when an entry is edited to shorten its end time). All code
> that needs duration must compute it from the timestamps.

---

## Completion

Tracks which `PlanBlock`s the user marked done. One entry per completion
event. Changing a block from complete to incomplete deletes the entry.

| Field          | Type              | Purpose                                         |
|----------------|-------------------|-------------------------------------------------|
| `planBlockId`  | string            | The `PlanBlock.id` this completion refers to.   |
| `completed`    | boolean           | Always `true` in v3. Reserved for future undo history. |
| `completedAt`  | number (optional) | Epoch ms when the completion was recorded.      |

**Invariant:** `planBlockId` must reference an existing `PlanBlock.id`. There
is at most one `Completion` per `planBlockId`.

---

## Template

A reusable day pattern. Instantiating a template produces a set of
`PlanBlock` records for a chosen date.

| Field          | Type                        | Purpose                                                  |
|----------------|-----------------------------|----------------------------------------------------------|
| `id`           | string                      | UUID. Stable primary key.                                |
| `name`         | string                      | Human-readable template name.                            |
| `weekdayHint`  | number (0–6, optional)      | 0 = Sunday. Suggests a preferred weekday for this template. |
| `blocks`       | TemplateBlock[]             | Array of block definitions (see below).                  |

### TemplateBlock (nested in `Template.blocks`)

| Field          | Type   | Purpose                                                  |
|----------------|--------|----------------------------------------------------------|
| `offsetMins`   | number | Minutes from the day's start (i.e. from `dayStartHour`). |
| `durationMins` | number | Positive integer minutes.                                |
| `label`        | string | Human-readable title.                                    |
| `category`     | string | One of the 12 valid subcats.                             |
| `priority`     | string | `"must-do"` \| `"should-do"` \| `"nice-to-have"`.        |
| `mustDo`       | boolean | Convenience flag.                                        |
| `estimatedMins`| number (optional) | Defaults to `durationMins`.                     |

Template blocks do **not** carry `id`, `dateKey`, or `startTimestamp` — those
are generated when the template is instantiated for a specific day.

---

## Migration path: v2 → v3

The current Phase 1 schema (version 2) uses minute offsets and string times.
Version 3 replaces them with absolute epoch timestamps and UUIDs. The
migration runs once, guarded by `SchemaMeta.version`.

### Field mapping

| v2 (current)                        | v3 (target)                                    |
|-------------------------------------|------------------------------------------------|
| `PlanItem.startMins` (minutes from 8 AM) | `PlanBlock.startTimestamp` — computed as `todayAtDayStartHour + startMins * 60000` |
| `PlanItem.durationMins`             | `PlanBlock.durationMins` (unchanged)           |
| `PlanItem.label`                    | `PlanBlock.label` (unchanged)                  |
| `PlanItem.time` (display string)    | dropped — display is derived from `startTimestamp` |
| `PlanItem` (no id)                  | `PlanBlock.id` — new UUID                      |
| `PlanItem` (no dateKey)             | `PlanBlock.dateKey` = today's ISO date         |
| `RealityEntry.startMins`            | `RealityEntry.startTimestamp` — computed as `todayAtDayStartHour + startMins * 60000` |
| `RealityEntry.endMins`              | `RealityEntry.endTimestamp` — computed as `todayAtDayStartHour + endMins * 60000` |
| `RealityEntry.text`                 | `RealityEntry.description`                     |
| `RealityEntry.subcat`               | `RealityEntry.category`                        |
| `RealityEntry.startTime` / `endTime`| dropped — display is derived                   |
| `RealityEntry.durationMins`         | dropped — computed at read time                |
| `RealityEntry` (no id)              | `RealityEntry.id` — new UUID                   |
| `RealityEntry` (no dateKey)         | `RealityEntry.dateKey` = today's ISO date      |
| `RealityEntry` (no planned field)   | `RealityEntry.planned` = `type === "planned"`  |
| `RealityEntry` (no linkedPlanBlockId) | `null` — not inferable from v2 data          |
| `RealityEntry` (no source)          | `"manual"` — v2 had no timer source            |
| `completions: { [index: number]: boolean }` | `Completion[]` — one per `true` value, `planBlockId` resolved by plan order |
| `settings.view` (UI state)          | dropped — view is not persisted in v3          |

### Migration steps

1. Read the raw stored document. If `SchemaMeta.version !== 2`, exit (either
   already migrated or unknown version — log and leave data intact).
2. Set `todayAtDayStartHour` = today's date at `08:00` local time in epoch ms
   (matching the Phase 1 implicit base of 8 AM).
3. For each `PlanItem` in `plan`:
   - Generate a new UUID → `id`.
   - Compute `startTimestamp = todayAtDayStartHour + startMins * 60000`.
   - Set `dateKey` = today's ISO date.
   - Set `priority = "should-do"`, `mustDo = false`, `estimatedMins = durationMins`,
     `templateOrigin = null` (defaults — v2 had no priority concept).
   - Copy `durationMins` and `label`.
   - Map `category` from the v2 subcat if one exists, else `"other"`.
4. For each `RealityEntry`:
   - Generate a new UUID → `id`.
   - Compute `startTimestamp` and `endTimestamp` as above.
   - Set `description = text`, `category = subcat`, `planned = (type === "planned")`,
     `source = "manual"`, `linkedPlanBlockId = null`, `dateKey` = today's ISO date.
5. Convert `completions`: for each `[index, true]`, emit a `Completion` with
   `planBlockId` = the v3 plan block at the same index, `completed = true`,
   `completedAt = Date.now()`.
6. Initialize `templates: []`, `days: []`.
7. Set `SchemaMeta.version = 3`, `lastMigratedAt = Date.now()`,
   `createdAt` preserved if present, else `Date.now()`.
8. Set `Settings.dayStartHour = 8` to match the v2 implicit base, `timeFormat = "12h"`,
   `theme = "system"`, and leave the optional reminder/quiet-hours fields `null`.
9. Write the document back. If validation of the migrated document fails, do
   not overwrite — log the error and leave the v2 document intact.

### Non-migratable fields

The following v2 fields are **dropped** with no v3 equivalent:

- `PlanItem.time` and `RealityEntry.startTime` / `endTime` — display strings,
  regenerated from timestamps.
- `RealityEntry.durationMins` — computed field, never stored in v3.
- `settings.view` — UI navigation state, not persisted.

### Irreversibility

The migration is a one-way door. The v2 data is not backed up automatically.
A manual export of the raw `localStorage` value before upgrading is the
recommended safety net for users who care about preserving the pre-migration
exact bytes (they are largely reconstructible from the v3 data, but UUIDs and
epoch timestamps are not reversible).

---

## Validation rules

The storage layer validates every document before writing and after reading.
The rules below are enforced by `validatePlan`, `validateRealityEntry`, and
future validators for the new entities. A document that fails any rule is
rejected wholesale and the store falls back to `DEFAULT_STATE`.

- `SchemaMeta.version` is a positive integer.
- `Settings.dayStartHour` is an integer in `[0, 23]`.
- Every `PlanBlock.startTimestamp` is a finite integer.
- Every `RealityEntry.endTimestamp > startTimestamp`.
- Every `Completion.planBlockId` references an existing `PlanBlock.id`.
- Every `TemplateBlock` has `offsetMins >= 0` and `durationMins > 0`.
- All `category` values are members of the valid-subcat set.

---

## What this document is not

- It is not a TypeScript interface listing — that lives in
  `src/domain/types.ts` and is the source of truth for the compiler.
- It is not the storage adapter — `src/storage/localStorage.ts` owns
  read/write and the migration implementation.
- It is not a migration runbook — the step list above describes *what*
  changes; the *how* (transactional write, backup handling, rollback) is a
  Phase 2 implementation concern.
# ADR 0002: Midnight Rule — Day Assignment

## Status

Accepted

## Context

A day-tracking app needs a rule for which calendar day an entry belongs to.
The naive choice — assign by calendar date in the user's timezone — breaks for
night owls: an entry logged at 1:00 AM genuinely belongs to "yesterday" from
the user's perspective, not today. Splitting entries at midnight produces
two entries where the user experienced one continuous activity, which
distorts the waterfall, gantt, and stats analyses.

The prototype logged "days" as a single bucket keyed by a date string, with no
notion of a boundary. That worked for early use but does not survive:
- entries that span midnight (e.g., 11:30 PM → 12:30 AM)
- users whose productive day ends well after midnight
- users in different timezones seeing different day boundaries from the same
  underlying timestamps

We need a rule that is (a) unambiguous, (b) stable, (c) configurable per user,
and (d) derivable from stored data without migration when the rule changes.

## Decision

**Entries are assigned to the day they start in.**

The day boundary is determined by a configurable `dayStartHour` setting
(default `6`, i.e. 6:00 AM local time).

- An entry starting at **11:45 PM on a 6 AM day-start calendar** belongs to
  **that same calendar day**. The day-start hour defines the *cutoff*; entries
  before the next cutoff belong to the current day.
- An entry starting **after the day-start hour the following calendar
  morning** belongs to the **next day**.
- **No splitting at midnight.** A single continuous activity is one entry.

Concretely, with `dayStartHour = 6`:

| Entry start (local)   | Assigned day         |
|-----------------------|----------------------|
| 2025-03-15 05:59      | 2025-03-14           |
| 2025-03-15 06:00      | 2025-03-15           |
| 2025-03-15 23:45      | 2025-03-15           |
| 2025-03-16 01:30      | 2025-03-15           |
| 2025-03-16 06:00      | 2025-03-16           |

The assignment is computed from the entry's **absolute start timestamp** and
the user's **dayStartHour** at render time. The assigned day is **never stored
on the entry**.

## Consequences

### Phase 2 schema impact

`RealityEntry` stores:

- `startTimestamp: number` — milliseconds since Unix epoch
- `timezone: string` — IANA timezone identifier at log time (e.g.
  `"Europe/London"`)

It does **not** store a `date: string` or `assignedDay: string`. Day
assignment is derived:

```ts
function assignDay(startTimestamp: number, timezone: string, dayStartHour: number): string {
  const local = toZonedTime(startTimestamp, timezone);
  const cutoff = local.setHours(dayStartHour, 0, 0, 0);
  const assignedDate = local < cutoff
    ? subDays(local, 1)
    : local;
  return format(assignedDate, 'yyyy-MM-dd');
}
# Baseline Checklist (Post-Prototype)

Derived from analysis of the prototype. Use this list to verify nothing broke
during Phase 1. Each line is one observable behavior.

## Navigation
- [ ] Each nav button switches the view and updates the body class accordingly.

## Morning view
- [ ] Morning view renders the plan list with checkboxes.
- [ ] Checking a box adds the `.done` class to the item.
- [ ] Checking a box does **not** persist across reload (current behavior).

## Capture Zone
- [ ] Capture Zone form validates inline (no `alert()` dialogs).
- [ ] `logDeed` adds an entry to the feed.
- [ ] `logDeed` resets the form after submission.

## Night Review
- [ ] Night Review shows an empty state when `_reality` is empty.

## Charts
- [ ] All four charts render when entries exist.

## Admin panel
- [ ] Admin panel sections collapse and expand.

## CRUD
- [ ] All CRUD operations show a toast on success.

## Import / Export
- [ ] Export produces valid JSON.
- [ ] Import reads and applies JSON.

## Known broken — do not regress further, fix in Phase 1
- [ ] `deleteRealityItem` incorrectly splices `_plan` (wrong array).
- [ ] `toggleDone` does not persist (state lost on reload).

> Note: The "known broken" items are listed so they are tracked as intentional
> defects to fix in Phase 1. They must not get *worse* before then.
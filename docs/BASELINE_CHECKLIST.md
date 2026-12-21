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

---

## Release-gate checklist (closed beta)

Each entry is a verifiable pass/fail statement. Run the command gate in order;
the manual and device entries are marked pass/fail after execution.

### Command gate
- [ ] `npm run build` is green.
- [ ] `npm run test` is green.
- [ ] `npm run lint` is green.
- [ ] `npm run audit` is green (fails on high or critical advisories).

### Manual backup/restore drill
- [ ] Export a JSON backup on profile A.
- [ ] Import that backup into a clean profile B.
- [ ] Summaries and history are identical between A and B after import.

### Telegram device matrix
For each of iOS, Android (including a low-end device), desktop, and web:
- [ ] Cold start succeeds.
- [ ] Background/return mid-timer preserves the active timer.
- [ ] Keyboard open over the capture form keeps the form usable.
- [ ] Theme switch applies and persists.
- [ ] Poor-network load renders the shell from cache.

### Claim verification
- [ ] Badge reads "Stored on your device".
- [ ] Privacy note states data never leaves the device, storage is local storage, export is the only transfer mechanism, deletion is available.
- [ ] Share-card contents are free of raw activity text.
- [ ] Delete-all leaves no storage keys behind (primary and migration backup).

### i18n completeness
- [ ] Every user-visible string resolves from the catalog.
- [ ] Grepping view modules for quoted sentences finds no stray literals.
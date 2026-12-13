# ADR 0001: Privacy Model

- **Status:** Accepted
- **Date:** 2024-01-01
- **Deciders:** Project maintainers
- **Gate:** Hard gate before Phase 2

## Context

The application has to commit to a data-residency and privacy posture before
Phase 2 begins, because the choice determines which storage adapters Phase 2
must build and whether Phase 8 requires a backend at all.

Three viable options were considered:

1. **Fully on-device** — all data lives in the client (browser/device). No
   network persistence. Cross-device sync is out of scope.
2. **On-device + encrypted sync** — data is stored locally and synced to a
   remote store in end-to-end encrypted form. The server never sees plaintext.
3. **Backend account** — a conventional server-side account model where the
   backend stores user data and enforces auth/authorization.

## Decision

**Chosen: Fully on-device.**

All user data (plan, reality log, feed, charts, settings) is persisted on the
client only. No user data is transmitted to or stored on any server. The
application is usable offline and without authentication.

Telegram identity is validated via `initData` (HMAC signature check) purely to
establish *who* the user is when required by the host platform — not to store
identity or data server-side.

## Consequences

### Storage adapters (Phase 2)

Phase 2 builds **only on-device storage adapters**, e.g.:

- `localStorage` adapter (default, synchronous convenience)
- `IndexedDB` adapter (larger payloads, structured data)
- An in-memory adapter (tests / ephemeral sessions)

No network/sync adapter is required. Adapters share a common interface so a
future sync adapter *could* be added without touching call sites, but doing so
would require a new ADR.

### Phase 8 / backend scope

Because the decision is fully on-device, **Phase 8 has a minimal backend**:

- The only server-side concern is **`initData` validation** for Telegram
  identity verification.
- **No user data is stored server-side.**
- No accounts, sessions, database, or sync endpoints are needed.

This keeps Phase 8 small and avoids server-side data-protection obligations.

### Trade-offs accepted

- No cross-device sync.
- Data is lost if client storage is cleared (users must export/import JSON to
  back up — see the export/import behaviors in `docs/BASELINE_CHECKLIST.md`).
- Any future move to encrypted sync or a backend account model **requires a
  superseding ADR** and re-opens Phase 2 (new adapters) and Phase 8 (expanded
  backend) scope.

## Alternatives rejected

- **On-device + encrypted sync** — rejected for now; significantly expands
  Phase 2 (sync adapter, conflict resolution) and Phase 8 (key management,
  encrypted blob storage).
- **Backend account** — rejected; expands Phase 8 into a full auth + storage
  backend and introduces server-side data handling and compliance burden.
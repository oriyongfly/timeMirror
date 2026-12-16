# ADR 0004: Launch Scope — English Only, No Goals/Streaks

## Status

Accepted

## Context

As the project approaches its first public release, two product surface areas
are commonly requested and commonly tempting to add late:

1. **Multiple languages.** The Phase 1 codebase is built with English strings
   hardcoded directly in TSX-free DOM code and template strings (no i18n
   abstraction). Adding a second language without the abstraction is a
   sprawling, error-prone change that touches every view.
2. **Goals and streaks.** These are the classic productivity-app features,
   but they rely on multi-day data history to be meaningful. Streak
   calculations require knowing which days were "successful," which requires
   a definition of success, which requires goal configuration. Goal
   configuration without historical data to validate its design is a
   guess.

Both features have a natural home in the project's phase plan (i18n in
Phase 11, goals/streaks as the first post-launch feature). The question is
whether to pull them forward into the first public release.

## Decision

**Neither language support beyond English nor goals/streaks ship in the
first public release.**

### Languages

- The first public release ships **English only**.
- All strings remain hardcoded English in Phase 1.
- Internationalization infrastructure is built in **Phase 11**, *before*
  any second language is added. Adding a language before the abstraction
  exists means retrofitting every view twice — once to extract strings,
  once to translate them. Doing it in the right order is cheaper.
- There is no "translation PR" against hardcoded strings. The order is:
  extract → i18n framework → first non-English locale.

### Goals and streaks

- **Not in the first public release.**
- They require **multi-day data history** (delivered in Phase 9) to be
  useful. A streak count on day 1 is either "1" or "0" — not a feature.
- They ship as the **first post-launch feature**, once 30-day retention data
  exists. That data is what tells us whether users actually open the app
  daily, what a "successful day" means to them, and what goal-setting UX
  fits the flow they already have. Designing goals before that data exists
  is designing in the dark.

## Consequences

### Phase 1–10

- No string-extraction work. Views continue to use literal English strings.
- No goal/streak data model. `Settings` does not grow a `goals` field.
- The `AppState` schema remains focused on plan, reality, completions,
  settings.

### Phase 9 (multi-day history)

- The first phase that stores more than one day. This is the enabling
  infrastructure for goals/streaks, but does not itself add them.
- Retention data collection begins here, feeding the post-launch design work.

### Phase 11 (i18n)

- String extraction across all views.
- A locale-switching mechanism (likely a `locale` field in `Settings`).
- The default locale is `en`. A second locale is added *after* the
  infrastructure, not as part of it.

### Post-launch

- Goals/streaks ship as the first post-launch feature.
- The design is informed by real 30-day retention data, not guesses.

### User-facing communication

The first public release will not claim "more languages coming" or "goals
coming soon." Both are honest deferrals, not roadmap promises. Features ship
when they're ready, not when they've been announced.

## Alternatives considered

- **Ship a second language alongside English at launch.** Rejected: doubles
  the string surface area, doubles the review burden, and without i18n
  infrastructure the translation lives in code. The wrong order.
- **Ship goals/streaks at launch with placeholder design.** Rejected:
  users form habits around whatever ships first. Shipping a guessed goal UX
  means living with that guess until users churn and are re-onboarded.
  Better to ship nothing and design from data.
- **Ship goals/streaks but hide behind a feature flag.** Rejected: the data
  model work is the expensive part, not the UI. A hidden feature still
  forces the schema decision before the data exists.
---
pattern_id: 1
name: Triage Lanes
source_app: Datadog Software Catalog (Reliability view) / Sentry (issue tabs as saved queries)
complexity: 3/5
implemented_at: 2026-09-24
---

## Overview

A "needs attention" view, not a status table. The landing content is only the repos that
`needsAttention()` returns — today 23 of 57 — grouped into the four named lanes from
`shared/radar.ts`'s `LANES`, always rendered in order, even when a lane is empty. A fifth band
follows the four lanes for repos that are quietly falling out of the live cluster
(`isFallingOut()`): they read as freshly pushed but the last *real* commit says otherwise. The
other 34 repos — nothing wrong, nothing to say — sit behind one collapsed disclosure with a
visible count.

This is Datadog's move (health is a *view* whose membership rule *is* "something is wrong", so
an empty view means nothing is wrong) crossed with Sentry's (tabs are saved queries, not
severity columns). Rows are dense (28px, one line, no cards), and a repo appears in exactly one
lane — the first it matches — with any other lanes it also matches shown as small compact dots
rather than duplicating the row.

## Key Features

- **Four lanes, always rendered.** `build-red`, `waiting`, `automation-red`, `ci-blind` come
  straight from `LANES`, in `LANES` order. An empty lane renders its `emptyLabel` in muted text
  instead of disappearing — with today's data all four happen to be non-empty (6/2/2/7), so the
  empty-label branch is exercised by the code path, not by this snapshot.
- **A fifth "falling out" band**, titled `Looks maintained — isn't`, for repos matching
  `isFallingOut()` that didn't already match a lane. Today: 6 rows, each showing
  `pushed {relDays} · last real commit {relDays}` — the literal gap the whole product exists to
  surface.
- **First-match-only lanes, with compact overlap dots.** A repo can match several lanes;
  `needsAttention()` already de-dupes into the first one. This pattern re-derives *which* lane
  that was (see Implementation Notes) and shows the repo's other matches as small tone-colored
  dots with an accessible label, rather than repeating the row or silently dropping the extra
  fact. Concretely: `create-react-app-vite` is filed under **waiting** (`@NateAGeek waiting
  757d`) and carries a **falling-out** dot; `lcn-registry` is filed under **automation-red**
  (`Dependabot Updates failing 7d`) and also carries a **falling-out** dot — both are the exact
  examples RESEARCH.md §2.1 calls out by name.
- **Escalation order, not arrival order.** Rows inside every lane and inside the falling-out
  band are sorted by the shared `escalationScore`/`byEscalation` (RESEARCH.md §6.2: rank what
  got worse, not by severity or recency). In the falling-out band this visibly puts `next-play`
  (61 days of inflation) first and the four ~8–14-day cases after it.
- **Real reason text per lane**, derived, never hardcoded: `ciLabel(r)` for `build-red` and
  `ci-blind` ("1 of 9 failing: lint", "UI Tests pending 284d", "no checks configured"); a
  `@user waiting Nd` (raw day count, not `relDays`) or external-PR count for `waiting`; the
  Dependabot job name plus its own max age for `automation-red` ("Dependabot Updates failing
  92d").
- **Dense 28px rows** (`h-7`), one line per repo: CI dot, mono repo name, reason (flex,
  truncated with a title tooltip), overlap dots, `BotInflation` pill when it applies, and last
  real-commit age via `relDays`. No stars, no language column.
- **Keyboard-first**: `j`/`k` move a virtual cursor across every currently visible row (lanes →
  falling-out → quiet, only when the disclosure is open), `Enter` opens the focused repo's URL
  in a new tab, `e` toggles the quiet disclosure. A permanently visible footer hint bar shows
  all three — nothing is reachable only by a hidden key.
- **Accessible cursor.** The scroll region is `role="listbox"` with `aria-activedescendant`
  pointing at the active `role="option"` row, so the virtual (non-DOM-focus) cursor is still
  announced to assistive tech.

## Files Created

- `pattern-1-triage-lanes/components/TriageLanes.tsx` — the exported component (contract entry
  point). Owns the two real pieces of UI state (`quietOpen`, and the cursor via the hook below),
  builds the flat visible-row list and the repo-name → index map, and renders the header strip,
  four lane sections, falling-out section, quiet disclosure, and keyboard hint footer.
- `pattern-1-triage-lanes/components/Row.tsx` — `TriageRow` (lane / falling-out row) and
  `QuietRow` (quiet row), plus the small `ExtraTagDots` overlap indicator. Split out because
  both the four lanes and the falling-out band render the identical row shape.
- `pattern-1-triage-lanes/hooks/useRowCursor.ts` — the `j`/`k`/`Enter`/`e` keyboard hook. The
  one `useEffect` in the whole pattern (the window `keydown` subscription); the handler itself
  is a `useEffectEvent` so `rowCount`/`getUrl`/`onToggleQuiet` are always read fresh without
  re-subscribing `window` on every cursor move or disclosure toggle.
- `pattern-1-triage-lanes/lib/triageModel.ts` — pure, JSX-free derivation: `buildBoard()`
  partitions `needsAttention()`'s flat output back into per-lane sections (see below), and
  builds each row's reason text and overlap tags. `quietRepos()` is used verbatim.
- `pattern-1-triage-lanes/PATTERN.md` — this file.
- `pattern-1-triage-lanes/screenshots/` — created empty; the preview image is captured in a
  later phase.

## Implementation Notes

- **The lane partition is re-derived, not reimplemented.** `shared/radar.ts` exports
  `needsAttention()` as a flat, already-de-duped list but has no per-lane breakdown — this
  pattern needs one to render sections. Rather than copy `needsAttention()`'s seen-set loop,
  `homeSectionId()` calls `needsAttention()` for the authoritative membership/order and then,
  per repo, re-checks `LANES` in the same order to find its first match (falling back to the
  falling-out band if none matches). This can't drift from the shared function's actual
  behaviour, because it delegates the actual membership decision to it.
- **Verified against the live fixture, not just read.** Every reason string, extra-lane tag,
  and count in this document was produced by loading the *shipped* `triageModel.ts` through
  Vite's own `ssrLoadModule` and calling `buildBoard()` — not a hand-copied reimplementation —
  then discarded once it matched. `npx tsc --noEmit` and a direct request to each of the four
  new files through the Vite dev server (esbuild transform, HTTP 200) were also checked; see
  the task report for exact output.
- **`useEffectEvent` over a ref-workaround.** The keyboard handler needs the latest
  `rowCount`/`getUrl`/`onToggleQuiet` (which change on almost every keystroke) without
  re-registering the `window` listener each time. `useEffectEvent` (stable in React 19.2+;
  confirmed present in the installed `react@19.3.0` runtime, not just its types) is exactly
  this case from the React docs' own `ChatRoom` example, ported to a DOM listener instead of a
  socket callback.
- **No `useCallback` anywhere.** `getUrl`/`onToggleQuiet` are passed into `useRowCursor` as
  fresh closures every render; nothing needs to be memoized for the hook's dependency array,
  because there isn't one — `useEffectEvent` removes the reason `useCallback` would otherwise
  exist here.
- **Cursor clamping is derived, not effect-corrected.** When the quiet disclosure collapses
  while the cursor was on a quiet row, `cursor` is recomputed as `min(rawCursor, rowCount - 1)`
  on the next render — no `useEffect` "fixes" a stale index after the fact.
- **`scrollIntoView({ behavior: 'auto' })`, deliberately not `'smooth'`.** `trial.css`'s
  `prefers-reduced-motion` rule only neutralises CSS `animation`/`transition` durations, not the
  scroll API's own `behavior`. Using `'auto'` (instant jump) sidesteps that gap entirely instead
  of adding a `matchMedia` branch, and reads as the right feel for a vim-style jump list anyway.
- **`<Activity>` was considered and skipped** for the quiet disclosure. `Activity`'s value is
  preserving expensive or stateful subtrees across hide/show; the quiet rows are stateless
  (no inputs, nothing to lose), so plain conditional rendering is simpler and exactly as
  correct.
- **No `ts-pattern`.** It is not a dependency of this workspace, and adding one would mean
  editing the root `package.json`, which is out of scope for a single pattern trial. The one
  multi-branch dispatch (`reasonFor`, keyed on section id) is a small `if` chain instead, with a
  `ciLabel(r)` fallback so a future fifth `Lane` added upstream degrades to a sane default
  rather than rendering nothing.
- **Column width is a judgment call.** The repo-name column is a fixed `w-52` for cross-row
  alignment; the two or three longest names in this org (e.g.
  `prettier-husky-lint-staged-installer`) truncate and rely on a wrapping `title` attribute for
  the full name on hover, since `shared/primitives.tsx`'s `RepoName` doesn't set one itself and
  cannot be modified from here.

### Lane counts actually rendered (from `data/repos.enriched.json`, 57 repos)

| Section | Count | Repos |
|---|---|---|
| Build red | 6 | nsx, laststance.io, react-flow-scrollbar, Engage, next-hydration-silencer, complete |
| Someone is waiting | 2 | react-typescript-todomvc-2022, create-react-app-vite |
| Automation broken | 2 | lcn-registry, prettier-husky-lint-staged-installer |
| CI blind | 7 | mui-storybook, inkdrop-prettier-plugin, awake, use-get, tomvalid, initial-commit, swagger-node-codegen |
| Looks maintained — isn't | 6 | next-play, (private repo), utils, gitbox, sourceburg, geek-infiltration |
| **Total needing attention** | **23** | |
| Quiet (collapsed) | 34 | — |

This is the real `needsAttention()`/`quietRepos()` split on today's snapshot, not the
approximate "~13 of 57" figure in RESEARCH.md §2.4 (that figure was a hand-described union —
"CI red 6 · CI stuck 1 · unconfigured 8 · someone waiting 2 · external PR 1 · cold >180d 7" —
computed differently from the `LANES` predicates this component is required to render
verbatim). See the task report for the full discrepancy.

## Screenshot

![Preview](./screenshots/preview.png)

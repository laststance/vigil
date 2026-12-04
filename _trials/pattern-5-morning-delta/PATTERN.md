---
pattern_id: 5
name: Morning Delta
source_app: Sentry (is:escalating) / Linear (decaying health icon)
complexity: 3/5
implemented_at: 2026-09-24
---

## Overview

Morning Delta is not a state view of the org — it is a diff between two stored snapshots,
meant to be read once each morning next to the user's existing briefing ritual, not watched.
It ports two ideas named in `RESEARCH.md` §3/§7:

- **Sentry's `is:escalating`** — a first-class state that is not "bad" and not "new" but
  *getting worse*. A derivative, not a level.
- **Linear's decaying health icon** — an "On track" project fades to a dashed outline, then
  grey, then "Update missing", so a stale green cannot look fresh. Morning Delta applies the
  same idea to `temperature()`: a bucket change is a headline, not a colour that quietly ages.

The view groups every repo into `↘ worse`, `↗ better`, or a collapsed `unchanged (N)` line,
computed from `data/repos.enriched.prev.json` (7 days ago) vs `data/repos.enriched.json` (now).

## Key Features

- **Real diff, keyed by repo name** (`lib/diff.ts`, `computeMorningDelta`) — no fabricated
  "before" state; a repo missing from the baseline folds into `unchanged` rather than guessing.
- **Three independent, priority-ordered threshold mechanisms**, checked in this order so a
  repo with more than one story is reported once, by its biggest story:
  1. `temperature()` bucket transition — covers both example phrasings in the brief
     ("crossed 30 days without a real commit" = slipping→cold; "moved from live to slipping"
     = live→slipping) as one mechanism, since both boundaries already live inside `temperature()`.
  2. `isFallingOut()` flip — catches drift *inside* a bucket that a temperature-only diff would
     miss entirely (see Implementation Notes).
  3. Freshness-inflation crossing a local `FRESHNESS_INFLATION_DAYS = 7` constant — the one
     dimension of the three that did not already own a shared threshold.
- **Honesty note derived from data, not assumed**: checks `ci.reconstructed`, `issues.reconstructed`
  and `prs.reconstructed` across the baseline snapshot and renders a "no baseline yet" line only
  while at least one is `false` — it retires itself once a real second snapshot exists.
- **Quiet-day empty state is a first-class render path**, not an afterthought: when both `worse`
  and `better` are empty, the view says so in one line instead of showing two empty group headers.
- **One-line rows**: direction glyph, mono repo name (`RepoName` from `shared/primitives`), a
  one-clause plain-word description, and the real `from → to` values that produced it.
- **`worse` ordered by `escalationScore`/`byEscalation`** (reused from `shared/radar.ts`, not
  reimplemented); `better` ordered alphabetically since no equivalent urgency score exists for
  an improvement.
- **Compact sticky footer**: both snapshot timestamps, plus a 7/14/30-day lookback control — 7
  is the only one wired up (it is the only file that exists); 14 and 30 are `disabled` with a
  `title` tooltip giving the exact `RADAR_AS_OF_DAYS=N node data/enrich.mjs` command, never a
  silent empty state.
- **Keyboard**: `j`/`k` move a virtual row cursor across worse+better (+unchanged once opened),
  `Enter` opens the repo at the cursor, `u` toggles the unchanged disclosure. Visible hint line
  in the footer at all times.
- **No animation anywhere** — every state change (cursor highlight, disclosure open/close) is an
  instant class swap, so there is nothing for `trial.css`'s `prefers-reduced-motion` rule to fight.

## Files Created

- `pattern-5-morning-delta/components/MorningDelta.tsx` — the exported component, row renderers,
  keyboard effect, and footer/lookback control.
- `pattern-5-morning-delta/lib/diff.ts` — pure, React-free diff engine: `computeMorningDelta`,
  `classifyRepo`, and the `ChangeRow` / `MorningDeltaResult` types.
- `pattern-5-morning-delta/PATTERN.md` — this file.

## Implementation Notes

**Actual counts, read from the two committed fixtures, not assumed:**

| Group | Count | Repos |
|---|---:|---|
| `↘ worse` | 7 | `react-flow-scrollbar` (live→slipping), `utils`, `gitbox`, `sourceburg`, `geek-infiltration` (all started falling out), `eslint-config-ts-prefixer`, `react-next-eslint-plugin` (both live→slipping) |
| `↗ better` | 10 | `Entrance`, `clean-url`, `(private repo)`, `corelive`, `lain`, `lain-web`, `nsx`, `skills`, `switch-time`, `tailwindcss-canonical-classes-monrepo` |
| `unchanged` | 40 | 57 − 17 flagged |

`worse` is sorted by `escalationScore` descending: `react-flow-scrollbar` leads at 40 (its CI is
currently red), then the four `isFallingOut` repos at 17–18, then the two temperature-only drops
at 0. That ordering — a plain temperature drop with no other signal ranks below a CI-red repo —
is exactly Sentry's point: escalating is a rank, not a raw magnitude.

Two research-cited numbers reproduced exactly, derived rather than hardcoded:
- No real commit in 90 days: **28 → 25** (`lastRealCommitDaysAgo === null`). The 3 that came
  back — `(private repo)`, `lain`, `lain-web` — are exactly the 3 `dormant→live` temperature flips.
- Freshness inflated ≥7 days: **18 → 11**. 2 of those 7 resolved repos (`Entrance`,
  `tailwindcss-canonical-classes-monrepo`) are already reported under the temperature mechanism
  (priority order), leaving 5 (`switch-time`, `corelive`, `skills`, `nsx`, `clean-url`) as the
  only story on their row.

**What fought the contract:**

1. **`isFallingOut()`'s boolean edge does not reliably mean "better" when it flips off.** Four
   repos (`gitbox`, `sourceburg`, `geek-infiltration`, `utils`) flip **into** the falling-out band
   this week while staying in the `slipping` temperature bucket the whole time — a temperature-only
   diff would miss all four, which is the actual reason `isFallingOut()` needs its own mechanism
   rather than being folded into mechanism 1. But the flag can also flip **off** because
   `pushedDaysAgo` drifts past 21 (the repo went fully quiet, bots included) rather than because
   someone made a fresh commit — that is not an improvement. `classifyRepo` resolves this by
   keying `worse`/`better` off the raw `lastRealCommitDaysAgo` delta, not off which way the
   boolean flipped; in this fixture both `true→false` flips (`Entrance`, `tailwindcss-canonical-classes-monrepo`)
   turn out to be genuine recoveries, but the logic does not assume that in general.
2. **No `ts-pattern` in this project** (`package.json`/`node_modules` confirmed) — `classifyRepo`'s
   three-mechanism check uses plain sequential `if`/early-return, matching the style
   `shared/radar.ts` itself already uses rather than introducing a new dependency into a frozen,
   shared root `package.json` that two other trials also build against.
3. **Screenshot not captured.** `app/main.tsx` statically imports `@/pattern-1-triage-lanes/...`
   and `@/pattern-2-decay-timeline/...`, neither of which exists yet (confirmed empty at time of
   writing) — Vite/tsc resolve those imports eagerly, so the harness cannot run end-to-end until
   both land. Capturing `./screenshots/preview.png` is deferred to the Phase 6 comparison pass.

## Screenshot

![Preview](./screenshots/preview.png)

Not yet captured — see "What fought the contract" above. `app/main.tsx` cannot resolve its
`pattern-1`/`pattern-2` imports until those trials exist, so the harness does not run end-to-end
yet. `npx tsc --noEmit` confirms `pattern-5-morning-delta/` itself is clean in the meantime.

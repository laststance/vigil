---
pattern_id: 2
name: Decay Timeline
source_app: Grafana (state-timeline panel) + OpenStatus (day-bar tracker)
complexity: 4/5
implemented_at: 2026-09-24
---

## Overview

One row per repo, one 13-week band per row, sorted most-recently-real-active first. Duration is
encoded with bar **length**; colour encodes **state** (`active` / `quiet` / `dormant` / `bot`),
never intensity. This is a direct port of Grafana state-timeline's `mergeValues: true` (collapse
consecutive equal weeks into one wide region) and OpenStatus's day-bar tracker (proportional
stacked segments, identical keyboard model). No heatmap: RESEARCH.md §4 measures the GitHub
contribution graph collapsing 65% of days into a single intensity level, and NN/g's finding that
colour is not perceived as ordered is why a 5-level heat scale was never on the table here. The
whole point of the pattern is the right edge — a band that stops short of "today" *is* the
neglect, and the stretch GitHub still paints as fresh (bot/sweep pushes after the last real
commit) is marked as its own state rather than folded into "active" or hidden entirely.

## Key Features

- **Merge-equal-consecutive-weeks bands.** `classifyWeeks` turns each repo's 13-value `sparkline`
  into a state per week; `mergeRegions` collapses runs of the same state into one wide region,
  labelled with its duration (`Nw`) once it is ≥2 weeks wide. Measured on the full fixture: 741
  week-cells (57 × 13) collapse into **170 merged regions** — a repo needing on average 2.98
  regions to tell its whole 13-week story instead of 13 individual cells.
- **Four states, not a heat scale.** `active` (real commits that week), `quiet` (silent week, but
  a later week in the same 13 is active again — the repo was still live), `dormant` (silent, and
  nothing since), `bot` (silent of real work, but `pushedAt` still moved — GitHub reads this
  stretch as alive). Colour is role-based (`--color-status-pass/unknown/bot`, `--color-line-strong`
  for `quiet`), matching the token names already in `trial.css`.
- **The bot lie, in the band itself.** When `freshnessInflationDays >= 7`, the tail between the
  last real commit's week and `pushedAt`'s week renders as `bot`, distinct from genuine `dormant`
  silence after it. 11 of 57 rows carry a `bot` region. `lcn-registry` — the fixture's headline
  example, "pushed today" over a last real commit 81 days ago — renders as one active week
  immediately followed by 11 straight weeks of `bot`, with `BotInflation` rendering `bot +81d`
  at the row's right edge exactly where `relDays(lastRealCommitDaysAgo)` sits.
- **Sorted and grouped by decay.** Rows sort by `lastRealCommitDaysAgo` ascending (`null` last),
  which reproduces `temperature()`'s own bucket order for free since every bucket boundary is a
  threshold on that same field. Group boundaries get a `LaneHeader` with a real count: **12
  live, 17 slipping, 3 cold, 25 dormant** on this snapshot (see Implementation Notes — this does
  not match the "36/20/1" figure quoted in RESEARCH.md §1, and that mismatch is itself
  informative).
- **20 rows per page.** Grafana's own `perPage: 20` default. 57 rows → 3 pages (20/20/17). A page
  can open mid-group; when it does, the header reads `"<Group> · continued"` with the same count
  rather than re-announcing a fresh group.
- **Keyboard, OpenStatus's tracker exactly.** `←`/`→` move across weeks within the focused row
  and wrap; `↑`/`↓` jump to the same week on the neighbouring row; `Enter` pins the inspector;
  `Esc` closes it. One `useEffect` (the only one in the file) attaches a single `window` keydown
  listener, guarded so it only acts while the grid container itself holds focus — see
  Implementation Notes for why this beats native roving `tabIndex` here.
- **Inspector instead of a floating tooltip.** Shows the hovered/focused/pinned week's real
  commit count and the repo's `lastRealCommitHeadline`, as a fixed bar under the rows rather than
  a tooltip positioned off `getBoundingClientRect`, which would have needed a measurement effect.

## Files Created

- `pattern-2-decay-timeline/components/DecayTimeline.tsx` — the exported component: legend/hint
  line, axis header, the paginated+grouped row list, the keyboard effect, the inspector bar, and
  the pagination footer. Also holds the three small presentational pieces (`WeekBand`,
  `LegendItem`, `WeekInspector`) that only this pattern needs.
- `pattern-2-decay-timeline/lib/decay.ts` — pure data logic with no JSX: `classifyWeeks`,
  `mergeRegions`, `weekIndexForDaysAgo`, `buildRows` (sort + per-row classification, once),
  `countByTemperature`, and the day-range/label formatters. Kept apart from the component so the
  algorithm can be read without wading through render code.
- `pattern-2-decay-timeline/screenshots/preview.png` — page 1 of the live harness (`#/p2`),
  captured via `playwright screenshot` against the Vite dev server.
- `pattern-2-decay-timeline/PATTERN.md` — this file.

## Implementation Notes

**Why not reuse `shared/primitives.tsx`'s `Sparkline`.** `Sparkline` encodes magnitude as bar
*height* (`v / peak * height`), which is exactly the per-bar-intensity approach this pattern is
built to avoid at the week level — the research's complaint about heatmaps is about encoding a
quantitative value in a perceptual channel people don't order well, and raw commit count is that
quantitative value. `DecayTimeline` only ever encodes *state* (4 categories) as colour and
*duration* (region width, in weeks) as length; the actual commit count only shows up as text, in
the inspector, on demand. `RepoName`, `BotInflation`, `LaneHeader`, `Pill`, and `TONE` are reused
as-is.

**The week-index mapping was verified, not assumed.** `types.ts` documents `sparkline` as "13
weekly buckets of real commits, oldest first" but does not spell out the day-boundary convention.
`weekIndexForDaysAgo(d) = clamp(12 - floor(d / 7), 0, 12)` was checked against every one of the 32
repos with a non-null `lastRealCommitDaysAgo` in `data/repos.enriched.json` — `sparkline[idx] > 0`
holds for all 32 — before it was trusted to also place `pushedDaysAgo` (for the bot-span cutoff)
on the same axis.

**The group counts don't match RESEARCH.md's "36/20/1," and that gap is the product.**
`temperature()` on the live fixture buckets as 12 live / 17 slipping / 3 cold / 25 dormant (sum
57). Measuring the alternate cut RESEARCH.md's "36 repos touched inside 30 days" actually
describes — `pushedDaysAgo <= 30` — gives exactly **36**. That is the naive, bot-inflated framing
`temperature()` was built to correct: 36 repos *look* fresh by `pushedAt`, but only 12 + 17 = 29
are real-commit-fresh. This pattern displays the real, computed counts rather than the research
prose's headline number, on the "real data only" rule — and the discrepancy is itself worth a
sentence in a dashboard's empty state or footnote, since it is the whole thesis of the project.

**A fully-dormant row is labelled `13w+`, not `13w`.** `types.ts`: `lastRealCommitDaysAgo: null`
means "no real commit inside the 90-day window," not "never." A merged `dormant` region spanning
all 13 weeks (25 of the 57 rows) would otherwise read as "exactly 13 weeks stale," understating
repos that have been silent far longer. `classifyWeeks`/`WeekBand` special-case this one region
shape to render `13w+`.

**Interaction model: virtual cursor + one global listener, not native roving `tabIndex`.**
Making each of up to 20 × 13 = 260 visible week cells independently tabbable (real focus,
`aria-activedescendant` bookkeeping, scroll-into-view on row change) is the standard accessible
grid pattern, but for a pattern whose whole point is that most of a row is one merged region, the
individually-focusable unit (a week) is already a visual subdivision of something 20px wide.
Instead, one `<div tabIndex={0}>` wraps the grid; a single `keydown` listener (the only
`useEffect` in the file) reads arrow keys against a React-state cursor (`{ rowIdx, weekIdx }`) and
is guarded on `document.activeElement === containerRef.current` so it cannot hijack arrow keys
when, e.g., the harness's pattern-switcher buttons have focus. This is the one place the "prefer
derived state over `useEffect`" rule has a documented exception, and it is used exactly once.

**Nothing in the shared contract had to be worked around.** `relDays`, `BotInflation`,
`temperature()`, and `LaneHeader` all fit this pattern's requirements exactly as written — the
frozen contract already anticipated a grouped, decay-sorted view. The one gap: `LaneHeader` has
no notion of "this group continues from the previous page," so the paginated view's `"· continued"`
header text is a convention built on top of `LaneHeader`'s existing `title`/`hint` props rather
than a change to the primitive itself.

## Screenshot

![Preview](./screenshots/preview.png)

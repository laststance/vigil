# Pattern Comparison — Laststance activity radar

Generated 2026-09-24. Feature: an org-wide view of which of the 57 `laststance` repos are
alive, which are quietly rotting, and which need a hand today.

All three render the **same fixture** (`data/repos.enriched.json`, 57 real repos) through the
**same selectors** (`shared/radar.ts`), at the same 1440×900 @2x dark viewport, so what
differs below is layout and framing — not data cleaning.

## Summary

| | **1 · Triage Lanes** | **2 · Decay Timeline** | **5 · Morning Delta** |
|---|---|---|---|
| Question it answers | What do I act on **now**? | How did each repo **decay**? | What **changed** since last week? |
| Rows on screen | 23 (34 collapsed) | 20 per page, 3 pages | 17 (40 collapsed) |
| Shows all 57 at once | ✅ 23 + disclosure | ❌ paginated | ✅ 17 + disclosure |
| Shows history | ❌ none | ✅ 13 weeks | ⚠️ two points only |
| Shows change | ❌ | ⚠️ implied | ✅ explicit |
| Lines of code | 523 (4 files) | 563 (2 files) | 410 (2 files) |
| New dependencies | 0 | 0 | 0 |
| Keyboard | `j`/`k`/`Enter`/`e` | `←→` weeks, `↑↓` rows, `Enter`, `Esc` | `j`/`k`/`Enter`/`u` |
| Visible key hints | ✅ footer | ✅ header **and** footer | ✅ footer |
| Row semantics | `role="option"` + `aria-selected` | plain rows, `role="group"` | plain rows, `aria-current` |
| a11y rank | **best** | middle | weakest |
| tsc | clean | clean | clean |
| Console errors | none | none | none |

## Screenshots

### 1 · Triage Lanes
![Triage Lanes](./pattern-1-triage-lanes/screenshots/preview.png)

### 2 · Decay Timeline
![Decay Timeline](./pattern-2-decay-timeline/screenshots/preview.png)

### 5 · Morning Delta
![Morning Delta](./pattern-5-morning-delta/screenshots/preview.png)

## Pattern 1 · Triage Lanes

Five lanes, each a next action: **Build red 6 · Someone is waiting 2 · Automation broken 2 ·
CI blind 7 · Looks maintained — isn't 6.** A repo appears once, in its worst lane, with small
dots marking the other lanes it also matches.

**Pros**

- **Every row says why in words, specifically.** Not "unhealthy" but `1 of 9 failing: lint`,
  `@eric-net waiting 762d`, `Dependabot Updates failing 92d`, `pushed 14d · last real commit 3mo`.
  Nothing has to be decoded from a colour.
- **Strongest accessibility of the three** — rows are `role="option"` with `aria-selected`, so
  the cursor is exposed to assistive tech rather than being a background tint only.
- **Zero ink for healthy.** 34 repos collapse to one line, matching the Stripe/Sentry
  precedent in RESEARCH.md §7.
- The `Looks maintained — isn't` lane is the product's thesis rendered literally, with the
  right-hand hint "pushed recently — no real work behind it".

**Cons**

- **No history at all.** `react-flow-scrollbar` is red today; the view cannot say whether it
  broke this morning or ten weeks ago. That is the single biggest gap.
- **23 rows is a long "urgent" list** — and 6 of them are `no checks configured`, which is a
  standing property of tiny repos, not something to act on. That lane could be a one-line
  summary instead.
- The multi-lane dots are very subtle; `react-typescript-todomvc-2022` matches three lanes and
  says so with two 4px dots.

## Pattern 2 · Decay Timeline

One row per repo, 13 weekly cells, consecutive equal states merged Grafana-style into labelled
bands (`3w`, `12w`). Four states: active · quiet · dormant · **bot/sweep only**. Grouped by
`temperature()` with live counts: **Live 12 · Slipping 17 · Cold 3 · Dormant 25.**

**Pros**

- **The only pattern that shows trajectory.** You can see `skills` and `nsx` pulsing steadily
  versus `backup` and `signage` going quiet in the last fortnight.
- **The bot bands are the best single idea in the whole set.** `eslint-config-ts-prefixer`,
  `laststance.io` and `coffee-timer` end in a solid bot-coloured tail — you *see* that the only
  recent activity was automation, without reading a number. This is the `pushedAt` lie made
  visible.
- Group headers carry both a count and the criterion (`Live 12 · real commit ≤7d ago`), so the
  thresholds are on screen rather than hidden in code.
- Keyboard hints are visible in the header *and* the footer.

**Cons**

- **Pagination defeats the job.** "Which repos am I neglecting?" is an all-57 question, and the
  25 dormant repos — the actual answer — are on pages 2 and 3. Grouping is computed across the
  whole set but you can only ever see one page of it.
- **Healthy repos get the most ink.** Active weeks are saturated bars and quiet weeks are near
  background, so the eye lands on the repos that are fine. This inverts the "normal gets zero
  ink" principle the other two follow.
- **13 weeks cannot describe the dormant half.** All 25 dormant repos render as one identical
  flat band; a repo idle 95 days and one idle 900 days look the same. RESEARCH.md §1 measures
  live staleness out to 288 days — more than double the window.

## Pattern 5 · Morning Delta

A diff between two snapshots: **↘ worse 7**, **↗ better 10**, 40 unchanged behind `u`. Worse is
ordered by escalation, better alphabetically, and both say so in the right margin.

**Pros**

- **Calmest of the three and the only one that reports change rather than state.** Four of the
  seven "worse" rows — `utils`, `gitbox`, `sourceburg`, `geek-infiltration` — crossed the
  21-day line this week without changing temperature bucket, so they are invisible to Pattern 2's
  grouping and appear in Pattern 1 only as a static lane entry with no sense of "this is new".
- **It tells the truth about its own blind spot**, in the UI, unprompted: CI state, issue replies
  and PR activity cannot be reconstructed as-of a past date, so they are shown as absent rather
  than as "no change". None of the other patterns admit a limitation on screen.
- Correct text truncation, lowest code size, clearest sort disclosure.

**Cons**

- **The "better" half is weak.** Five of ten rows read `pushedAt stopped overstating freshness`
  — the same sentence five times, and for repos like `corelive` and `switch-time` that were
  already live it means "bots stopped being the most recent thing", which is not news.
- **It needs a stored baseline to be honest.** Today's baseline is a *reconstruction* produced by
  rewinding the clock 7 days, not a snapshot that was actually saved a week ago. Real use needs
  the daily snapshot written to disk first.
- Cannot answer "what is broken right now" — a repo red for six months is not a change, so it
  never appears.
- Half the viewport is empty at 1440×900.

## Things found by rendering that reading could not have caught

1. **The colourblind palette silently destroyed the core distinction.** Remapping `pass` to the
   standard blue made it byte-identical to `bot` (`#58a6ff` both), collapsing "real work" and
   "dependency bump" into one colour — in the one mode meant to improve legibility. Only visible
   in the screenshot. `bot` now remaps to cyan; fixed in `shared/trial.css`.
2. **Long repo names overflowed in Patterns 1 and 2.** `RepoName` carries `truncate`, but it
   renders an inline `<a>`, and overflow only applies once an element is blockified — which
   happens to the flex child, not its inline descendant. Pattern 5 passed `className` straight
   to `RepoName` and was correct by accident. Fixed in both.
3. **No pattern emitted `data-radar-row`**, so the capture harness could not prove anything had
   rendered. Added to all three.
4. **Two figures in RESEARCH.md were wrong** and were corrected against the data — see §2.4
   (the attention union is 23 of 57, not ~13) and §1 (the "bimodal, one repo in between" shape
   is a `pushedAt` artifact; on real commits the middle band holds 17 repos).

## Recommendation

**Pattern 1 as the surface, with Pattern 2's bot band folded into its rows.**

Pattern 1 is the only one that answers the question actually asked — "is anything getting
neglected while I focus on `switch-time` and `corelive`" — for all 57 repos, in words, on one
screen. Its one real weakness is having no history, and Pattern 2's best idea is precisely a
compact history that fits in a row.

Pattern 2 should not be the main view: pagination and a 13-week window both fight the job, and
its ink goes to the healthy repos. Pattern 5 is the right *shape* for a daily message rather
than a dashboard — it is much more convincing as the Sunday/morning note described in
RESEARCH.md §7 than as a screen, and it needs a real stored baseline before it means anything.

A hybrid is a legitimate answer here and is cheap: all three already share `shared/radar.ts`,
so moving the band is a component move, not a rewrite.

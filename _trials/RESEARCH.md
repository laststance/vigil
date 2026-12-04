# Research — Laststance OSS activity radar

Phase 2 of the `product-inspiration` workflow. Two inputs: a teardown of ten top-tier
dashboards, and direct measurement of the real `laststance` org. The measurements are the
load-bearing part — they invalidate three designs that look obviously correct on paper.

Generated 2026-09-24. Data snapshot: `data/repos.enriched.json`.

---

## 1. What the org actually looks like

63 repositories, 6 archived, **57 active**.

| Signal | Value |
|---|---|
| CI pass / fail / stuck / unconfigured | 42 / 6 / 1 / 8 |
| Open issues | 182 |
| …authored by someone who is not Raphtalia or a bot | 10 |
| …from a third party with no maintainer reply | **2** |
| Open PRs | 9 (2 dependabot, 1 github-actions, 3 `cursor` drafts, 2 own, **1 external human**) |
| Repos with no real commit in 90 days | 25 |
| Repos whose apparent freshness is inflated ≥7 days | 11 |
| Repos touched by an org-wide sweep | 22 |

An earlier draft of this section read: *"Staleness is bimodal: 36 repos touched inside 30
days, 20 dormant 90–365 days, and exactly one in between. There is no gentle gradient to
visualise."* Those three numbers are real — 36 / 1 / 20 is exactly right — **but they are
measured on `pushedAt`, the signal §2.1 immediately goes on to discredit.** The document
was arguing against `pushedAt` using a shape that only `pushedAt` produces.

On `lastRealCommitDaysAgo`, the 32 repos with a real commit inside the window fall like
this, in days:

```
1 1 1 1 1 1 1 2 2 4 5 6 │ 8 13 14 15 16 17 17 18 18 18 22 22 22 23 27 28 29 │ 54 75 81
```

plus 25 repos with no real commit in 90 days at all. By `temperature()`: **live 12 ·
slipping 17 · cold 3 · dormant 25.**

Three things change:

**The middle is not one repo, it is seventeen.** The 8–29 day band is a dense, unbroken run
— eight distinct values, no gap wider than 5 days. That is a gradient, and it is the single
largest group of repos that still has a pulse. The `pushedAt` view rendered all 17 as
indistinguishable from the 12 genuinely-live ones.

**The real break is at 29→54 days, not at 30 or 90.** The largest gap in the distribution
is 25 days wide and sits there; the next is 21 days (54→75). The 7/30/90 thresholds in
`temperature()` are borrowed from OpenSSF, Datadog and libraries.io (§7), and they remain
defensible as *external, stable conventions* — but they are not where this data actually
splits, and §7's claim that fixed thresholds beat distribution-derived bins should be read
as "they are more stable", not "they happen to land on the seams".

**`FALLING_OUT_THRESHOLD_DAYS = 21` cuts straight through the dense run.** Repos sit at 18,
18, 18, 22, 22, 22 — the threshold separates neighbours three days apart while the data's
own nearest boundary is 25 days away. It is a declared policy, not a discovered edge, and
the UI should not imply otherwise.

What survives unchanged: there **is** a live cluster, there **is** a cold cluster, and the
band draining from one into the other is still the entire product — that band is just much
wider and much better populated than the `pushedAt` figure suggested. Also unchanged is the
rejection of opacity and saturation ramps in §4: that rests on Munzner's channel-separation
argument, the contrast budget and WCAG 1.4.3, none of which depend on the distribution. The
leg this correction knocks out is only the weaker "there is no gradient in the data anyway"
one — and it turns out there is.

## 2. Three measurements that kill an obvious design

### 2.1 `pushedAt` is not activity

Dependency bots and release automation update `pushedAt` daily. Sorting by it ranks the
most automated repos highest.

| repo | GitHub says | last real human commit | inflation |
|---|---|---|---|
| `lcn-registry` | today | 81 days ago | **+81d** |
| `next-play` | 14 days ago | 75 days ago | +61d |
| `create-react-app-vite` (162★) | yesterday | 29 days ago | +28d |
| `laststance.io` | today | 17 days ago | +17d |

There is a second contaminant beyond bots: **org-wide sweeps**. `test: replace it() with
test()` landed in **21 repos inside 92 seconds**; `chore: enable CodeRabbit early access`
in 8 repos inside 32 seconds. 22 of 57 repos carry at least one.

The discriminating feature is the time window, not the repeated message — `init` and
`fix: resolve CodeRabbit review findings` also recur across repos, but spread over 200+
days, and are real work. `detectSweeps()` in `data/enrich.mjs` keys on a ≥3-repo burst
inside 10 minutes and correctly leaves those alone.

GitHub's own `github/stale-repos` action reaches the same conclusion from the other
direction: it offers `ACTIVITY_METHOD: default_branch_updated` instead of `pushed`,
documented as "good for filtering out dependabot".
<https://github.com/github/stale-repos>

### 2.2 A single CI dot merges four different situations

`statusCheckRollup.state` is a MIN across every check on HEAD, mixing modern check-runs
with legacy commit statuses. One red dot currently means all of:

| repo | reality |
|---|---|
| `laststance.io` | 1 of 9 failing — `lint`, on today's commit |
| `nsx` | 3 of 18 failing — `build`, `test` |
| `complete` | 1 of 1 failing — `Build & Test`, dead since February |
| `mui-storybook` | all 7 Actions green; a legacy Chromatic status `UI Tests` has been **pending for 284 days** |

**The rollup is also incomplete.** `statusCheckRollup` and `checkSuites(last:5)` disagree:
6 repos vs 8, union 9, intersection 5. `react-flow-scrollbar` is only visible to the
rollup; `lcn-registry`, `prettier-husky-lint-staged-installer` and
`react-typescript-todomvc-2022` are only visible to the suites.

Those three turned out to share one cause — **Dependabot's own update job**
(`event: dynamic`) failing, for 7, 92 and 14 days. That is a maintenance problem, not a
broken build, so the enricher reports it as a separate `automationFailing` signal rather
than lighting the same red dot. Reading only the rollup loses them entirely; merging them
into it would claim the build is broken on repos whose build is fine.

And 8 repos have no checks at all, which a red/amber/green light cannot express.
OpenStatus solves this by rendering `unknown` as `bg-muted-foreground/20` — absence of
colour rather than a fourth hue.
<https://github.com/openstatusHQ/openstatus/blob/main/packages/tracker/src/config.ts>

→ four states (`pass` / `fail` / `stuck` / `unknown`) plus the failing check's **name**
inline. "1 of 8 failing: lint" and "1 of 1 failing: Build & Test" must not render alike.

### 2.3 The open-issue count is a self-conversation

182 open issues. **169 were opened by Raphtalia's personal account, 3 more by their work
account** (`ryotamurakami2fb` — the same person; the enricher treats both as self).
90 of the oldest 100 have zero comments.

Two third parties have actually been waiting:

- `react-typescript-todomvc-2022#1472` — `@eric-net`, **762 days**
- `create-react-app-vite#1171` — `@NateAGeek`, **757 days**

plus one external PR, `react-typescript-todomvc-2022#1474` by `@riishabhraj`.

A column showing `62` for `next-play` shouts a self-authored backlog every morning while
two real people have waited over two years. CHAOSS formalises the right metric as **Time
to First Response**, explicitly paired with a Bot Activity metric for this distortion.
<https://www.chaoss.community/kb/metric-time-to-first-response/>

### 2.4 How much is actionable at all

An early draft of this section estimated the union by hand at "≈13 of 57". Once the lane
predicates in `shared/radar.ts` became executable the real figure could be measured, and it
is **23 of 57, leaving 34 quiet** — the hand estimate was wrong, and it was wrong in the
direction that flatters the design.

Raw membership, where one repo can appear in several lanes:

| lane | predicate | raw | repos |
|---|---|---:|---|
| Build red | `ci.state === 'fail'` | 6 | `nsx`, `react-flow-scrollbar`, `laststance.io`, `Engage`, `next-hydration-silencer`, `complete` |
| Someone is waiting | `issues.unanswered > 0 \|\| prs.external > 0` | 2 | `create-react-app-vite`, `react-typescript-todomvc-2022` |
| Automation broken | `ci.automationFailing.length > 0` | 3 | `lcn-registry`, `prettier-husky-lint-staged-installer`, `react-typescript-todomvc-2022` |
| CI blind | `ci.state === 'unknown' \|\| 'stuck'` | 9 | `prettier-husky-…`, `react-typescript-todomvc-2022`, `inkdrop-prettier-plugin`, `awake`, `use-get`, `tomvalid`, `initial-commit`, `mui-storybook`, `swagger-node-codegen` |
| Looks maintained — isn't | `isFallingOut()` | 8 | `gitbox`, `sourceburg`, `geek-infiltration`, `utils`, `(private repo)`, `create-react-app-vite`, `next-play`, `lcn-registry` |

Assigning each repo a single home lane on first match gives **6 · 2 · 2 · 7 · 6 = 23**. The
four lanes alone, without the falling-out band, come to 17; the band is what adds the last
six, and five of those six are invisible to every other signal in the table.

Three repos carry the overlap: `react-typescript-todomvc-2022` matches three lanes,
`prettier-husky-lint-staged-installer` two, and `create-react-app-vite` and `lcn-registry`
each pair a lane with the falling-out band. Overlap of that size is the argument for
showing a repo once in its worst lane with a marker for the others, rather than repeating
the row.

**So 40% of the board has something to say, not 23%.** That is still a minority, and the
collapsed-disclosure design survives — but a "needs attention" list of 23 rows is a
different object from one of 13, and a pattern that assumed a short list should be judged
against the real number.

Note also that **4 of the 6 red-CI repos were pushed within 14 days** — red CI here is an
*active-work* signal, not a neglect signal. A model that equates "neglected" with "bad"
points at the wrong rows.

---

## 2.5 Existing-solutions preflight — verdict: build, but small

Searched for a maintained OSS tool that already does org-wide repo-health radar. **There
isn't one.** The `github-dashboard` topic tops out at ★16. The single project whose
feature list matches almost exactly, [`gh-repos-hud`](https://github.com/chadmayfield/gh-repos-hud),
has ★0 and 14 total downloads — worth a five-minute try, not worth depending on.

| Candidate | Verdict |
|---|---|
| [`gh-dash`](https://github.com/dlvhdr/gh-dash) ★12.5k, v4.26.0 (2026-09-21) | **Adopt for issue/PR triage.** `filters: is:open org:laststance` gives org-wide sections. No repo-level view exists — `repoPaths` is only a checkout path map |
| [`stale-repos`](https://github.com/github-community-projects/stale-repos) ★205 | **Adopt for the stale axis** — with `ACTIVITY_METHOD=default_branch_updated` |
| [`evergreen`](https://github.com/github-community-projects/evergreen) ★226 | **Adopt** — 44 of 57 repos have no `dependabot.yml`; this distributes one |
| Steampipe + Powerpipe | Data layer is complete (71 tables). The prebuilt `github-insights` mod is governance auditing, ★5, frozen since 2024-10 — not "which repo do I touch next" |
| Grafana `github-datasource` | **Does not fit.** Its `Repositories` query has no `pushed_at`, so staleness is impossible, and workflow queries require a single repo |
| Backstage / DevLake / GrimoireLab | Over-scoped: 2–4 days setup plus monthly upkeep, for one person |
| Sourcegraph, Cortex, OpsLevel, OSS Insight, `chaoss/augur` | Excluded — archived, sales-gated, or broken ingestion |

**GitHub-native ceiling:** org Projects v2 cannot bulk-import repos (Free plan allows one
auto-add workflow), GitHub Insights as a product no longer exists, and there is no
org-wide Actions run view — `/orgs/{org}/actions/runs` returns 404. Org-level Dependabot
alerts *do* work on Free via REST (174 alerts across 8 repos, 10 critical).

**Why building is cheap:** the whole radar is one GraphQL query — measured at **cost 1 of
5000/hr, 8.4s, all 57 repos**. A full refresh including CI reconciliation and Dependabot
alerts is 2 GraphQL points + 9 REST points, ~11s. Hourly refresh would use 0.04% of budget.

Traps to carry into the build: use the **union** of `statusCheckRollup` and `checkSuites`;
never `pushedAt` for staleness; never REST `open_issues_count` (it sums issues and PRs);
the Events API only reaches back ~36 hours at this org's volume.

## 3. Product teardowns

| Product | The one idea worth stealing |
|---|---|
| **Linear** | `font-variant-numeric: lining-nums tabular-nums` set on the **panel**, not per number — every digit aligns by construction. Hierarchy carried by a 4-step text-luminance ladder and nothing else; 3 radii, 3 font weights, 4px grid, 31 `prefers-reduced-motion` rules in 234KB. Row heights cluster at 24/28/32px. |
| **Sentry** | **`is:escalating` as a first-class state** — not "bad", not "new", *getting worse*. A derivative, not a level. The most portable idea in the study. Tabs are saved queries (`is:for_review`, `is:regressed`). |
| **Datadog Software Catalog** | Health is a **view, not a column**: a named lens whose membership rule *is* "something is wrong". Empty view = nothing wrong. |
| **Grafana state-timeline** | **Merge equal consecutive values** — collapses "57 rows × 90 days of mostly-nothing" into a few wide bands. Length encodes duration; it is not a heatmap. |
| **OpenStatus** | Six variants including `empty`. Status classes named by meaning (`bg-status-operational`), never by hue. |
| **GitHub / Primer** | Colour tokens named by **role** (`success`, `danger`, `attention`, `done`, `severe`), so the colourblind theme remaps green/red to **blue/orange** in one file. 14 theme stylesheets. |
| **Stripe** | Frecency **Shortcuts**: recently-visited surfaces automatically, one click promotes to pinned. Nobody hand-curates 57 favourites. Home is user-composed from widgets. `?` enumerates shortcuts. |
| **Raycast** | **Two-level ⌘K** — the outer palette picks the object, the inner Action Panel picks the verb on it. |
| **Dub** | `IS NOT` as a peer of `IS`. Exclusion is what actually shrinks a 57-row list. Single-letter date shortcuts. |
| **Vercel** | Geist Sans/Mono; genuinely OKLCH-native (171 `oklch()` calls, against 0 at Linear/GitHub/Dub/OpenStatus). Project cards work at ~12 projects. |
| **Backstage** *(closest prior art)* | Warning, not inspiration: **not one default catalog column is an activity or health signal**. A list of your repos is not a radar. |

## 4. Pattern families

| Family | Wins when | Fails here because |
|---|---|---|
| **Dense table** (Linear, Stripe) | rows compare on shared axes and you need rank order | 27 of 57 repos have zero issues *and* zero PRs — half the matrix is blank cells costing a row each |
| **Card grid** (Vercel, Netlify) | 6–20 entities with heterogeneous content | 4–8× the vertical space per entity and no column alignment — cross-repo comparison, the whole point, becomes impossible at 57 |
| **Heatmap / calendar** (GitHub graph) | one entity over long time | measured GitHub binning puts **65% of days in level 1**; NN/g: colour "shouldn't encode quantitative values since people don't perceive colors as ordered". 57 heatmaps is 57 charts |
| **Inbox / triage** (Sentry, Linear) | items have a terminal state you control | works *only* after filtering to the 2 externally-waiting issues; an "open issues" inbox would be 92% notes to self |
| **Command palette** (Raycast, Stripe) | navigating 57 named things — typing 3 chars beats scanning 57 rows, always | undiscoverable as the *only* affordance; needs a visible `?` |
| **Status board** (OpenStatus, Datadog) | genuinely categorical, small cardinality | red/green needs a colourblind remap, and 8 no-CI repos have no colour at all |

NN/g on preattentive encoding: <https://www.nngroup.com/articles/dashboards-preattentive/>

## 5. 2025-26 trends, with verdicts

| Trend | Verdict |
|---|---|
| `color-mix()` | **The actual colour trend.** OpenStatus 286 uses, Vercel 157, Linear 56, GitHub 23 |
| shadcn/ui charts (Recharts) | Real and the default. `ChartContainer` / `ChartConfig`, tokens `--chart-1…5`, per-key light/dark |
| Tabular numerals | Real but unevenly applied — Linear 18 occurrences in 234KB, GitHub 2 in 3.3MB |
| `prefers-reduced-motion` | Universal across all five bundles measured |
| Container queries | Real (Vercel 82, GitHub 17) |
| OKLCH everywhere | **Overstated** — Vercel 171, everyone else 0 |
| `light-dark()` | Not adopted. Zero occurrences anywhere |
| Bento grids | **Marketing-page real, dashboard-unproven.** The circulating "67% of top-100 SaaS" stat has no primary source — do not repeat it |

## 6. Design implications

1. Land on a **"needs attention" view, not a status column** — 23 rows today (measured, §2.4), the other 34 behind a collapsed disclosure.
2. Sort by **escalation** (what changed for the worse since yesterday), not by severity or recency.
3. Compute recency from the last **non-sweep, non-bot** commit on the default branch.
4. Replace the issue count with **"external humans waiting"** and the age of the oldest — `—` on 55 rows, `762d` on one.
5. Four CI states with `unknown` as desaturated neutral, and the failing check's name inline.
6. **Dense 28px rows, never a card grid.** 57 rows ≈ 1,600px; collapsed, one screen.
7. Encode duration with **bar length**, not intensity with colour.
8. Name colour tokens by **role**, ship a colourblind remap.
9. `font-variant-numeric` at the **container** level, Linear-style, plus `slashed-zero`.
10. Two-level ⌘K plus **frecency pins** — 57 repos will never be hand-curated, but the same 6 get clicked all week.
11. **Cut the stars and language columns** (0.99 and 0.98 bits of entropy; 31/57 zero-star, 43/57 TypeScript). Make PR count a badge on the few rows that have one.
12. Honour `prefers-reduced-motion` from the first commit.

## 7. Measured mechanics to build against

Values read from production CSS and source on 2026-09-24, not from memory.

**Linear** — `--sidebar-width: 244px`, tabs 40px. Type scale micro `.6875rem` / mini `.75`
/ small `.8125` / regular `.9375` / large `1.125rem`; weights 300 / **450 (normal)** / 500
/ 600 / 700; control radius 4px. Dark shell: sidebar `#09090a`, base `#121213`, border
`#212224`, muted content `#6b6f76` — the sidebar is *darker* than the content area.
The 2026 refresh ("A calmer interface for a product in motion") dimmed the sidebar,
softened borders and removed coloured icon backgrounds, under two stated principles:
*"Don't compete for attention you haven't earned"* and *"Structure should be felt not seen"*.

**Linear's real differentiator for this product:** staleness is baked into the health icon
itself. An "On track" project decays to a **dashed outline** when its update is slightly
overdue, then to **grey**, then to **"Update missing"**. The SLA icon ramps grey → yellow
→ orange → red on the same principle. *A stale green cannot look fresh.* That is exactly
the `create-react-app-vite` problem, already solved.

**Grafana state-timeline** — defaults `mergeValues: true`, `rowHeight: 0.9`,
`fillOpacity: 70`, `perPage: 20`. Status-history is the same panel with merging off.
Dark theme: page `#111217`, panel `rgb(24,27,31)`, border `rgba(204,204,220,0.12)`,
radius 10px, Inter 14/22. Viz palette (dark): red `#F2495C`, orange `#FF9830`,
yellow `#FADE2A`, green `#73BF69`, blue `#5794F2`. "No value" renders as `-`, not zero.

**OpenStatus tracker** — `flex h-[50px] w-full items-end gap-px`, bars `flex-1`
(measured 13.42 × 50px), `--radius: 0rem`. A day bar is **stacked segments at their true
share of 1440 minutes**, not one worst-case colour: a real bar measured
`94.4% var(--warning)` + `5.6% var(--destructive)` for 1h20m of downtime. Status map:
success → `--success`, degraded → `--warning`, error → `--destructive`,
**empty → `--muted`** with the label "No Data". Keyboard: ←/→ move across days and wrap,
↑/↓ jump to the same day on the neighbouring row, Enter pins, Esc closes.

**Datadog** — health is expressed as **rate and age**, not only state: a burn-rate icon
(red above 6× in 2 hours, yellow 1–6×), a "how long triggered" column, and Watchdog alerts
that **expire after 48 hours**. Status tokens ship `-soft` and `-contrast` variants so a
background tint and a solid dot come from the same role.

**Stripe** — the list *is* a query: a typed grammar (`status:`, `is:`, `-` negation, `..`
ranges) whose terms live in the URL, so any view is bookmarkable. Object IDs get a
dedicated monospace cell type. `?` lists shortcuts; `~` opens the Workbench overlay.

**Vercel** — the `StatusDot` has five states and **animates only while QUEUED or BUILDING**,
going static at every terminal state. On a wall of projects the only moving pixels are the
deployments actually in flight. Geist spacing is a 4px unit (`--geist-space: 4px`), radius 6px
for base surfaces and 12px for floating layers. Dates go relative for the first few days then
absolute, with the exact timestamp on hover.

**Coolify** — **healthy things carry no badge at all.** An alert triangle appears only for
warning or error, and the Deployments block disappears entirely when nothing is deploying.
Dub does the same in miniature: the click icon stays grey until the count is above zero.

Taken together with Datadog's empty-view rule, that is one consistent principle worth naming:
*a healthy entity should cost zero ink.* At 57 repos where 77% have nothing to say on a given
day, ink spent on "fine" is the main thing standing between the user and the four rows that
matter.

**Also settled:** Height shut down on 2025-09-24 — not acquired, so it is not a reference.

## 7.5 Late corrections — two things worth changing

**The shadcn `--chart-1…5` tokens are not a safe categorical palette.** Simulating
deuteranopia over the published OKLCH values collapses dark `--chart-2` (green) against
`--chart-5` (red) from ΔE 0.389 to **0.062**, and light `--chart-4` against `--chart-5`
sits at 0.076 even for normal vision. Light `--chart-5` is also byte-identical to dark
`--chart-3`. Using the five tokens as series colours without direct labels would reproduce
the exact failure the role-named status tokens were chosen to avoid. The trials use
role-named status tokens, not the chart ramp — keep it that way if charts arrive later.

**Two empirical results that raise the bar on keyboard affordances**, both arguing the
visible hint line in each pattern is load-bearing rather than decoration:

- NN/g's hidden-navigation study: hidden nav was used in **27%** of desktop cases against
  **48–50%** for visible, users were at least **39% slower**, and perceived difficulty rose
  21%. A command palette must add to visible UI, never replace it.
- Grossman et al., CHI 2007: hotkey use was **28.9%** in the control condition, **66.6%**
  with audio feedback, and **72.8%** when the menu item was disabled to force the key.
  Shortcuts are not learned passively; they have to be shown at the point of use.

**Also worth knowing, though it changes nothing here:** zebra striping has no measured
benefit (Enders 2008, n=244 — "no evidence that zebra striping consistently improves the
accuracy or speed"), Carbon's row-size ladder is xs 24 / sm 32 / md 40 / lg 48 / xl 64 px
with the header matching the body, and Recharts ≥3.8.0 now defaults `isAnimationActive` to
`'auto'`, which respects `prefers-reduced-motion` on its own.

**And a precedent for weighting severity:** Statuspage computes downtime as major-outage
minutes **plus 0.3 × partial-outage minutes**, and excludes "degraded performance" and
"under maintenance" from the uptime figure entirely — a documented, non-configurable
judgement call that a radar making its own severity maths should at least be aware of.

## 7.6 GitHub and Sentry, read from shipped source

Everything below was verified in shipped bundles on `github.githubassets.com`, in
`getsentry/sentry` `master`, in `@primer/primitives` 11.10.0, or measured live on
2026-09-24. It is separated from §7 because several items overturn a plausible assumption
rather than merely adding colour.

**The contribution graph's five levels are not quartiles, and on this account they are
nearly useless.** The GraphQL enum names say `FIRST_QUARTILE`…`FOURTH_QUARTILE`, and a
GitHub staff comment repeats "we use quartiles". The shipped behaviour is equal-width bins
over an outlier-trimmed maximum: drop days more than 3.78 SD from the mean (1 outlier if
`max − mean < 6` or `max < 15`, otherwise up to 3), take the remaining max as `top`, then
cut at 25/50/75% of `1..top`. Re-implementing that rule and diffing it against GraphQL
`contributionLevel` for 9 public users gave **0 mismatches**.

Applied to `ryota-murakami`: of 327 non-zero days, **73.1% land in L1**, 20.5% L2, 4.3% L3,
2.1% L4. A "quartile" scale that puts three quarters of the data in one bucket is not
describing this account. This is the same failure mode §7 recorded for quantile bins on the
repo data (q2 was `[14, 14]`, width zero), now confirmed on a second, independent axis —
and it is the strongest argument yet for the fixed 90/180/365-day thresholds over anything
derived from the distribution.

**GitHub's own colourblind themes do not remap the contribution ramp — verified across all
14 production theme files.** The earlier round asserted this from the `light_colorblind`
tokens alone; it now holds for every theme, with the sole difference being dark-dimmed
high-contrast's L0. The green ramp survives into `*_colorblind` and `*_tritanopia`
unchanged. Rejecting a 5-step ramp was right, and GitHub is not a counter-example.

**The org repo list switches from relative to absolute time at 30 days.**
`<relative-time>` ships a default threshold of `P30D`: under it, "20 days ago"; over it,
"on 31 Aug", with the year appended once it is not the current one. Narrow viewports fall
back to `format:"micro"` ("2w"). That is an implicit staleness boundary in the surface the
radar is replacing — and a formatting rule worth copying, because "on 31 Aug" reads as a
date you should recognise while "217 days ago" reads as an accusation.

**The per-row sparkline uses hybrid scaling, which is the exact problem the radar has.**
52 weekly commit counts from the undocumented `/{owner}/{repo}/graphs/participation`,
fetched lazily per row by IntersectionObserver, drawn into a 120×25 SVG as a polyline that
*masks* a vertical gradient — so taller weeks come out darker green, height and colour
carrying the same variable. The scaling rule: **raw values when the max is ≤ 23, normalised
to 23 above that.** Absolute below a threshold, relative above it, so a quiet repo stays
visibly quiet instead of being stretched to fill its own box. The trials' `Sparkline` uses
bar length with a 1px floor for zero weeks; the absolute-then-cap rule is the piece worth
adopting, and the height-plus-colour double encoding is the piece worth refusing.

**GitHub abandoned org-wide activity analytics, and said why.** The Organization Insights
Activity Overview beta ran from 2019 and was deprecated on 2024-01-05 as "untenable" in
compute and storage, with users pointed at Cauldron, PowerBI or Grafana. What shipped at
org level since is narrow: Copilot usage metrics, a Code Quality dashboard, Rule insights.
This is a second, independent confirmation of §2.5 — the gap the radar fills is empty
because the incumbent walked away from it, not because nobody tried.

**GitHub ran the "work-first default" experiment and reversed it in four weeks.** A "My
Work" / "Feed" split with My Work as the default went to a subset of users on 2025-08-28;
on 2025-09-24 the test ended, auto-enrolled users were removed, and the dashboard was
"returned to its original state, focused on the feed". It came back on 2025-10-28 as an
opt-in preview with the feed moved to `/feed` and the tab choice persisted. Read against
the three trials: an action queue and an ambient digest are different surfaces, forcing
either one as *the* default is what got rolled back, and the persisted choice is the part
that survived.

**`/pulls` groups by next action, not by attribute.** Its sections are Needs your review ·
Needs your teams review · Needs fixing (CI failures, new comments) · Ready to merge or in
the merge queue · Your drafts · Waiting for review — reorderable and hideable, with `j`/`k`
navigation. Pattern 1's lanes are the same idea; the reorderable/hideable part is a cheap
addition that GitHub shipped to GA.

**Sentry declares its column priority once, as breakpoints.** Columns appear widest-first —
Issue always · Last seen + Assignee at `sm` · Events at `lg` · Trend at `xl` · First seen +
Users at `2xl` · Priority at `4xl` — so the reveal order *is* the priority ranking, written
down in one place instead of re-decided per layout. Row minimum height 82px; the checkbox
appears only on hover, check, or focus-within.

**Sentry shows "matching / total" twice in every row.** Two overlapped ECharts bar series
(`barGap: '-100%'`) put total events behind matching events, and the count renders as
`12 /340`, right-aligned, `tabular-nums`, abbreviated with the full value on hover. Zeros
are hidden and the first series has a 1px minimum bar height — the same floor the trials'
`Sparkline` already uses. One header toggle rescales every sparkline in the list at once
(`24h` ↔ the selected period).

**Reviewed rows stay put.** In Sentry's For Review tab, acting on a row does not remove it;
it gets a background tint over 0.2s and holds its position. Applies directly to Pattern 1 —
dismissing an item should not reflow everything below the cursor.

**"Archive until escalating", with the actual forecast.** Sentry's default snooze wakes on a
per-issue statistical threshold rather than a timer. For an issue at least 7 days old the
bar is `max(spike, bursty)` where `spike = avg_weighted + min(max((avg + 5·std)/avg, 5), 8)
· avg` and `bursty = max_ts · min(max(2, 5·e^(−0.65·cv)), 5)`; under 7 days it is simply
`max_ts · 10`. Escalation also auto-raises priority and reverts it afterwards, and any
manual change turns the automation off for that issue. The radar equivalent — "mute this
repo until it exceeds its own baseline" — now has a shape to copy, including the detail
that a manual override must disable the automatic one.

**Priority is encoded without colour.** Sentry's priority badge is a signal-bars glyph,
3/2/1 bars for High/Medium/Low, in a muted tag. Colour stays reserved for state. The
earlier round recorded this; it is confirmed in `components/badge/groupPriority.tsx`.

**"Why am I seeing this" is a first-class, filterable field.** GitHub notifications store a
`reason` per thread (15 values in REST, 12 as `reason:` filters), show it on the row, and
upgrade it as involvement deepens (author → mention). Dismissal is reversible: Done is an
archive queue at `is:done`, and unsubscribe carries explicit wake conditions (@mention, team
mention, review request). Retention is 3 months for everything except Saved, which is
indefinite.

**Two font weights.** Sentry's dense UI ships Rubik at 400 and 500 only (mono 425/500),
sizes 11/12/14/16/20/24/32/40. Primer runs 300/400/500/600 at 12/14/16/20/32/40 with a
14px default. Neither leans on weight to carry hierarchy in a list.

**Pulse paints closed issues red.** Its split ratio bars use `bgColor-done-emphasis` purple
for merged PRs, success green for open PRs *and* new issues, and `bgColor-danger-emphasis`
red for closed issues — the same red it uses for deletions, and the opposite of the "purple
means done" convention it applies elsewhere. Every segment is a link to its filtered list.
Worth knowing mainly as a caution: even Primer's owners let a status palette drift between
surfaces. The radar's role-named tokens exist to make that drift impossible.

**Caveats.** All of this is the logged-out view: `/dashboard`, `/notifications`, `/pulls`
and `/repos` row anatomy could not be verified without an authorised session, and none was
used. The contribution-level equivalence is empirical (9 users), not a claim about GitHub's
source. `/graphs/participation` and `/pulse-*` are undocumented endpoints measured on
2026-09-24 and may change without notice.

## 8. Reconciling with the earlier round the same day

A first design pass ran earlier on 2026-09-24 under the working name **Vigil**. Its
conclusions are folded in here rather than re-derived; two points needed reconciling.

**Sweep detection — the time window is confirmed correct.** The earlier pass used "the same
headline in ≥4 repos", with no time bound, and reported four sweeps. Re-running both rules
over this data settles it:

| rule | sweeps | repos covered |
|---|---|---|
| ≥3 repos within 10 min | 2 | 22 |
| ≥3 repos within 1 hour | 2 | 22 |
| ≥3 repos within 24 hours | 2 | 22 |
| ≥4 repos, unbounded | 3 | 24 |

The window is not a tuning knob — 10 minutes, 1 hour and 24 hours give identical answers.
The only thing the unbounded rule adds is `fix: resolve CodeRabbit review findings`, spread
across 8 repos over **63 days**. That is genuine separate work, and discounting it would
wrongly mark eight repos as untouched. The time-bounded rule is kept.

**The remaining gap is the lookback, not the rule.** This pass reads 90 days of history, so
the older `chore: add pnpm supply-chain security config` and `chore: migrate pnpm security
config` sweeps the earlier pass saw are simply outside the window. They cannot distort
`lastRealCommitDaysAgo`, which is `null` for those repos either way — but a longer window
would be needed before trusting any staleness figure past 90 days.

**Carried forward from that round without re-deriving** — each of these was rejected on
evidence, and none of the three patterns built here uses them:

- **Opacity or saturation decay for staleness.** Three independent blocks: saturation,
  luminance and transparency are not separable channels (Munzner); the contrast budget runs
  out at roughly one usable step (`#1f2328` on white hits the 4.5:1 floor at opacity 0.62);
  and WCAG 1.4.3 / 1.4.11 exempt inactive components, so "faded" already officially means
  "disabled" — colliding with "neglected" and "not started".
- **A five-step colour ramp.** Adjacent steps in GitHub's own ramp are all below 3:1
  (1.19 / 1.70 / 1.41 / 2.30), and GitHub's colourblind theme does **not** remap the
  contribution-graph colours — `light_colorblind` is byte-identical to `light` there.
- **A percentage health score.** Datadog Scorecards' trap: a 400-day-dormant repo with a
  README and CI scores 7/8 and renders green.
- **Treemap or bubble packing.** Sizing by activity makes the neglected repos *smaller*,
  which inverts the goal.
- **A 2×2 matrix.** Armstrong & Brodie (IJRM 1994, n=1015): 87% of subjects using a BCG
  matrix chose the less profitable option, and a relative midline shifts as items are added.
- **Garden / tamagotchi metaphors.** Arc's "novelty tax" — a new visual language does not
  repay its cost.

**Also carried forward:** the 90-day / 6-month / 12-month thresholds converge independently
across OpenSSF Scorecard, Datadog, libraries.io, Snyk and GitHub's own OSPO `stale-repos`
action, and both a linear ramp and quantile bins break on this data (quantile q2 is `[14,14]`
— zero width, an artefact of the sweep). OpenSSF's formula is
`Maintained = min(10, 10 × (commits in 90d + maintainer-touched issues) / 12)`, with archived
scored 0 — and its own README cautions that an aggregate score says nothing about individual
behaviour, and that "lack of active maintenance is not necessarily an issue".

## 9. Known limits of this snapshot

- Commit history is capped at `first: 100` per repo over 90 days, so `realCommits90d`
  understates the busiest repos (`switch-time` shows 93 of 273 total).
- `lastRealCommitDaysAgo: null` means "no real commit inside the 90-day window", not "never".
- Issue analysis covers all 182 open issues; repo-level and search-level totals differed
  slightly (180 vs 182), likely private-repo visibility or timing.
- Linear's token values were measured from `static.linear.app/web`; `app.linear.app`
  refused the request, so they are strong but not conclusive.
- Not covered: Height, Plane, Cal.com Insights, Netlify, Coolify, Superhuman, Warp.
- Unverified and deliberately not asserted: exact GitHub contribution-graph level hexes,
  Linear's accent hex and exact row height, Sentry/Stripe/Grafana typography scales.

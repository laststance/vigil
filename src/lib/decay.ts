/**
 * Pure data logic for the per-row 13-week decay band — no JSX, no React state.
 *
 * Folded in from `_trials/pattern-2-decay-timeline/lib/decay.ts`: `classifyWeeks` and
 * `mergeRegions` are the one thing COMPARISON.md's verdict asks to carry across ("Pattern 2's
 * bot band folded into its rows"), ported here unchanged in logic. Dropped from the original
 * file: `buildRows`/`countByTemperature`/`TEMP_LABEL`/`TEMP_HINT` and the day-range formatters
 * existed to support Pattern 2's own temperature-grouped, paginated view, which this app does
 * not have — Pattern 1's `LANES` already own grouping, and COMPARISON.md explicitly rejects
 * pagination as the main view ("25 dormant repos — the actual answer — are on pages 2 and 3").
 * Kept apart from the component so the "turn a sparkline into merged bands" algorithm can be
 * read (and unit-checked) without wading through render code. Every function here is a plain
 * transform of {@link Repo} fields already defined in `./types`; nothing is invented.
 */
import type { Repo } from './types'

/** {@link Repo.sparkline} is always 13 weekly buckets — see `./types`. */
export const WEEKS = 13

/**
 * A week's classification for colour purposes.
 *
 * Deliberately four states, not a 5-level heat scale — RESEARCH.md §4 measures the GitHub
 * contribution graph collapsing 65% of days into a single intensity level, and NN/g's finding
 * that colour is not perceived as ordered is why this product encodes duration with bar
 * length instead. `bot` is not a heat level either: it is the specific claim "GitHub paints
 * this week as alive," which is a different fact from "nothing happened" (`dormant`).
 */
export type WeekState = 'active' | 'quiet' | 'dormant' | 'bot'

/** One merged run of equal consecutive week states — Grafana's `mergeValues: true`. */
export interface WeekRegion {
  state: WeekState
  /** Index of the first week in this run, 0 = oldest of the 13 buckets. */
  start: number
  len: number
}

/**
 * Converts a "days ago" figure into an index in the 13-week sparkline.
 *
 * Exists because two different fields — {@link Repo.lastRealCommitDaysAgo} and
 * {@link Repo.pushedDaysAgo} — both need to be placed on the same week axis as
 * {@link Repo.sparkline}, and the fixture only gives us the day count, not a bucket index.
 * Verified against every non-null {@link Repo.lastRealCommitDaysAgo} in
 * `data/repos.enriched.json`: `sparkline[weekIndexForDaysAgo(d)] > 0` holds for all 32 repos
 * that have one, so the 7-day bucket width the fixture actually used is reproduced exactly.
 */
export function weekIndexForDaysAgo(daysAgo: number): number {
  const idx = WEEKS - 1 - Math.floor(daysAgo / 7)
  return Math.max(0, Math.min(WEEKS - 1, idx))
}

/**
 * Classifies every week in a repo's sparkline as `active` / `quiet` / `dormant` / `bot`.
 *
 * This is the core of the pattern: it turns a bare number[] into the states a row actually
 * paints. The rule —
 *   1. any real commit that week → `active`.
 *   2. a silent week that happens *before* the last active week → `quiet`: the repo went on
 *      to commit again, so this gap did not mean the repo died.
 *   3. a silent week *after* the last active week is the decay tail. If
 *      {@link Repo.freshnessInflationDays} is large enough that a "bot +Nd" fact is worth
 *      surfacing (≥7d, the same threshold `BotInflation` used), the part of that tail up to
 *      the week of {@link Repo.pushedAt} is `bot` — this is exactly the span GitHub paints as
 *      alive even though no human touched the repo. Anything after that (if `pushedAt` itself
 *      is stale) is genuine `dormant` silence.
 * A repo with zero real commits across all 13 weeks (no `active` week at all) falls entirely
 * into case 3 with an empty "before" range, which is correct: {@link Repo.lastRealCommitDaysAgo}
 * is null for exactly these repos, and none of them carry a {@link Repo.freshnessInflationDays},
 * so they render as one uniform `dormant` band — see RESEARCH.md §8, this is "no real commit in
 * the 90-day window," not a claim the repo has never had one. Verified against the live
 * fixture: all 25 repos with `lastRealCommitDaysAgo === null` render as exactly one 13-week
 * `dormant` region, and 11 of 57 rows carry a `bot` region — both match PATTERN.md's figures.
 *
 * Called once per row by {@link WeekBand} (via `useMemo`).
 */
export function classifyWeeks(repo: Repo): WeekState[] {
  const { sparkline, freshnessInflationDays, pushedDaysAgo } = repo

  let lastActiveIdx = -1
  for (let i = sparkline.length - 1; i >= 0; i--) {
    if (sparkline[i] > 0) {
      lastActiveIdx = i
      break
    }
  }

  // Same ≥7d threshold the "bot +Nd" fact uses, so the band and that number never disagree.
  const showBot = freshnessInflationDays !== null && freshnessInflationDays >= 7
  const pushedIdx = showBot ? weekIndexForDaysAgo(pushedDaysAgo) : -1

  return sparkline.map((commits, i) => {
    if (commits > 0) return 'active'
    // A gap that a later week fills back in — the repo was still live around then.
    if (i < lastActiveIdx) return 'quiet'
    // From here on: i > lastActiveIdx (or the whole row, if it was never active this window).
    if (showBot && i <= pushedIdx) return 'bot'
    return 'dormant'
  })
}

/** Collapses consecutive equal states into wide bands — Grafana's `mergeValues: true`. */
export function mergeRegions(states: WeekState[]): WeekRegion[] {
  const regions: WeekRegion[] = []
  for (let i = 0; i < states.length; i++) {
    const prev = regions[regions.length - 1]
    if (prev && prev.state === states[i]) {
      prev.len++
    } else {
      regions.push({ state: states[i], start: i, len: 1 })
    }
  }
  return regions
}

/** Short, human label per state — used to build the band's accessible summary. */
export const STATE_LABEL: Record<WeekState, string> = {
  active: 'active',
  quiet: 'quiet',
  dormant: 'dormant',
  bot: 'bot/sweep only',
}

/** Long form, one clause per state — kept for anywhere a fuller explanation is worth the room. */
export const STATE_DESCRIPTION: Record<WeekState, string> = {
  active: 'active — real commits',
  quiet: 'quiet — no commits, repo still live',
  dormant: 'dormant — nothing since, not even a bot',
  bot: 'bot / sweep only — GitHub reads this week as alive',
}

/**
 * "13-week band, oldest to newest: 1w active, 11w bot/sweep only, 1w dormant" — the text form
 * of a band, for `title`/`aria-label` on a row where the band itself is too narrow (~128px) for
 * per-region labels. Enumerates every region rather than summarising to a fixed length: the
 * choppiest row in the live fixture (`Engage`, 10 merged regions) is exactly the row where a
 * screen-reader user needs the detail most, so truncating it would make the accessible version
 * strictly worse than the visual one instead of merely more compact.
 */
export function summarizeWeekBand(regions: WeekRegion[]): string {
  const parts = regions.map((r) => `${r.len}w ${STATE_LABEL[r.state]}`)
  return `${WEEKS}-week band, oldest to newest: ${parts.join(', ')}`
}

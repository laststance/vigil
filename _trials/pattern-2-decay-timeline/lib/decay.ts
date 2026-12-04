/**
 * Pure data logic for the Decay Timeline pattern — no JSX, no React state.
 *
 * Kept apart from the component so the "turn a sparkline into merged bands" algorithm can be
 * read (and unit-checked) without wading through render code. Every function here is a plain
 * transform of {@link Repo} fields already defined in `shared/types.ts`; nothing is invented.
 */
import { temperature, type Temperature } from '@/shared/radar'
import type { Repo } from '@/shared/types'

/** {@link Repo.sparkline} is always 13 weekly buckets — see `shared/types.ts`. */
export const WEEKS = 13

/** Grafana's state-timeline default: `perPage: 20`. */
export const PAGE_SIZE = 20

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

/** The approximate day-count span a bucket covers, for the inspector's "N–Md ago" label. */
export function weekDaysAgoRange(weekIdx: number): { start: number; end: number } {
  const start = (WEEKS - 1 - weekIdx) * 7
  return { start, end: start + 6 }
}

/**
 * Classifies every week in a repo's sparkline as `active` / `quiet` / `dormant` / `bot`.
 *
 * This is the core of the pattern: it turns a bare number[] into the states the row actually
 * paints. The rule —
 *   1. any real commit that week → `active`.
 *   2. a silent week that happens *before* the last active week → `quiet`: the repo went on
 *      to commit again, so this gap did not mean the repo died.
 *   3. a silent week *after* the last active week is the decay tail. If
 *      {@link Repo.freshnessInflationDays} is large enough that {@link BotInflation} would
 *      render (≥7d), the part of that tail up to the week of {@link Repo.pushedAt} is `bot` —
 *      this is exactly the span GitHub paints as alive even though no human touched the repo.
 *      Anything after that (if `pushedAt` itself is stale) is genuine `dormant` silence.
 * A repo with zero real commits across all 13 weeks (no `active` week at all) falls entirely
 * into case 3 with an empty "before" range, which is correct: {@link Repo.lastRealCommitDaysAgo}
 * is null for exactly these repos, and none of them carry a {@link Repo.freshnessInflationDays},
 * so they render as one uniform `dormant` band — see RESEARCH.md §8, this is "no real commit in
 * the 90-day window," not a claim the repo has never had one.
 *
 * Called once per row by {@link buildRows}.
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

  // Same ≥7d threshold {@link BotInflation} uses, so the band and the pill it renders never disagree.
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

/** A row: the repo plus whether it opens a new {@link temperature} bucket in sort order. */
export interface DecayRow {
  repo: Repo
  temp: Temperature
  isGroupStart: boolean
  states: WeekState[]
  regions: WeekRegion[]
}

const TEMP_ORDER: Record<Temperature, number> = { live: 0, slipping: 1, cold: 2, dormant: 3 }

/**
 * Sorts all repos by decay (most recently real-active first) and pre-computes each row's
 * classification once, so neither the sort nor the per-week work re-runs on every render.
 *
 * Sorting on {@link Repo.lastRealCommitDaysAgo} (nulls treated as +Infinity, i.e. sorted last)
 * reproduces {@link temperature}'s own bucket order for free, because every bucket boundary in
 * `radar.ts` is a threshold on that same field — so the array is already grouped by temperature
 * without a separate group-by pass. Called once by {@link DecayTimeline}.
 */
export function buildRows(repos: Repo[]): DecayRow[] {
  const sorted = [...repos].sort((a, b) => {
    const da = a.lastRealCommitDaysAgo ?? Number.POSITIVE_INFINITY
    const db = b.lastRealCommitDaysAgo ?? Number.POSITIVE_INFINITY
    return da - db || TEMP_ORDER[temperature(a)] - TEMP_ORDER[temperature(b)] || a.name.localeCompare(b.name)
  })

  let prevTemp: Temperature | null = null
  return sorted.map((repo) => {
    const temp = temperature(repo)
    const isGroupStart = temp !== prevTemp
    prevTemp = temp
    const states = classifyWeeks(repo)
    return { repo, temp, isGroupStart, states, regions: mergeRegions(states) }
  })
}

/** Repo count per {@link temperature} bucket, for the group-header counts. */
export function countByTemperature(rows: DecayRow[]): Record<Temperature, number> {
  const counts: Record<Temperature, number> = { live: 0, slipping: 0, cold: 0, dormant: 0 }
  for (const row of rows) counts[row.temp]++
  return counts
}

export const TEMP_LABEL: Record<Temperature, string> = {
  live: 'Live',
  slipping: 'Slipping',
  cold: 'Cold',
  dormant: 'Dormant',
}

/** Bucket boundaries copied from {@link temperature}'s own thresholds, not re-derived from data. */
export const TEMP_HINT: Record<Temperature, string> = {
  live: 'real commit ≤7d ago',
  slipping: '8–30d ago',
  cold: '31–90d ago',
  dormant: 'no real commit in 90d',
}

/** Human label for a week cell's state, used by the inspector and cell `aria-label`s. */
export const STATE_DESCRIPTION: Record<WeekState, string> = {
  active: 'active — real commits',
  quiet: 'quiet — no commits, repo still live',
  dormant: 'dormant — nothing since, not even a bot',
  bot: 'bot / sweep only — GitHub reads this week as alive',
}

/** "6–12d ago" / "this week", for the inspector's week label. Pure formatting, no lookup. */
export function weekRangeLabel(weekIdx: number): string {
  const { start, end } = weekDaysAgoRange(weekIdx)
  if (start === 0) return `this week (0–${end}d ago)`
  return `${start}–${end}d ago`
}

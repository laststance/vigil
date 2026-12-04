/**
 * Morning Delta's diff engine — pure, snapshot-agnostic, and independent of React.
 *
 * Exists because the pattern's whole premise is a diff between two snapshots, not a state
 * view (see ../PATTERN.md). Kept out of the component so the classification rules — which
 * change counts as worse, which as better, which is not news at all — can be read and
 * reasoned about without also reading JSX.
 */
import { byEscalation, isFallingOut, relDays, temperature, type Temperature } from '@/shared/radar'
import type { RadarSnapshot, Repo } from '@/shared/types'

/** One flagged repo: which way it moved, in plain words, plus the number that proves it. */
export interface ChangeRow {
  repo: Repo
  direction: 'worse' | 'better'
  /** Which check produced this row — used only to pick a per-mechanism tooltip, never shown raw. */
  mechanism: 'temperature' | 'isFallingOut' | 'inflation'
  description: string
  fromLabel: string
  toLabel: string
}

export interface MorningDeltaResult {
  worse: ChangeRow[]
  better: ChangeRow[]
  /** Repos with no threshold crossing — real objects, not just a count, so `u` can list them. */
  unchanged: Repo[]
  /** True when nothing crossed a threshold: the common case the empty state is designed for. */
  quiet: boolean
}

/**
 * How many days of GitHub-reported freshness have to be fake before it is newsworthy.
 *
 * Reused from research, not invented here: matches `BotInflation`'s default threshold in
 * shared/primitives.tsx and the "freshness inflated ≥7 days" metric in RESEARCH.md §1 (18
 * repos crossed it 7 days ago, 11 do today — this file reproduces that count from data rather
 * than repeating it as a hardcoded string). `temperature()` and `isFallingOut()` already carry
 * their own thresholds (7/30/90d, and `FALLING_OUT_THRESHOLD_DAYS`) inside shared/radar.ts, so
 * those are reused as-is below — this is the one dimension that did not already own a constant.
 */
const FRESHNESS_INFLATION_DAYS = 7

/** Ordinal so a temperature() change can be judged worse/better without hardcoding which pair. */
const TEMPERATURE_ORDER: Record<Temperature, number> = { live: 0, slipping: 1, cold: 2, dormant: 3 }

/**
 * Classifies one repo's change between two snapshots, or returns `null` when nothing crossed
 * a threshold worth a headline.
 *
 * Called once per repo present in both snapshots, from {@link computeMorningDelta}. Checks
 * three independent mechanisms in priority order and returns on the first hit, so a repo that
 * both changed temperature bucket *and* ticked its inflation gap is reported once, by its
 * biggest story — one clause per row, not a list of clauses.
 */
function classifyRepo(prevRepo: Repo, curRepo: Repo): ChangeRow | null {
  const prevTemp = temperature(prevRepo)
  const curTemp = temperature(curRepo)

  // Mechanism 1 — temperature() bucket transition. Subsumes both example phrasings from the
  // brief: "crossed 30 days without a real commit" is exactly the slipping→cold boundary, and
  // "moved from live to slipping" is the live→slipping boundary. Both already live inside
  // temperature()'s 7/30/90d thresholds, so one check covers every boundary at once.
  if (prevTemp !== curTemp) {
    const worse = TEMPERATURE_ORDER[curTemp] > TEMPERATURE_ORDER[prevTemp]
    return {
      repo: curRepo,
      direction: worse ? 'worse' : 'better',
      mechanism: 'temperature',
      description: worse ? `cooled from ${prevTemp} to ${curTemp}` : `warmed from ${prevTemp} to ${curTemp}`,
      fromLabel: relDays(prevRepo.lastRealCommitDaysAgo),
      toLabel: relDays(curRepo.lastRealCommitDaysAgo),
    }
  }

  // Mechanism 2 — isFallingOut() flip. Catches drift *inside* a bucket: four repos this week
  // crossed FALLING_OUT_THRESHOLD_DAYS while staying "slipping" the whole time, which mechanism
  // 1 alone would miss entirely. This is the narrow band shared/radar.ts calls "the whole product".
  const prevFalling = isFallingOut(prevRepo)
  const curFalling = isFallingOut(curRepo)
  if (prevFalling !== curFalling) {
    // Direction follows the real staleness delta, not the boolean's polarity — isFallingOut can
    // also flip *off* because pushedDaysAgo drifted past 21 (the repo went fully quiet, bots
    // included) rather than because someone made a fresh commit, and that is not an improvement.
    const prevDays = prevRepo.lastRealCommitDaysAgo ?? Number.POSITIVE_INFINITY
    const curDays = curRepo.lastRealCommitDaysAgo ?? Number.POSITIVE_INFINITY
    const worse = curDays > prevDays
    return {
      repo: curRepo,
      direction: worse ? 'worse' : 'better',
      mechanism: 'isFallingOut',
      description: worse ? 'started falling out of the live cluster' : 'pulled back from the falling-out band',
      fromLabel: relDays(prevRepo.lastRealCommitDaysAgo),
      toLabel: relDays(curRepo.lastRealCommitDaysAgo),
    }
  }

  // Mechanism 3 — freshness-inflation crossing. The only one of the three tracked dimensions
  // that did not already own a shared threshold, hence the local FRESHNESS_INFLATION_DAYS above.
  const prevInflated = (prevRepo.freshnessInflationDays ?? 0) >= FRESHNESS_INFLATION_DAYS
  const curInflated = (curRepo.freshnessInflationDays ?? 0) >= FRESHNESS_INFLATION_DAYS
  if (prevInflated !== curInflated) {
    const worse = curInflated && !prevInflated
    return {
      repo: curRepo,
      direction: worse ? 'worse' : 'better',
      mechanism: 'inflation',
      description: worse ? 'pushedAt started overstating freshness' : 'pushedAt stopped overstating freshness',
      fromLabel: `+${prevRepo.freshnessInflationDays ?? 0}d`,
      toLabel: `+${curRepo.freshnessInflationDays ?? 0}d`,
    }
  }

  return null
}

/**
 * Builds the whole Morning Delta view model from two snapshots, keyed by repo name.
 *
 * Called once, at module scope in `components/MorningDelta.tsx` — both snapshots are static
 * imports that never change at runtime, so the result is a constant, not state: no `useEffect`,
 * no `useMemo`, just a value computed the moment the module loads.
 */
export function computeMorningDelta(prev: RadarSnapshot, cur: RadarSnapshot): MorningDeltaResult {
  const prevByName = new Map(prev.repos.map((r) => [r.name, r]))
  const worse: ChangeRow[] = []
  const better: ChangeRow[] = []
  const unchanged: Repo[] = []

  for (const curRepo of cur.repos) {
    const prevRepo = prevByName.get(curRepo.name)
    // No baseline for this exact repo — it did not exist in the rewound snapshot, so it cannot
    // be diffed and is not news. Does not happen in the committed 57/57 fixture, but a repo
    // created inside the lookback window should fall here rather than fabricate a "before".
    if (!prevRepo) {
      unchanged.push(curRepo)
      continue
    }
    const change = classifyRepo(prevRepo, curRepo)
    if (!change) {
      unchanged.push(curRepo)
      continue
    }
    ;(change.direction === 'worse' ? worse : better).push(change)
  }

  // Sentry's own escalation ranking: worst thing to look at first.
  worse.sort((a, b) => byEscalation(a.repo, b.repo))
  // No equivalent "how urgent" score exists for an improvement, so keep this list stable and
  // scannable rather than implying a ranking that isn't backed by anything.
  better.sort((a, b) => a.repo.name.localeCompare(b.repo.name))

  return { worse, better, unchanged, quiet: worse.length === 0 && better.length === 0 }
}

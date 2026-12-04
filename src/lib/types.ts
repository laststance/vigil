/**
 * Shape of `data/repos.enriched.json`, the single fixture the app renders.
 *
 * Exists so the derivation layer (`vigil.ts`, `triageModel.ts`, `decay.ts`) and the components
 * cannot quietly disagree about what a signal means — ported unchanged from
 * `_trials/shared/types.ts`, which three separate pattern trials all rendered against.
 */

/** Four states, because a red/green pair cannot express "no checks" or "pending for 284 days". */
export type CiState = 'pass' | 'fail' | 'stuck' | 'unknown'

export interface StuckCheck {
  name: string
  ageDays: number
}

export interface RepoCi {
  state: CiState
  /** Total checks on the default branch HEAD. `0` means none are configured. */
  total: number
  /** Names of failing checks — "1 of 8 failing: lint" must not read like "1 of 1: Build". */
  failing: string[]
  stuck: StuckCheck[]
  /**
   * Dependabot's own update job failing. Kept apart from `state` because the build is fine;
   * merging the two would claim a repo is broken when only its automation is.
   */
  automationFailing: { workflow: string; ageDays: number }[]
  /** False in a rewound snapshot: GitHub only reports CI as of now, so this was unknowable. */
  reconstructed: boolean
}

export interface WaitingIssue {
  number: number
  title: string
  author: string
  url: string
}

export interface RepoIssues {
  /** Raw count. 172 of the org's 182 are self-authored, so this number is mostly noise. */
  open: number
  /** Opened by someone who is neither Raphtalia (either account) nor a bot. */
  external: number
  /** Of those, the ones with no maintainer reply at all. */
  unanswered: number
  oldestDays: number | null
  oldest: WaitingIssue | null
  /** False in a rewound snapshot — reply history is not retrievable as-of a past date. */
  reconstructed: boolean
}

export interface Repo {
  name: string
  url: string
  description: string | null
  isPrivate: boolean
  language: string | null
  topics: string[]
  stars: number

  /** Moves when a bot merges a dependency bump. Never sort by this. */
  pushedAt: string
  pushedDaysAgo: number
  /** Last commit that was a human, not a dependency chore, and not part of an org sweep. */
  lastRealCommitAt: string | null
  /** `null` means "no real commit inside the 90-day window", not "never". */
  lastRealCommitDaysAgo: number | null
  lastRealCommitHeadline: string | null
  /** Days of apparent freshness that come from bots and sweeps rather than work. */
  freshnessInflationDays: number | null

  commits90d: number
  /** Capped by the 100-commit fetch window, so it understates the busiest repos. */
  realCommits90d: number
  /** 13 weekly buckets of real commits, oldest first. */
  sparkline: number[]
  /** Headlines of org-wide sweeps this repo was caught by. */
  sweptBy: string[]

  ci: RepoCi
  issues: RepoIssues
  prs: { open: number; external: number; draft: number; reconstructed: boolean }
  latestRelease: { tag: string; daysAgo: number } | null
}

export interface Sweep {
  headline: string
  repoCount: number
  spanSeconds: number
  at: string
  repos: string[]
}

export interface VigilSnapshot {
  generatedAt: string
  /** 0 for the live snapshot; >0 when the clock was rewound to rebuild an earlier state. */
  asOfDaysAgo: number
  org: string
  self: string[]
  weeks: number
  sweeps: Sweep[]
  repos: Repo[]
}

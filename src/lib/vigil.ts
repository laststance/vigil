/**
 * Shared selectors over the snapshot.
 *
 * Ported from `_trials/shared/radar.ts` unchanged except for the fixture import path (the
 * enriched JSON now lives at the app root's `data/`, aliased as `@data`, rather than beside the
 * trial harness root). Every lane definition lives here rather than inside a component, so the
 * app's one surface and any future view share one opinion of what "needs attention" means.
 */
import snapshot from '@data/repos.enriched.json'

import type { VigilSnapshot, Repo } from './types'

export const vigil = snapshot as unknown as VigilSnapshot
export const repos = vigil.repos

/** Datadog's Reliability lens: a named rule whose membership *is* "something is wrong". */
export interface Lane {
  id: string
  title: string
  /** What an empty lane means — shown instead of the rows when nothing matches. */
  emptyLabel: string
  tone: 'fail' | 'waiting' | 'bot' | 'unknown' | 'stuck'
  match: (r: Repo) => boolean
}

export const LANES: Lane[] = [
  {
    id: 'build-red',
    title: 'Build red',
    emptyLabel: 'Every build is green',
    tone: 'fail',
    match: (r) => r.ci.state === 'fail',
  },
  {
    id: 'waiting',
    title: 'Someone is waiting',
    emptyLabel: 'Nobody is waiting on a reply',
    tone: 'waiting',
    match: (r) => r.issues.unanswered > 0 || r.prs.external > 0,
  },
  {
    id: 'automation-red',
    title: 'Automation broken',
    emptyLabel: 'Dependabot is running everywhere',
    tone: 'bot',
    match: (r) => r.ci.automationFailing.length > 0,
  },
  {
    id: 'ci-blind',
    title: 'CI blind',
    emptyLabel: 'Every repo reports a build state',
    tone: 'unknown',
    match: (r) => r.ci.state === 'unknown' || r.ci.state === 'stuck',
  },
]

/**
 * Repos that look maintained but are not — the band between the live and cold clusters.
 *
 * This is the whole product. `create-react-app-vite` reads "pushed yesterday" while its last
 * real commit was 29 days ago and 99% of its recent traffic is bots; no GitHub view says so.
 * Excluded from the lanes above because nothing is broken, which is exactly why it hides.
 */
export const FALLING_OUT_THRESHOLD_DAYS = 21

export function isFallingOut(r: Repo): boolean {
  if (r.lastRealCommitDaysAgo === null) return false
  if (r.lastRealCommitDaysAgo < FALLING_OUT_THRESHOLD_DAYS) return false
  // Only interesting while something still moves — a repo nobody pushes to is just cold.
  return r.pushedDaysAgo <= 21
}

export function laneMembers(lane: Lane): Repo[] {
  return repos.filter(lane.match)
}

/** Union of every lane plus the falling-out band: the rows worth a screen today. */
export function needsAttention(): Repo[] {
  const seen = new Set<string>()
  const out: Repo[] = []
  for (const lane of LANES) {
    for (const r of laneMembers(lane)) {
      if (seen.has(r.name)) continue
      seen.add(r.name)
      out.push(r)
    }
  }
  for (const r of repos.filter(isFallingOut)) {
    if (seen.has(r.name)) continue
    seen.add(r.name)
    out.push(r)
  }
  return out
}

export function quietRepos(): Repo[] {
  const loud = new Set(needsAttention().map((r) => r.name))
  return repos.filter((r) => !loud.has(r.name))
}

export type Temperature = 'live' | 'slipping' | 'cold' | 'dormant'

/**
 * Buckets by real human activity, not by `pushedAt`.
 *
 * Fixed thresholds (7/30/90d), not distribution-derived bins — RESEARCH.md §1 confirms the org
 * is not bimodal on real-commit recency (the 8–29 day band alone holds 17 repos) but keeps the
 * fixed cuts anyway: they are external, stable conventions (OpenSSF/Datadog/libraries.io), and
 * both a linear ramp and quantile bins break on this data (quantile q2 was `[14, 14]`, width 0).
 */
export function temperature(r: Repo): Temperature {
  const d = r.lastRealCommitDaysAgo
  if (d === null) return 'dormant'
  if (d <= 7) return 'live'
  if (d <= 30) return 'slipping'
  if (d <= 90) return 'cold'
  return 'dormant'
}

/**
 * Sentry's `is:escalating` ported: not "worst" and not "newest", but *changing for the worse*.
 *
 * Ranks what to look at first. Without a stored previous snapshot this is a proxy — the
 * standing conditions that would have produced an escalation.
 */
export function escalationScore(r: Repo): number {
  let score = 0
  if (r.ci.state === 'fail') score += 40
  // A red build on a repo being actively worked is worth more than one nobody will see.
  if (r.ci.state === 'fail' && r.pushedDaysAgo <= 3) score += 25
  if (r.issues.unanswered > 0) score += 35 + Math.min(20, (r.issues.oldestDays ?? 0) / 40)
  if (r.prs.external > 0) score += 20
  if (isFallingOut(r)) score += 15 + Math.min(15, (r.freshnessInflationDays ?? 0) / 4)
  if (r.ci.automationFailing.length) score += 12
  if (r.ci.state === 'stuck') score += 10
  return Math.round(score)
}

export const byEscalation = (a: Repo, b: Repo) => escalationScore(b) - escalationScore(a)

/** "17d", "3mo", "—" — GitHub-style relative age with no unit ambiguity at a glance. */
export function relDays(days: number | null): string {
  if (days === null) return '—'
  if (days === 0) return 'today'
  if (days < 30) return `${days}d`
  if (days < 365) return `${Math.round(days / 30)}mo`
  return `${(days / 365).toFixed(1)}y`
}

export function ciLabel(r: Repo): string {
  const { ci } = r
  if (ci.state === 'pass') return `${ci.total} checks green`
  if (ci.state === 'fail') return `${ci.failing.length} of ${ci.total} failing: ${ci.failing.slice(0, 2).join(', ')}`
  if (ci.state === 'stuck') return `${ci.stuck[0]?.name} pending ${ci.stuck[0]?.ageDays}d`
  return 'no checks configured'
}

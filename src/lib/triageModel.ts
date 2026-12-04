/**
 * Pure derivation layer for the Triage Lanes surface.
 *
 * Kept free of JSX so the lane-partitioning and reason-text logic can be reasoned about
 * without a renderer — `components/TriageLanes.tsx` is the only consumer, and it turns this
 * data into rows. Ported from `_trials/pattern-1-triage-lanes/lib/triageModel.ts` unchanged
 * except for import paths (`shared/*` now lives at `./vigil` / `./types` / `../components/
 * primitives`, all under `src/`).
 *
 * Everything here is a thin layer over `./vigil`. Per that module's own contract, consumers
 * "show, group or hide lanes; they do not redefine them" — `needsAttention()` and
 * `quietRepos()` are called verbatim below. The only thing added here is the per-lane
 * partition that those two flat lists intentionally don't expose (see `homeSectionId`).
 */
import {
  LANES,
  byEscalation,
  ciLabel,
  isFallingOut,
  needsAttention,
  quietRepos,
  relDays,
  type Lane,
} from './vigil'
import { TONE } from '../components/primitives'
import type { Repo } from './types'

/**
 * Id for the fifth section. Not a `Lane` — falling-out has no single boolean column to point
 * at, just a gap between two dates (`pushedAt` vs the last real commit), so it lives beside
 * `LANES` rather than inside it.
 */
export const FALLING_OUT_ID = 'falling-out'
/** Deliberately reads as a diagnosis, not a label — this is the band the product exists for. */
export const FALLING_OUT_TITLE = "Looks maintained — isn't"
export const FALLING_OUT_EMPTY_LABEL = 'Every fresh-looking repo is actually fresh'

/** One lane (or the falling-out band) a repo also matches, beyond the one it is filed under. */
export interface ExtraTag {
  id: string
  title: string
  tone: string
}

export interface AttentionRow {
  repo: Repo
  /** Lane id, or `FALLING_OUT_ID` — which section actually rendered this row. */
  sectionId: string
  /** The one-line reason this repo is on the board, e.g. "1 of 9 failing: lint". */
  reason: string
  extras: ExtraTag[]
}

export interface LaneSection {
  lane: Lane
  rows: AttentionRow[]
}

export interface Board {
  laneSections: LaneSection[]
  fallingOut: AttentionRow[]
  quiet: Repo[]
  totalAttention: number
  totalQuiet: number
}

/**
 * Which section a repo landed in, re-derived rather than tracked during a walk.
 *
 * `needsAttention()` de-dupes across `LANES` (first match wins) and then the falling-out
 * band, but only returns the flat result. Re-checking `LANES` in the same order reproduces
 * its internal decision exactly: if some lane matches, that first match is where
 * `needsAttention()`'s own seen-set would have placed it; if none does, the repo can only be
 * in the output via `isFallingOut`.
 */
function homeSectionId(r: Repo): string {
  return LANES.find((lane) => lane.match(r))?.id ?? FALLING_OUT_ID
}

/**
 * `@user waiting 762d` when the author is known, `N people waiting 762d` when it is not, or the
 * rarer PR-only match this lane's `match()` also allows.
 */
function waitingReason(r: Repo): string {
  const { issues, prs } = r
  if (issues.unanswered > 0 && issues.oldest) {
    // Raw day count, not `relDays()` — the precision is the point (762, not "2y").
    return `@${issues.oldest.author} waiting ${issues.oldestDays}d`
  }
  // Count-only fallback for when `oldest` is redacted but `unanswered` is still > 0 — today
  // that is the public build only (the generator nulls `oldest` there but keeps `unanswered`/
  // `oldestDays` intact, so the duration can render without naming the author). A rewound
  // historical snapshot never reaches this branch: `enrich.mjs` zeroes `unanswered` itself for
  // history, since reply state cannot be reconstructed as of a past date either — it falls
  // through to the generic "waiting on a reply" below, same as before this fallback existed.
  if (issues.unanswered > 0) {
    const who = issues.unanswered === 1 ? 'person' : 'people'
    return `${issues.unanswered} ${who} waiting ${issues.oldestDays}d`
  }
  if (prs.external > 0) {
    return `${prs.external} external PR${prs.external === 1 ? '' : 's'} open`
  }
  // Defensive only: the lane's match() has no third branch today.
  return 'waiting on a reply'
}

/** "Dependabot Updates failing 92d" — the update job's own age, not the repo's build state. */
function automationReason(r: Repo): string {
  const jobs = r.ci.automationFailing
  const names = Array.from(new Set(jobs.map((j) => j.workflow))).slice(0, 2)
  const maxAge = Math.max(...jobs.map((j) => j.ageDays))
  return `${names.join(', ')} failing ${maxAge}d`
}

/** "pushed 1d · last real commit 29d" — the gap a bot-inflated band renders visually, spelled out. */
function fallingOutReason(r: Repo): string {
  return `pushed ${relDays(r.pushedDaysAgo)} · last real commit ${relDays(r.lastRealCommitDaysAgo)}`
}

/** Dispatches on section id. `ciLabel` already renders "1 of 9 failing: lint" / stuck / unconfigured text. */
function reasonFor(sectionId: string, r: Repo): string {
  if (sectionId === FALLING_OUT_ID) return fallingOutReason(r)
  if (sectionId === 'waiting') return waitingReason(r)
  if (sectionId === 'automation-red') return automationReason(r)
  // build-red and ci-blind both reduce to "what does the CI dot actually mean".
  return ciLabel(r)
}

/** Lanes (and the falling-out band) this repo *also* matches, beyond the one it is filed under. */
function extraTagsFor(homeId: string, r: Repo): ExtraTag[] {
  const tags: ExtraTag[] = []
  for (const lane of LANES) {
    if (lane.id === homeId) continue
    if (lane.match(r)) tags.push({ id: lane.id, title: lane.title, tone: TONE[lane.tone] })
  }
  // A repo filed under a lane can still be quietly falling out at the same time — that overlap
  // is exactly how `create-react-app-vite` (home: waiting) and `lcn-registry` (home:
  // automation-red) show up in this snapshot.
  if (homeId !== FALLING_OUT_ID && isFallingOut(r)) {
    tags.push({ id: FALLING_OUT_ID, title: FALLING_OUT_TITLE, tone: TONE.bot })
  }
  return tags
}

function toRow(sectionId: string, repo: Repo): AttentionRow {
  return { repo, sectionId, reason: reasonFor(sectionId, repo), extras: extraTagsFor(sectionId, repo) }
}

/**
 * Builds the whole board from the shared snapshot.
 *
 * Called once per mount from a `useMemo` in `TriageLanes` — the underlying data is a static
 * JSON import that cannot change without a page reload, so this never needs to re-run on its
 * own; it only re-renders because the keyboard cursor or the quiet disclosure changed, neither
 * of which affects the board's contents.
 */
export function buildBoard(): Board {
  const attention = needsAttention()
  const bySection = new Map<string, Repo[]>()
  for (const r of attention) {
    const id = homeSectionId(r)
    const list = bySection.get(id)
    if (list) list.push(r)
    else bySection.set(id, [r])
  }

  const laneSections: LaneSection[] = LANES.map((lane) => ({
    lane,
    // Escalation, not arrival order — RESEARCH.md §6.2: rank by what got worse, not by severity.
    rows: (bySection.get(lane.id) ?? []).sort(byEscalation).map((r) => toRow(lane.id, r)),
  }))

  const fallingOut = (bySection.get(FALLING_OUT_ID) ?? [])
    .sort(byEscalation)
    .map((r) => toRow(FALLING_OUT_ID, r))

  // Nothing to escalate here by definition, so alphabetical — a reference list, not a queue.
  const quiet = [...quietRepos()].sort((a, b) => a.name.localeCompare(b.name))

  return { laneSections, fallingOut, quiet, totalAttention: attention.length, totalQuiet: quiet.length }
}

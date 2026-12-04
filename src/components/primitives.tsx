/**
 * Presentation atoms shared across the app.
 *
 * Ported from `_trials/shared/primitives.tsx` unchanged. Kept deliberately small: anything
 * that encodes a *layout* decision belongs to a feature component — these only encode the
 * colour-role and number-formatting rules RESEARCH.md settled, so no view wins by having
 * nicer dots.
 */
import type { CSSProperties, ReactNode } from 'react'

import type { CiState, Repo } from '../lib/types'

const CI_TOKEN: Record<CiState, string> = {
  pass: 'var(--color-status-pass)',
  fail: 'var(--color-status-fail)',
  stuck: 'var(--color-status-stuck)',
  unknown: 'var(--color-status-unknown)',
}

const CI_GLYPH: Record<CiState, string> = { pass: '✓', fail: '✕', stuck: '⏸', unknown: '·' }

/**
 * A CI state as one glyph.
 *
 * `unknown` renders in the neutral token rather than a fourth hue — OpenStatus's rule, so
 * "no checks configured" reads as absence rather than as a third kind of alarm.
 */
export function CiDot({ state, title }: { state: CiState; title?: string }) {
  return (
    <span
      aria-label={state}
      title={title}
      className="inline-flex w-4 shrink-0 justify-center font-mono text-mini leading-none"
      style={{ color: CI_TOKEN[state] }}
    >
      {CI_GLYPH[state]}
    </span>
  )
}

/**
 * Thirteen weekly buckets of real commits, drawn as bar length.
 *
 * Length, not colour intensity — NN/g is explicit that people do not perceive colour as
 * ordered, and the measured GitHub contribution graph collapses 65% of days into one level.
 * A zero week is a visible 1px floor so a gap reads as "nothing happened", not "no data".
 */
export function Sparkline({
  values,
  height = 18,
  barWidth = 4,
  tone = 'var(--color-fg-3)',
}: {
  values: number[]
  height?: number
  barWidth?: number
  tone?: string
}) {
  const peak = Math.max(1, ...values)
  return (
    <span className="inline-flex items-end gap-px" style={{ height }} aria-hidden>
      {values.map((v, i) => (
        <span
          key={i}
          style={{
            width: barWidth,
            height: v === 0 ? 1 : Math.max(2, Math.round((v / peak) * height)),
            background: v === 0 ? 'var(--color-line-strong)' : tone,
          }}
        />
      ))}
    </span>
  )
}

export function RepoName({ repo, className = '' }: { repo: Repo; className?: string }) {
  return (
    <a
      href={repo.url}
      target="_blank"
      rel="noreferrer"
      className={`truncate font-mono text-small text-fg-1 hover:underline ${className}`}
    >
      {repo.name}
    </a>
  )
}

/**
 * The gap between what GitHub shows and what actually happened.
 *
 * Rendered only when it is large enough to mislead — on `lcn-registry` that is 81 days of
 * bot-generated freshness, which is the single fact this product exists to surface.
 */
export function BotInflation({ repo, threshold = 7 }: { repo: Repo; threshold?: number }) {
  const gap = repo.freshnessInflationDays
  if (gap === null || gap < threshold) return null
  return (
    <span
      className="rounded-control px-1 font-mono text-micro"
      style={{ color: 'var(--color-status-bot)', background: 'color-mix(in oklab, var(--color-status-bot) 12%, transparent)' }}
      title={`GitHub says ${repo.pushedDaysAgo}d — the last real commit was ${repo.lastRealCommitDaysAgo}d ago`}
    >
      bot +{gap}d
    </span>
  )
}

export function Pill({
  children,
  tone = 'var(--color-fg-3)',
  soft,
  title,
}: {
  children: ReactNode
  tone?: string
  soft?: string
  title?: string
}) {
  const style: CSSProperties = {
    color: tone,
    background: soft ?? `color-mix(in oklab, ${tone} 12%, transparent)`,
  }
  return (
    <span title={title} className="rounded-control px-1.5 py-px font-mono text-micro whitespace-nowrap" style={style}>
      {children}
    </span>
  )
}

/** Section heading with a count, the way Linear labels grouped lists. */
export function LaneHeader({ title, count, tone, hint }: { title: string; count: number; tone?: string; hint?: string }) {
  return (
    <div className="flex items-baseline gap-2 px-3 py-1.5">
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: tone ?? 'var(--color-fg-4)' }} />
      <span className="text-mini font-medium text-fg-2">{title}</span>
      <span className="font-mono text-mini text-fg-4">{count}</span>
      {hint ? <span className="ml-auto text-micro text-fg-4">{hint}</span> : null}
    </div>
  )
}

export const TONE: Record<string, string> = {
  fail: 'var(--color-status-fail)',
  waiting: 'var(--color-status-waiting)',
  bot: 'var(--color-status-bot)',
  unknown: 'var(--color-status-unknown)',
  stuck: 'var(--color-status-stuck)',
  pass: 'var(--color-status-pass)',
}

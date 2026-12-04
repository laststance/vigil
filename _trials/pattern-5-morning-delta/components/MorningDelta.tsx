/**
 * Morning Delta — a diff between two snapshots, not a state view.
 *
 * Modelled on Sentry's `is:escalating` (a derivative, not a level: "getting worse", never
 * simply "bad" or "new") and on Linear's decaying health icon, where an "On track" project
 * fades to a dashed outline, then grey, then "Update missing" — a stale green cannot look
 * fresh. The other trial patterns answer "how is the org right now"; this one answers "what
 * changed since the last time someone looked", meant to be read once each morning next to
 * the user's existing briefing, not watched.
 *
 * Rendered by `app/main.tsx` inside its pattern switcher, full width, inside the harness's
 * own scrolling flex container (`<main className="min-h-0 flex-1 overflow-auto">`) — this
 * component manages its own content only, never its own height or scrolling.
 */
import { useEffect, useMemo, useState } from 'react'

import prevSnapshotRaw from '@/data/repos.enriched.prev.json'
import { LaneHeader, RepoName, TONE } from '@/shared/primitives'
import { FALLING_OUT_THRESHOLD_DAYS, radar, relDays, temperature } from '@/shared/radar'
import type { RadarSnapshot, Repo } from '@/shared/types'
import { computeMorningDelta, type ChangeRow } from '@/pattern-5-morning-delta/lib/diff'

/** Cast the same way shared/radar.ts casts the live snapshot — there is no schema check at import time. */
const prevRadar = prevSnapshotRaw as unknown as RadarSnapshot

/**
 * Computed once at module load, not per render: both snapshots are static JSON imports that
 * never change while the app is running, so this is a constant, never `useState`/`useEffect`.
 */
const MORNING_DELTA = computeMorningDelta(prevRadar, radar)

/** One entry in the flat, keyboard-navigable row list: every worse/better row, plus unchanged rows once opened. */
interface Row {
  repo: Repo
  kind: 'worse' | 'better' | 'unchanged'
}

/**
 * Only the 7-day rewind (`data/repos.enriched.prev.json`) exists on disk today. Vite resolves
 * ESM imports statically, so a 14/30-day file cannot be wired up until it actually exists —
 * this deliberately does not attempt a dynamic import that would silently 404 into a blank view.
 */
const AVAILABLE_LOOKBACK_DAYS = 7
const LOOKBACK_OPTIONS = [7, 14, 30] as const

/** Matches the "YYYY-MM-DD HH:mm" + "Z" convention app/main.tsx already uses for its header clock. */
function formatSnapshotStamp(iso: string): string {
  return `${new Date(iso).toISOString().slice(0, 16).replace('T', ' ')}Z`
}

/**
 * Morning Delta view. See the file header for the product idea; see `../lib/diff.ts` for how
 * "worse" / "better" / "unchanged" are actually decided from the two committed snapshots.
 */
export function MorningDelta() {
  const [cursor, setCursor] = useState(0)
  const [unchangedOpen, setUnchangedOpen] = useState(false)

  // Derived, not stored: the navigable row list is a pure function of the (constant) diff and
  // the one bit of UI state that changes its length, so there is nothing to keep in sync here.
  const rows = useMemo((): Row[] => {
    const list: Row[] = [
      ...MORNING_DELTA.worse.map((c) => ({ repo: c.repo, kind: 'worse' as const })),
      ...MORNING_DELTA.better.map((c) => ({ repo: c.repo, kind: 'better' as const })),
    ]
    // Unchanged rows only join the cursor once the disclosure is open — collapsed, they are a
    // count, not 40 individually-navigable rows nobody asked to see.
    if (unchangedOpen) {
      list.push(...MORNING_DELTA.unchanged.map((repo) => ({ repo, kind: 'unchanged' as const })))
    }
    return list
  }, [unchangedOpen])

  // The only effect in this component, exactly as scoped: a global key listener for the
  // j/k/enter/u row cursor. Re-subscribes whenever the cursor or row list changes so the
  // closure always opens the right repo and never walks off either end of the list.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null
      // Do not steal keystrokes from a focused form control elsewhere in the harness.
      if (target && /^(input|textarea|select)$/i.test(target.tagName)) return

      if (e.key === 'j') {
        e.preventDefault()
        setCursor((c) => Math.min(rows.length - 1, c + 1))
      } else if (e.key === 'k') {
        e.preventDefault()
        setCursor((c) => Math.max(0, c - 1))
      } else if (e.key === 'u') {
        e.preventDefault()
        setUnchangedOpen((v) => !v)
      } else if (e.key === 'Enter') {
        const row = rows[cursor]
        if (row) window.open(row.repo.url, '_blank', 'noopener,noreferrer')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [rows, cursor])

  // GitHub only reports CI state, issue replies and PR activity as of now, never as of a past
  // date, so the rewound baseline has none of the three. Checked from the data rather than
  // assumed, so this note retires itself the day a second real snapshot makes them diffable.
  const ciHasNoBaseline = prevRadar.repos.every((r) => !r.ci.reconstructed)
  const issuesHaveNoBaseline = prevRadar.repos.every((r) => !r.issues.reconstructed)
  const prsHaveNoBaseline = prevRadar.repos.every((r) => !r.prs.reconstructed)

  return (
    <div className="w-full pb-4">
      <div className="border-b border-line px-3 py-2">
        <h1 className="text-small font-medium text-fg-1">Morning Delta</h1>
        <p className="text-mini text-fg-3">
          What changed between {formatSnapshotStamp(prevRadar.generatedAt)} and {formatSnapshotStamp(radar.generatedAt)}.
        </p>
      </div>

      {(ciHasNoBaseline || issuesHaveNoBaseline || prsHaveNoBaseline) && (
        <p className="border-b border-line px-3 py-2 text-micro text-fg-4">
          No baseline yet for CI state, issue replies, or PR activity — GitHub reports all three only
          as of now, never as of a past date, so the rewound snapshot has none to diff against. They
          start being detectable from the next stored snapshot onward; shown here as absent, never as
          "no change".
        </p>
      )}

      {MORNING_DELTA.quiet ? (
        // The common case this pattern is designed for: say so once, do not pad the screen.
        <p className="px-3 py-3 text-mini text-fg-3">
          Nothing crossed a threshold since the last snapshot.
        </p>
      ) : (
        <>
          {MORNING_DELTA.worse.length > 0 && (
            <section>
              <LaneHeader title="↘ worse" count={MORNING_DELTA.worse.length} tone={TONE.fail} hint="ordered by escalation" />
              {MORNING_DELTA.worse.map((change, i) => (
                <ChangeRowView key={change.repo.name} change={change} active={i === cursor} onSelect={() => setCursor(i)} />
              ))}
            </section>
          )}
          {MORNING_DELTA.better.length > 0 && (
            <section>
              <LaneHeader title="↗ better" count={MORNING_DELTA.better.length} tone={TONE.pass} hint="alphabetical" />
              {MORNING_DELTA.better.map((change, i) => {
                const idx = MORNING_DELTA.worse.length + i
                return (
                  <ChangeRowView key={change.repo.name} change={change} active={idx === cursor} onSelect={() => setCursor(idx)} />
                )
              })}
            </section>
          )}
        </>
      )}

      <section>
        <button
          onClick={() => setUnchangedOpen((v) => !v)}
          className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-mini text-fg-3 hover:text-fg-2"
        >
          <span className="w-3 font-mono text-fg-4" aria-hidden>
            {unchangedOpen ? '▾' : '▸'}
          </span>
          <span>unchanged</span>
          <span className="font-mono text-fg-4">{MORNING_DELTA.unchanged.length}</span>
          <span className="ml-auto text-micro text-fg-4">press u</span>
        </button>
        {unchangedOpen &&
          MORNING_DELTA.unchanged.map((repo, i) => {
            const idx = MORNING_DELTA.worse.length + MORNING_DELTA.better.length + i
            return <UnchangedRowView key={repo.name} repo={repo} active={idx === cursor} onSelect={() => setCursor(idx)} />
          })}
      </section>

      <footer className="sticky bottom-0 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line bg-canvas px-3 py-1.5 text-micro text-fg-4">
        <span>baseline {formatSnapshotStamp(prevRadar.generatedAt)}</span>
        <span>now {formatSnapshotStamp(radar.generatedAt)}</span>
        <span className="flex items-center gap-1">
          lookback
          {LOOKBACK_OPTIONS.map((days) => {
            const available = days === AVAILABLE_LOOKBACK_DAYS
            return (
              <button
                key={days}
                disabled={!available}
                title={
                  available
                    ? `${prevRadar.asOfDaysAgo}d baseline, loaded`
                    : `Needs RADAR_AS_OF_DAYS=${days} node data/enrich.mjs first`
                }
                className={`rounded-control px-1.5 py-px font-mono ${
                  available ? 'bg-surface-raised text-fg-1' : 'cursor-not-allowed text-fg-4'
                }`}
              >
                {days}d
              </button>
            )
          })}
        </span>
        <span className="ml-auto">j/k move · enter opens · u unchanged</span>
      </footer>
    </div>
  )
}

/**
 * One worse/better row: direction glyph, mono repo name, one-clause description, from → to
 * values. A single flex line per the brief — no wrapping, no card, truncate what does not fit.
 */
function ChangeRowView({ change, active, onSelect }: { change: ChangeRow; active: boolean; onSelect: () => void }) {
  const glyph = change.direction === 'worse' ? '↘' : '↗'
  const tone = change.direction === 'worse' ? TONE.fail : TONE.pass
  // Only isFallingOut needs an explanatory tooltip — "cooled/warmed from X to Y" and the
  // inflation clause already say what happened without needing the threshold spelled out.
  const title =
    change.mechanism === 'isFallingOut'
      ? `crossed ${FALLING_OUT_THRESHOLD_DAYS}d without a real commit while still being pushed to`
      : undefined
  return (
    <div
      data-radar-row
      onClick={onSelect}
      aria-current={active ? 'true' : undefined}
      title={title}
      className={`flex items-center gap-2 px-3 py-1 text-mini ${active ? 'bg-surface-raised' : ''}`}
    >
      <span className="w-3 shrink-0 text-center font-mono" style={{ color: tone }} aria-hidden>
        {glyph}
      </span>
      <RepoName repo={change.repo} className="w-56 shrink-0" />
      <span className="flex-1 truncate text-fg-2">{change.description}</span>
      <span className="min-w-28 shrink-0 text-right font-mono text-fg-3">
        {change.fromLabel} → {change.toLabel}
      </span>
    </div>
  )
}

/** One collapsed-disclosure row: no story to tell, so it shows current state instead of a delta. */
function UnchangedRowView({ repo, active, onSelect }: { repo: Repo; active: boolean; onSelect: () => void }) {
  return (
    <div
      data-radar-row
      onClick={onSelect}
      aria-current={active ? 'true' : undefined}
      className={`flex items-center gap-2 px-3 py-1 text-mini ${active ? 'bg-surface-raised' : ''}`}
    >
      <span className="w-3 shrink-0 text-center font-mono text-fg-4" aria-hidden>
        ·
      </span>
      <RepoName repo={repo} className="w-56 shrink-0" />
      <span className="flex-1 truncate text-fg-4">
        {temperature(repo)} · last real commit {relDays(repo.lastRealCommitDaysAgo)}
      </span>
    </div>
  )
}

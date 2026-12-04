/**
 * Pattern 1 — Triage Lanes.
 *
 * Modelled on Datadog Software Catalog's Reliability view (a lane is a named lens whose
 * membership rule *is* "something is wrong" — an empty lane means nothing is wrong, it is not
 * hidden) and Sentry's issue tabs (`is:for_review`, `is:escalating` as saved queries, not
 * status columns). See `_trials/RESEARCH.md` §2 and §6 for the measurements this answers —
 * in particular §2.4 ("77% of the board has nothing to say on a normal day") and the
 * `create-react-app-vite` / `lcn-registry` freshness-inflation examples in §2.1, both of which
 * surface on this board as a lane row carrying an extra "falling out" tag.
 *
 * Rendered by `app/main.tsx` as the first of three pattern trials, with no props and no page
 * chrome of its own — it fills whatever flex/scroll container the harness gives it.
 */
import { useMemo, useState } from 'react'

import { LaneHeader, TONE } from '@/shared/primitives'
import { radar } from '@/shared/radar'
import type { Repo } from '@/shared/types'

import { QuietRow, TriageRow } from './Row'
import { useRowCursor } from '../hooks/useRowCursor'
import { FALLING_OUT_EMPTY_LABEL, FALLING_OUT_ID, FALLING_OUT_TITLE, buildBoard } from '../lib/triageModel'

/** "2026-09-24 04:26Z" — mirrors the format `app/main.tsx` already uses for the same field. */
function formatSnapshotTime(iso: string): string {
  return `${new Date(iso).toISOString().slice(0, 16).replace('T', ' ')}Z`
}

/**
 * Triage Lanes: a "needs attention" view over the org, not a status table over every repo.
 *
 * Renders `LANES` in order (each lane always appears, even empty), a fifth band for repos
 * that are quietly falling out of the live cluster, and every quiet repo behind a collapsed
 * disclosure. State is deliberately thin — `quietOpen` and the keyboard cursor (owned by
 * `useRowCursor`) are the only real UI state; which repo is in which lane, its reason text,
 * and its extra-lane tags are all derived once from the static snapshot via `buildBoard()`.
 *
 * Mounted once by `app/main.tsx`'s pattern switcher; takes no props.
 */
export function TriageLanes() {
  // The snapshot is a static JSON import — it cannot change without a page reload, so this
  // has no reason to be more than a plain memo with an empty dependency list.
  const board = useMemo(buildBoard, [])
  const [quietOpen, setQuietOpen] = useState(false)

  // One flat, ordered list of every repo currently on screen: what `j`/`k` walk and what
  // Enter resolves a URL against. Lane order first, then falling-out, then quiet last.
  const visibleRepos: Repo[] = useMemo(() => {
    const attention = board.laneSections.flatMap((s) => s.rows.map((r) => r.repo))
    const fallingOut = board.fallingOut.map((r) => r.repo)
    return [...attention, ...fallingOut, ...(quietOpen ? board.quiet : [])]
  }, [board, quietOpen])

  // Repo name is unique in this snapshot, so it is a safe key for "where is this row right now".
  const indexOf = useMemo(() => {
    const map = new Map<string, number>()
    visibleRepos.forEach((r, i) => map.set(r.name, i))
    return map
  }, [visibleRepos])

  const { cursor, registerRow } = useRowCursor({
    rowCount: visibleRepos.length,
    getUrl: (i) => visibleRepos[i]?.url,
    onToggleQuiet: () => setQuietOpen((v) => !v),
  })

  const activeName = visibleRepos[cursor]?.name

  return (
    <div className="flex h-full flex-col">
      {/* Requirement 7: total attention, total quiet, snapshot time — one line, nothing else. */}
      <header className="flex h-7 shrink-0 items-center gap-2 border-b border-line px-3">
        <span className="font-mono text-mini text-fg-1">{board.totalAttention} need attention</span>
        <span className="text-fg-4">·</span>
        <span className="font-mono text-mini text-fg-4">{board.totalQuiet} quiet</span>
        <span className="ml-auto font-mono text-micro text-fg-4">{formatSnapshotTime(radar.generatedAt)}</span>
      </header>

      <div
        role="listbox"
        aria-label="Repos needing attention"
        aria-activedescendant={activeName ? `triage-row-${activeName}` : undefined}
        tabIndex={0}
        className="flex-1 pb-2"
      >
        {board.laneSections.map((section) => (
          <div role="group" aria-label={section.lane.title} key={section.lane.id}>
            <LaneHeader title={section.lane.title} count={section.rows.length} tone={TONE[section.lane.tone]} />
            {section.rows.length === 0 ? (
              // The whole point of the pattern: an empty lane says so, it does not disappear.
              <p className="px-3 py-1.5 text-small text-fg-4">{section.lane.emptyLabel}</p>
            ) : (
              section.rows.map((row) => (
                <TriageRow
                  key={row.repo.name}
                  row={row}
                  index={indexOf.get(row.repo.name) ?? -1}
                  active={row.repo.name === activeName}
                  registerRow={registerRow}
                />
              ))
            )}
          </div>
        ))}

        {/* Requirement 3: the fifth band, after LANES — repos that read fresh and are not. */}
        <div role="group" aria-label={FALLING_OUT_TITLE} className="border-t border-line">
          <LaneHeader
            title={FALLING_OUT_TITLE}
            count={board.fallingOut.length}
            tone={TONE.bot}
            hint="pushed recently — no real work behind it"
          />
          {board.fallingOut.length === 0 ? (
            <p className="px-3 py-1.5 text-small text-fg-4">{FALLING_OUT_EMPTY_LABEL}</p>
          ) : (
            board.fallingOut.map((row) => (
              <TriageRow
                key={row.repo.name}
                row={row}
                index={indexOf.get(row.repo.name) ?? -1}
                active={row.repo.name === activeName}
                registerRow={registerRow}
              />
            ))
          )}
        </div>

        {/* Requirement 1: everything quiet sits behind one collapsed disclosure, count visible either way. */}
        <div className="mt-2 border-t border-line">
          <button
            type="button"
            onClick={() => setQuietOpen((v) => !v)}
            aria-expanded={quietOpen}
            className="flex h-7 w-full items-center gap-2 px-3 text-left text-mini text-fg-3 hover:text-fg-2"
          >
            <span aria-hidden>{quietOpen ? '▾' : '▸'}</span>
            <span>{board.totalQuiet} quiet — nothing to triage</span>
          </button>
          {quietOpen && (
            <div role="group" aria-label="Quiet repos">
              {board.quiet.map((repo) => (
                <QuietRow
                  key={repo.name}
                  repo={repo}
                  index={indexOf.get(repo.name) ?? -1}
                  active={repo.name === activeName}
                  registerRow={registerRow}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Requirement 8: always visible — Stripe's rule that a hidden-key-only action is undiscoverable. */}
      <footer className="flex h-6 shrink-0 items-center gap-3 border-t border-line px-3 text-micro text-fg-4">
        <KeyHint keys={['j', 'k']} label="move" />
        <KeyHint keys={['Enter']} label="open" />
        <KeyHint keys={['e']} label={`quiet (${board.totalQuiet})`} />
      </footer>
    </div>
  )
}

/** One `key — label` pair in the footer hint bar. */
function KeyHint({ keys, label }: { keys: string[]; label: string }) {
  return (
    <span className="flex items-center gap-1">
      {keys.map((k) => (
        <kbd key={k} className="rounded-control border border-line px-1 font-mono text-micro text-fg-3">
          {k}
        </kbd>
      ))}
      <span>{label}</span>
    </span>
  )
}

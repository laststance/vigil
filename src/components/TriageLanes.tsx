/**
 * Triage Lanes — the app's one surface.
 *
 * Promoted from `_trials/pattern-1-triage-lanes/components/TriageLanes.tsx`, the winner of the
 * three-pattern comparison in `_trials/COMPARISON.md`, with Pattern 2's 13-week decay band
 * folded into each row (see `Row.tsx` / `WeekBand.tsx`). Modelled on Datadog Software Catalog's
 * Reliability view (a lane is a named lens whose membership rule *is* "something is wrong" — an
 * empty lane means nothing is wrong, it is not hidden) and Sentry's issue tabs (`is:for_review`,
 * `is:escalating` as saved queries, not status columns). See `_trials/RESEARCH.md` §2 and §6 for
 * the measurements this answers — in particular §2.4 ("the attention union is 23 of 57") and the
 * `create-react-app-vite` / `lcn-registry` freshness-inflation examples in §2.1, both of which
 * surface here as a lane row carrying an extra "falling out" tag and a bot-coloured band tail.
 *
 * Mounted once by `main.tsx`, with no props — it fills whatever flex/scroll container `App.tsx`
 * gives it.
 */
import { useMemo, useState } from 'react'

import { LaneHeader, TONE } from './primitives'
import { vigil } from '../lib/vigil'
import type { Repo } from '../lib/types'

import { QuietRow, TriageRow } from './Row'
import { useRowCursor } from '../hooks/useRowCursor'
import { FALLING_OUT_EMPTY_LABEL, FALLING_OUT_ID, FALLING_OUT_TITLE, buildBoard } from '../lib/triageModel'

/** "2026-09-24 04:26Z" — a compact, unambiguous snapshot timestamp. */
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
 * its extra-lane tags, and its 13-week band are all derived once from the static snapshot via
 * `buildBoard()` and `WeekBand`.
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
      {/* Total attention, total quiet, snapshot time — one line, nothing else. */}
      <header className="flex h-7 shrink-0 items-center gap-2 border-b border-line px-3">
        <h1 className="sr-only">Laststance activity Vigil</h1>
        <span className="font-mono text-mini text-fg-1">{board.totalAttention} need attention</span>
        <span className="text-fg-4">·</span>
        <span className="font-mono text-mini text-fg-4">{board.totalQuiet} quiet</span>
        <span className="ml-auto font-mono text-micro text-fg-4">{formatSnapshotTime(vigil.generatedAt)}</span>
      </header>

      <div
        role="listbox"
        aria-label="Repos needing attention"
        aria-activedescendant={activeName ? `triage-row-${activeName}` : undefined}
        tabIndex={0}
        // `min-h-0` + `overflow-y-auto`, not the trial's bare `flex-1`: in the trial harness this
        // div's overflow was masked by an outer `<main class="overflow-auto">` the harness
        // provided, which happened to keep the header/footer pinned only because the default
        // `quietOpen=false` state (23 rows) already fits under 900px — capture.mjs never opened
        // the disclosure, so the 34-row expanded case was never actually exercised. Without a
        // scroll boundary here, a flex item's default `min-height: auto` refuses to shrink below
        // its content's height (the CSS spec's "automatic minimum size" applies whenever
        // `overflow` is `visible`), so opening the disclosure would grow this box past `h-full`
        // instead of scrolling inside it, carrying the header and footer off-screen with it —
        // the opposite of the "always visible" keyboard hint this component promises. Scoping
        // the scroll region to just the rows, self-contained, also means `useRowCursor`'s
        // `scrollIntoView` moves only the list on `j`/`k`, not the whole app.
        className="min-h-0 flex-1 overflow-y-auto pb-2"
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

        {/* The fifth band, after LANES — repos that read fresh and are not. */}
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

        {/* Everything quiet sits behind one collapsed disclosure, count visible either way. */}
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

      {/* Always visible — Stripe's rule that a hidden-key-only action is undiscoverable.
          RESEARCH.md §7.5: hidden nav measured 39% slower and used 27% of the time versus
          48–50% for visible; this line is load-bearing, not decoration. */}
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

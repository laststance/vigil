/**
 * Pattern 2 — Decay Timeline.
 *
 * Modelled on Grafana's state-timeline panel (merge equal consecutive values, encode duration
 * as bar length) and OpenStatus's day-bar tracker (proportional stacked segments, the exact
 * keyboard model). One row per repo; a 13-week band per row replaces both the heatmap this
 * research rejects (RESEARCH.md §4 — colour is not perceived as ordered, and the measured
 * GitHub graph collapses 65% of days into one level) and the raw {@link Sparkline} primitive,
 * whose per-bar height encodes magnitude rather than the *state* this pattern needs.
 */
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'

import { relDays, repos } from '@/shared/radar'
import type { Temperature } from '@/shared/radar'
import { BotInflation, LaneHeader, Pill, RepoName, TONE } from '@/shared/primitives'

import {
  buildRows,
  countByTemperature,
  PAGE_SIZE,
  STATE_DESCRIPTION,
  TEMP_HINT,
  TEMP_LABEL,
  WEEKS,
  weekRangeLabel,
  type DecayRow,
  type WeekState,
} from '../lib/decay'

/** Fill colour per week state — role-based tokens from `trial.css`, no new hues invented. */
const STATE_COLOR: Record<WeekState, string> = {
  active: 'var(--color-status-pass)',
  quiet: 'var(--color-line-strong)',
  dormant: 'var(--color-status-unknown)',
  bot: 'var(--color-status-bot)',
}

/** Label text colour per state — dark text on the two bright fills, light text on the two dim ones. */
const STATE_TEXT_COLOR: Record<WeekState, string> = {
  active: 'var(--color-canvas)',
  quiet: 'var(--color-fg-2)',
  dormant: 'var(--color-fg-2)',
  bot: 'var(--color-canvas)',
}

/** Group-header tone per {@link temperature} bucket, reusing the shared role tokens. */
const GROUP_TONE: Record<Temperature, string> = {
  live: TONE.pass,
  slipping: TONE.stuck,
  cold: 'var(--color-fg-3)',
  dormant: TONE.unknown,
}

/** A merged region wide enough to fit a "Nw" label without crowding its neighbours. */
const LABEL_MIN_WEEKS = 2

/** The keyboard cursor: an index into the *current page's* rows, plus a week 0–12. */
interface Cursor {
  rowIdx: number
  weekIdx: number
}

/**
 * One repo's 13-week band: merged colour regions with an interactive week cell nested inside
 * each region so hover/keyboard granularity stays per-week even though the paint is per-run.
 *
 * Exists as its own component (rather than inlined in the row map) because it owns the
 * two-layer render — a coloured region layer for the merge, a transparent cell layer for
 * interaction — and that split is not obvious from the call site.
 */
function WeekBand({
  row,
  cursorWeekIdx,
  onHoverWeek,
  onLeaveWeek,
  onClickWeek,
}: {
  row: DecayRow
  cursorWeekIdx: number | null
  onHoverWeek: (weekIdx: number) => void
  onLeaveWeek: () => void
  onClickWeek: (weekIdx: number) => void
}) {
  return (
    <div className="flex h-4 flex-1 overflow-hidden rounded-control">
      {row.regions.map((region) => {
        // The fixture caps "no real commit" detection at a 90-day fetch window (RESEARCH.md
        // §8), so a region that fills the whole row could be years old, not 13 weeks — say so.
        const isUnboundedDormant = region.state === 'dormant' && region.len === WEEKS
        const showLabel = region.len >= LABEL_MIN_WEEKS
        return (
          <div
            key={region.start}
            className="relative flex h-full shrink-0"
            style={{ width: `${(region.len / WEEKS) * 100}%`, background: STATE_COLOR[region.state] }}
          >
            {showLabel && (
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 flex items-center justify-center font-mono text-micro"
                style={{ color: STATE_TEXT_COLOR[region.state] }}
              >
                {isUnboundedDormant ? `${WEEKS}w+` : `${region.len}w`}
              </span>
            )}
            {Array.from({ length: region.len }, (_, j) => {
              const weekIdx = region.start + j
              return (
                <button
                  key={weekIdx}
                  type="button"
                  tabIndex={-1}
                  aria-label={`${row.repo.name}, ${weekRangeLabel(weekIdx)}, ${STATE_DESCRIPTION[region.state]}, ${row.repo.sparkline[weekIdx]} real commits`}
                  className="h-full flex-1 cursor-pointer border-0 bg-transparent p-0"
                  style={weekIdx === cursorWeekIdx ? { boxShadow: 'inset 0 0 0 2px var(--color-fg-1)' } : undefined}
                  onMouseEnter={() => onHoverWeek(weekIdx)}
                  onMouseLeave={onLeaveWeek}
                  onClick={() => onClickWeek(weekIdx)}
                />
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

/** Small filled dot + label, for the state legend. */
function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
      {label}
    </span>
  )
}

/**
 * The bottom status bar: shows whatever week is currently hovered, keyboard-focused, or
 * pinned. A fixed-position panel rather than a floating tooltip anchored to the cell — that
 * would need a `getBoundingClientRect` measurement effect, which the "derived state over
 * `useEffect`" rule this trial is built under specifically wants to avoid.
 */
function WeekInspector({ row, weekIdx, pinned }: { row: DecayRow | undefined; weekIdx: number | undefined; pinned: boolean }) {
  if (!row || weekIdx === undefined) {
    return (
      <div className="flex h-9 shrink-0 items-center border-t border-line px-3 text-micro text-fg-4">
        Hover or focus a week to inspect it — Enter pins, Esc closes.
      </div>
    )
  }
  const commits = row.repo.sparkline[weekIdx]
  const state = row.states[weekIdx]
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex h-9 shrink-0 items-center gap-3 overflow-hidden border-t border-line px-3 text-micro"
    >
      {pinned && <Pill tone="var(--color-fg-2)">pinned</Pill>}
      <RepoName repo={row.repo} className="w-auto shrink-0" />
      <span className="shrink-0 text-fg-3">{weekRangeLabel(weekIdx)}</span>
      <span className="shrink-0" style={{ color: STATE_COLOR[state] }}>
        {STATE_DESCRIPTION[state]}
      </span>
      <span className="shrink-0 font-mono text-fg-2">
        {commits} real commit{commits === 1 ? '' : 's'} that week
      </span>
      <span
        className="ml-auto truncate text-fg-3"
        title={row.repo.lastRealCommitHeadline ?? undefined}
      >
        {row.repo.lastRealCommitHeadline ?? 'no real commit recorded in the fetch window'}
      </span>
    </div>
  )
}

/**
 * Decay Timeline — see the module doc comment above for the design rationale.
 *
 * Rendered by `app/main.tsx` as one of three pattern trials sharing one 57-repo fixture.
 */
export function DecayTimeline() {
  // Sorted once: `repos` is a static import, so the array identity never changes.
  const rows = useMemo(() => buildRows(repos), [])
  const groupCounts = useMemo(() => countByTemperature(rows), [rows])
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))

  const [page, setPage] = useState(0)
  const pageRows = useMemo(() => rows.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE), [rows, page])

  const [cursor, setCursor] = useState<Cursor | null>(null)
  const [pinned, setPinned] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  /** Changing page invalidates row indices the cursor points at, so both reset together. */
  function goToPage(next: number) {
    setPage(Math.max(0, Math.min(totalPages - 1, next)))
    setCursor(null)
    setPinned(false)
  }

  function handleHoverWeek(rowIdx: number, weekIdx: number) {
    if (pinned) return // A pinned card ignores hover so it actually stays put.
    setCursor({ rowIdx, weekIdx })
  }

  function handleLeaveWeek() {
    if (pinned) return
    setCursor(null)
  }

  function handleClickWeek(rowIdx: number, weekIdx: number) {
    setCursor({ rowIdx, weekIdx })
    setPinned(true)
    containerRef.current?.focus() // So arrow keys work immediately after a click.
  }

  /**
   * OpenStatus's tracker keyboard model, ported: ←/→ move across weeks within the focused row
   * and wrap; ↑/↓ jump to the same week on the neighbouring row; Enter pins; Esc closes.
   *
   * A single global `keydown` listener — the one `useEffect` this component uses — rather than
   * native roving `tabIndex` across 13 × (up to 20) per-page cells, which would need a focus
   * management pass with no behavioural upside here since the cursor is drawn from React state
   * either way. Guarded on `document.activeElement` so it only acts while the grid itself is
   * the thing focused, and re-attaches only when the page (and so `pageRows`) changes.
   */
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (document.activeElement !== containerRef.current) return
      const isArrow = e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown'
      if (isArrow) e.preventDefault() // Don't also scroll the page.

      if (isArrow) {
        setCursor((prev) => {
          const base = prev ?? { rowIdx: 0, weekIdx: WEEKS - 1 }
          if (e.key === 'ArrowLeft') return { ...base, weekIdx: (base.weekIdx - 1 + WEEKS) % WEEKS }
          if (e.key === 'ArrowRight') return { ...base, weekIdx: (base.weekIdx + 1) % WEEKS }
          if (e.key === 'ArrowUp') return { ...base, rowIdx: Math.max(0, base.rowIdx - 1) }
          return { ...base, rowIdx: Math.min(pageRows.length - 1, base.rowIdx + 1) } // ArrowDown
        })
        return
      }
      if (e.key === 'Enter') setPinned(true)
      if (e.key === 'Escape') {
        setPinned(false)
        setCursor(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [pageRows])

  const cursorRow = cursor ? pageRows[cursor.rowIdx] : undefined

  return (
    <div className="flex h-full flex-col">
      {/* Legend + the required visible keyboard hint. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-3 py-2 text-micro text-fg-3">
        <span className="font-medium text-fg-2">Decay Timeline</span>
        <LegendItem color={STATE_COLOR.active} label="active" />
        <LegendItem color={STATE_COLOR.quiet} label="quiet" />
        <LegendItem color={STATE_COLOR.dormant} label="dormant" />
        <LegendItem color={STATE_COLOR.bot} label="bot / sweep only" />
        <span className="ml-auto font-mono text-micro text-fg-4">
          ← → move weeks · ↑ ↓ switch repo · Enter pin · Esc close
        </span>
      </div>

      {/* Axis header — aligned to the same column widths as the rows so "today" lands on the band's right edge. */}
      <div className="flex items-center gap-2 px-3 pb-1 pt-2 font-mono text-micro text-fg-4">
        <span className="w-40 shrink-0" />
        <span className="flex flex-1 justify-between">
          <span>13w ago</span>
          <span>today</span>
        </span>
        <span className="w-24 shrink-0" />
      </div>

      <div
        ref={containerRef}
        tabIndex={0}
        role="group"
        aria-label={`Repo decay timeline, ${rows.length} repos, ${WEEKS} weeks each`}
        className="min-h-0 flex-1 overflow-y-auto outline-none focus-visible:bg-surface"
        onFocus={() => setCursor((prev) => prev ?? { rowIdx: 0, weekIdx: WEEKS - 1 })}
        onBlur={() => {
          if (!pinned) setCursor(null)
        }}
      >
        {pageRows.map((row, i) => (
          <Fragment key={row.repo.name}>
            {/* A page can start mid-group; say so instead of re-announcing the full group. */}
            {i === 0 && !row.isGroupStart && (
              <LaneHeader
                title={`${TEMP_LABEL[row.temp]} · continued`}
                count={groupCounts[row.temp]}
                tone={GROUP_TONE[row.temp]}
                hint={TEMP_HINT[row.temp]}
              />
            )}
            {row.isGroupStart && (
              <LaneHeader
                title={TEMP_LABEL[row.temp]}
                count={groupCounts[row.temp]}
                tone={GROUP_TONE[row.temp]}
                hint={TEMP_HINT[row.temp]}
              />
            )}
            <div data-radar-row className="flex h-[30px] items-center gap-2 border-b border-line px-3">
              {/* `truncate` belongs here, not on RepoName: its inline <a> never clips on its
                  own, so without this long names are cut mid-word by the week band instead of
                  ending in an ellipsis. */}
              <div className="w-40 shrink-0 truncate" title={row.repo.name}>
                <RepoName repo={row.repo} />
              </div>
              <WeekBand
                row={row}
                cursorWeekIdx={cursor?.rowIdx === i ? cursor.weekIdx : null}
                onHoverWeek={(weekIdx) => handleHoverWeek(i, weekIdx)}
                onLeaveWeek={handleLeaveWeek}
                onClickWeek={(weekIdx) => handleClickWeek(i, weekIdx)}
              />
              <div className="flex w-24 shrink-0 items-center justify-end gap-1">
                <span className={`font-mono text-mini ${row.repo.lastRealCommitDaysAgo === null ? 'text-fg-4' : 'text-fg-2'}`}>
                  {relDays(row.repo.lastRealCommitDaysAgo)}
                </span>
                <BotInflation repo={row.repo} />
              </div>
            </div>
          </Fragment>
        ))}
      </div>

      <WeekInspector row={cursorRow} weekIdx={cursor?.weekIdx} pinned={pinned} />

      {/* Grafana's default `perPage: 20` — 57 rows would otherwise be 2,850px in one column. */}
      <div className="flex shrink-0 items-center gap-1 border-t border-line px-3 py-1.5 text-micro text-fg-3">
        <button
          type="button"
          onClick={() => goToPage(page - 1)}
          disabled={page === 0}
          className="rounded-control px-2 py-0.5 hover:text-fg-1 disabled:opacity-30"
        >
          Prev
        </button>
        {Array.from({ length: totalPages }, (_, p) => (
          <button
            key={p}
            type="button"
            onClick={() => goToPage(p)}
            className={`rounded-control px-2 py-0.5 font-mono ${p === page ? 'bg-surface-raised text-fg-1' : 'hover:text-fg-1'}`}
          >
            {p + 1}
          </button>
        ))}
        <button
          type="button"
          onClick={() => goToPage(page + 1)}
          disabled={page >= totalPages - 1}
          className="rounded-control px-2 py-0.5 hover:text-fg-1 disabled:opacity-30"
        >
          Next
        </button>
        <span className="ml-auto font-mono">
          {page * PAGE_SIZE + 1}–{Math.min(rows.length, (page + 1) * PAGE_SIZE)} of {rows.length}
        </span>
      </div>
    </div>
  )
}

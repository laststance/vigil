/**
 * The two dense row shapes the app renders: a lane/falling-out row (has a reason, and may
 * carry compact dots for other lanes it also matches) and a quiet row (identity, band, and
 * recency only). Split out because both the four lane sections and the falling-out band render
 * exactly the same row shape.
 *
 * Ported from `_trials/pattern-1-triage-lanes/components/Row.tsx`, with one addition: a
 * `WeekBand` sits between the repo name and the reason text, folding in Pattern 2's 13-week
 * decay band (see `WeekBand.tsx`). The `BotInflation` pill Pattern 1 rendered at the row's
 * right edge is dropped — see the note above `ROW_CLASS` below.
 */
import { CiDot, RepoName } from './primitives'
import { WeekBand } from './WeekBand'
import { ciLabel, relDays } from '../lib/vigil'
import type { Repo } from '../lib/types'

import type { AttentionRow, ExtraTag } from '../lib/triageModel'

/** 28px target row height (Tailwind `h-7` = 1.75rem), shared by every row shape in the app. */
const ROW_CLASS = 'flex h-7 items-center gap-2 px-3 text-small'
/** Fixed so CI dot, name, band, reason and age line up across every lane — long outliers
 * truncate, full name is still one hover away via the wrapper's `title`. */
// `truncate` has to live on this wrapper, not on RepoName: RepoName renders an inline <a>,
// and overflow/ellipsis only take effect once an element is blockified — which happens to the
// flex child, not to its inline descendant. Without it, long names overrun the next column.
const NAME_COL = 'w-52 shrink-0 truncate'

interface RowSlotProps {
  index: number
  active: boolean
  registerRow: (index: number) => (el: HTMLElement | null) => void
}

/** Compact dots for lanes a repo also matches — the row's own reason text only explains its home lane. */
function ExtraTagDots({ tags }: { tags: ExtraTag[] }) {
  if (tags.length === 0) return null
  return (
    <span className="flex shrink-0 items-center gap-0.5" aria-label={`also: ${tags.map((t) => t.title).join(', ')}`}>
      {tags.map((t) => (
        <span key={t.id} aria-hidden title={t.title} className="h-1.5 w-1.5 rounded-full" style={{ background: t.tone }} />
      ))}
    </span>
  )
}

/**
 * One row inside a lane section or the falling-out band.
 *
 * `id` + `role="option"` + `aria-selected` pair with the `listbox`/`aria-activedescendant` on
 * the scroll container in `TriageLanes`, so the keyboard cursor is announced to assistive tech
 * even though it moves without ever moving real DOM focus.
 *
 * No `BotInflation` pill: that pill and the week band both exist to surface the same fact
 * (`freshnessInflationDays >= 7`, i.e. GitHub reads this repo as fresher than its last real
 * commit). The band now shows it directly as a `bot`-coloured region — the row's `title`/
 * `aria-label` still carries the exact day count via `WeekBand`'s accessible summary, and the
 * falling-out lane's reason text already spells out both dates in words
 * (`pushed 1d · last real commit 29d`). Keeping the pill too would repeat the same fact a third
 * time on the one lane where it matters most, at the cost of ~50px this row does not have to
 * spare now that the band sits in it.
 */
export function TriageRow({ row, index, active, registerRow }: RowSlotProps & { row: AttentionRow }) {
  const { repo } = row
  return (
    <div
      id={`triage-row-${repo.name}`}
      data-vigil-row
      role="option"
      aria-selected={active}
      ref={registerRow(index)}
      className={`${ROW_CLASS} ${active ? 'bg-surface-raised' : 'hover:bg-surface'}`}
    >
      <CiDot state={repo.ci.state} title={ciLabel(repo)} />
      <span className={NAME_COL} title={repo.name}>
        <RepoName repo={repo} />
      </span>
      <WeekBand repo={repo} />
      <span className="flex-1 truncate text-fg-2" title={row.reason}>
        {row.reason}
      </span>
      <ExtraTagDots tags={row.extras} />
      <span className="w-10 shrink-0 text-right font-mono text-mini text-fg-3" title="last real commit">
        {relDays(repo.lastRealCommitDaysAgo)}
      </span>
    </div>
  )
}

/**
 * A quiet row: nothing to justify, so identity, band and recency only, styled a step quieter
 * than an attention row. Every quiet repo has `ci.state === 'pass'` by construction — `LANES`
 * already covers `fail`/`stuck`/`unknown` in full, so a repo that reached this list has no
 * other option.
 */
export function QuietRow({ repo, index, active, registerRow }: RowSlotProps & { repo: Repo }) {
  return (
    <div
      id={`triage-row-${repo.name}`}
      data-vigil-row
      role="option"
      aria-selected={active}
      ref={registerRow(index)}
      className={`${ROW_CLASS} ${active ? 'bg-surface-raised' : 'hover:bg-surface'}`}
    >
      <CiDot state={repo.ci.state} title={ciLabel(repo)} />
      <span className={NAME_COL} title={repo.name}>
        <RepoName repo={repo} />
      </span>
      <WeekBand repo={repo} />
      <span className="flex-1" />
      <span className="w-10 shrink-0 text-right font-mono text-mini text-fg-4" title="last real commit">
        {relDays(repo.lastRealCommitDaysAgo)}
      </span>
    </div>
  )
}

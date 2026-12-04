/**
 * The two dense row shapes the pattern renders: a lane/falling-out row (has a reason, and may
 * carry compact dots for other lanes it also matches) and a quiet row (identity and recency
 * only). Split out of `TriageLanes.tsx` because both the four lane sections and the
 * falling-out band render exactly the same row shape.
 */
import { BotInflation, CiDot, RepoName } from '@/shared/primitives'
import { ciLabel, relDays } from '@/shared/radar'
import type { Repo } from '@/shared/types'

import type { AttentionRow, ExtraTag } from '../lib/triageModel'

/** 28px target row height (Tailwind `h-7` = 1.75rem), shared by every row shape in the pattern. */
const ROW_CLASS = 'flex h-7 items-center gap-2 px-3 text-small'
/** Fixed so CI dot, reason and age line up across every lane — long outliers truncate, full name is still one hover away. */
// `truncate` has to live on this wrapper, not on RepoName: RepoName renders an inline <a>,
// and overflow/ellipsis only take effect once an element is blockified — which happens to the
// flex child, not to its inline descendant. Without it, long names overrun the reason column.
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
 */
export function TriageRow({ row, index, active, registerRow }: RowSlotProps & { row: AttentionRow }) {
  const { repo } = row
  return (
    <div
      id={`triage-row-${repo.name}`}
      data-radar-row
      role="option"
      aria-selected={active}
      ref={registerRow(index)}
      className={`${ROW_CLASS} ${active ? 'bg-surface-raised' : 'hover:bg-surface'}`}
    >
      <CiDot state={repo.ci.state} title={ciLabel(repo)} />
      <span className={NAME_COL} title={repo.name}>
        <RepoName repo={repo} />
      </span>
      <span className="flex-1 truncate text-fg-2" title={row.reason}>
        {row.reason}
      </span>
      <ExtraTagDots tags={row.extras} />
      <BotInflation repo={repo} />
      <span className="w-10 shrink-0 text-right font-mono text-mini text-fg-3" title="last real commit">
        {relDays(repo.lastRealCommitDaysAgo)}
      </span>
    </div>
  )
}

/**
 * A quiet row: nothing to justify, so only identity and recency, styled a step quieter than an
 * attention row. Every quiet repo has `ci.state === 'pass'` by construction — `LANES` already
 * covers `fail`/`stuck`/`unknown` in full, so a repo that reached this list has no other option.
 */
export function QuietRow({ repo, index, active, registerRow }: RowSlotProps & { repo: Repo }) {
  return (
    <div
      id={`triage-row-${repo.name}`}
      data-radar-row
      role="option"
      aria-selected={active}
      ref={registerRow(index)}
      className={`${ROW_CLASS} ${active ? 'bg-surface-raised' : 'hover:bg-surface'}`}
    >
      <CiDot state={repo.ci.state} title={ciLabel(repo)} />
      <span className={NAME_COL} title={repo.name}>
        <RepoName repo={repo} />
      </span>
      <span className="flex-1" />
      <span className="w-10 shrink-0 text-right font-mono text-mini text-fg-4" title="last real commit">
        {relDays(repo.lastRealCommitDaysAgo)}
      </span>
    </div>
  )
}

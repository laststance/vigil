/**
 * Compact, non-interactive 13-week decay band for one row.
 *
 * Folds Pattern 2's best idea — the merged `active`/`quiet`/`dormant`/`bot` band from
 * `_trials/pattern-2-decay-timeline/components/DecayTimeline.tsx`'s `WeekBand` — into Pattern
 * 1's dense one-line row. Deliberately much smaller than the original: that `WeekBand` drew a
 * 13-cell interactive grid (hover, click-to-pin, per-week `aria-label`led buttons) to feed a
 * separate inspector bar, because Pattern 2's whole surface was built around drilling into one
 * week. This surface's keyboard model is already owned end-to-end by `useRowCursor`'s
 * `j`/`k`/`Enter`/`e`, and RESEARCH.md never asks for per-week drill-down on the triage board —
 * so the interactive layer, the inspector, and the `Nw` in-band text labels (there is no room
 * for them at ~128px; see `PATTERN.md`) are all dropped. What is kept is exactly the visual
 * claim the research calls "the best single idea in the whole set": length encodes duration,
 * colour encodes state, and a `bot` region makes automation-only activity visible without
 * reading a number.
 */
import { classifyWeeks, mergeRegions, summarizeWeekBand, WEEKS, type WeekState } from '../lib/decay'
import type { Repo } from '../lib/types'

/** Fill colour per week state — the same role tokens `CiDot`/`BotInflation` use, no new hues. */
const STATE_COLOR: Record<WeekState, string> = {
  active: 'var(--color-status-pass)',
  quiet: 'var(--color-line-strong)',
  dormant: 'var(--color-status-unknown)',
  bot: 'var(--color-status-bot)',
}

/**
 * One repo's 13-week band, oldest week on the left and this week on the right — same
 * orientation as Pattern 2's axis header (`13w ago … today`).
 *
 * `repo` is a stable reference (a static JSON import, never replaced across renders), and
 * classifying 13 weeks is a handful of array passes, so this recomputes plainly on every
 * render rather than reaching for `useMemo` — there is no measured cost to avoid.
 */
export function WeekBand({ repo }: { repo: Repo }) {
  const regions = mergeRegions(classifyWeeks(repo))
  const summary = summarizeWeekBand(regions)
  return (
    <div
      role="img"
      aria-label={summary}
      title={summary}
      className="flex h-3 w-32 shrink-0 overflow-hidden rounded-control"
    >
      {regions.map((region) => (
        // No gap between segments: each width is a % of the 128px box, so a gap here would
        // push the total past 100% and clip the last region under `overflow-hidden`.
        <span
          key={region.start}
          aria-hidden
          className="h-full shrink-0"
          style={{ width: `${(region.len / WEEKS) * 100}%`, background: STATE_COLOR[region.state] }}
        />
      ))}
    </div>
  )
}

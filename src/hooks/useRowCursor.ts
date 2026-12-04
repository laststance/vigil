/**
 * Global j/k/Enter/e keyboard navigation over a flat, ordered list of rows.
 *
 * Ported unchanged from `_trials/pattern-1-triage-lanes/hooks/useRowCursor.ts` (no imports to
 * update — it only depends on `react`). Exists because the app needs list-wide shortcuts
 * (Linear/Superhuman-style) rather than per-row tab stops — the cursor is a plain index, not
 * DOM focus, so it survives lane sections and the falling-out band re-rendering around it as
 * the quiet disclosure toggles. Only `TriageLanes` calls this.
 */
import { useEffect, useEffectEvent, useRef, useState } from 'react'

export interface UseRowCursorOptions {
  /** How many rows are currently rendered, in DOM order — changes when the quiet disclosure toggles. */
  rowCount: number
  /** Resolves the URL to open for a given flat row index. */
  getUrl: (index: number) => string | undefined
  /** Fired on `e` — the caller owns whether the quiet section is open. */
  onToggleQuiet: () => void
}

export interface UseRowCursorResult {
  /** Clamped into `[0, rowCount - 1]` on every read, so a shrinking list can never point past its end. */
  cursor: number
  /** `<div ref={registerRow(i)}>` — lets the hook scroll the active row into view without a ref prop. */
  registerRow: (index: number) => (el: HTMLElement | null) => void
}

export function useRowCursor({ rowCount, getUrl, onToggleQuiet }: UseRowCursorOptions): UseRowCursorResult {
  const [rawCursor, setRawCursor] = useState(0)
  const rowNodes = useRef(new Map<number, HTMLElement>())

  // Derived, not effect-corrected: a shrinking rowCount (quiet collapsing while the cursor sat
  // on a quiet row) clamps on this render for free, instead of needing an Effect to "fix" an
  // index that is now out of range.
  const cursor = rowCount === 0 ? 0 : Math.min(rawCursor, rowCount - 1)

  function move(delta: number) {
    const next = rowCount === 0 ? 0 : Math.min(Math.max(cursor + delta, 0), rowCount - 1)
    setRawCursor(next)
    // Instant, not smooth — a vim-style jump list reads as snappier, and `behavior: 'auto'`
    // sidesteps prefers-reduced-motion entirely rather than needing to branch on it.
    rowNodes.current.get(next)?.scrollIntoView({ block: 'nearest', behavior: 'auto' })
  }

  // useEffectEvent, not a dependency array: rowCount/getUrl/onToggleQuiet change on nearly
  // every keystroke (the cursor moves, the disclosure toggles), and re-subscribing `window` on
  // each would be exactly the "Effect re-runs when an unrelated value changes" problem
  // useEffectEvent exists to remove. This always sees the latest render's values regardless.
  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null
    const tag = target?.tagName
    // Never hijack real typing, and never double-fire alongside a focused control's own
    // Enter/Space (the quiet-toggle button, or a repo's own link, both native-activate on Enter).
    if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return
    if (tag === 'BUTTON' || tag === 'A') return
    if (e.metaKey || e.ctrlKey || e.altKey) return

    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
    if (key === 'j') move(1)
    else if (key === 'k') move(-1)
    else if (key === 'e') onToggleQuiet()
    else if (key === 'Enter') {
      const url = getUrl(cursor)
      if (url) window.open(url, '_blank', 'noopener,noreferrer')
    }
  })

  useEffect(() => {
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  function registerRow(index: number) {
    return (el: HTMLElement | null) => {
      if (el) rowNodes.current.set(index, el)
      else rowNodes.current.delete(index)
    }
  }

  return { cursor, registerRow }
}

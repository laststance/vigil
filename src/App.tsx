import { TriageLanes } from './components/TriageLanes'

/**
 * App shell.
 *
 * Deliberately thin: `TriageLanes` is the whole product (Pattern 1 promoted out of `_trials/`,
 * per `_trials/COMPARISON.md`'s recommendation), and it already owns its own header (attention/
 * quiet counts, snapshot time), scroll region, and keyboard-hint footer. This wrapper only
 * supplies the full-height canvas and the tabular-numerals rule (`.vigil-pane`, from
 * `styles.css`) every count in the app renders under — there is no multi-pattern switcher or
 * palette toggle here, unlike `_trials/app/main.tsx`'s harness, because comparing layouts is no
 * longer the job.
 */
export function App() {
  return (
    <div className="vigil-pane h-full bg-canvas text-fg-1">
      <TriageLanes />
    </div>
  )
}

/**
 * Captures the promoted Vigil app for verification.
 *
 * Ported from `_trials/capture.mjs`, adapted for a single-view app: there is no `#/pN` hash
 * routing to drive (the trial harness's three-pattern switcher is gone — this app only ever
 * renders Triage Lanes), so this just loads the one page. It still exists for the reason the
 * original did: a fair check needs an identical viewport and identical data, and
 * `[data-vigil-row]` is the same load-bearing hook the original used to prove a render actually
 * produced rows rather than an empty shell (see `_trials/COMPARISON.md`, "things found by
 * rendering that reading could not have caught").
 *
 * Counts rows twice — once with the 34-repo quiet disclosure collapsed (expect 23, the
 * `needsAttention()` union), once expanded (expect 57, all of them) — because that interaction
 * is also the one most likely to expose a layout regression: see the scroll-region note in
 * `src/components/TriageLanes.tsx`.
 *
 * Usage: start `pnpm dev` (port 4181), then `node capture.mjs`. Requires Playwright's chromium
 * (`npx playwright install chromium` once).
 */
import fs from 'node:fs'
import path from 'node:path'

import { chromium } from 'playwright'

const BASE = process.env.VIGIL_BASE ?? 'http://127.0.0.1:4181'
const VIEWPORT = { width: 1440, height: 900 }
const OUT_DIR = 'screenshots'

fs.mkdirSync(OUT_DIR, { recursive: true })

const browser = await chromium.launch()
// deviceScaleFactor 2 so the 11px micro type in the research-matched scale stays legible.
const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 2, colorScheme: 'dark' })

const failures = []
page.on('console', (m) => {
  if (m.type() === 'error') failures.push(m.text())
})
page.on('pageerror', (e) => failures.push(String(e)))

await page.goto(BASE, { waitUntil: 'networkidle' })
// The listbox needs real DOM focus for `useRowCursor`'s keydown listener's own guards to be
// moot (it only ignores INPUT/TEXTAREA/BUTTON/A targets, so body focus is already fine, but
// clicking the pane matches how a real user would arrive at the keyboard shortcuts).
await page.locator('[role="listbox"]').click({ position: { x: 5, y: 5 } })

await page.screenshot({ path: path.join(OUT_DIR, 'preview.png') })
await page.screenshot({ path: path.join(OUT_DIR, 'full.png'), fullPage: true })

const collapsedRows = await page.locator('[data-vigil-row]').count()
console.log(`rows (quiet collapsed) = ${collapsedRows}`)

// `e` opens the 34-repo quiet disclosure.
await page.keyboard.press('e')
await page.waitForTimeout(150)
await page.screenshot({ path: path.join(OUT_DIR, 'quiet-expanded.png'), fullPage: true })

const expandedRows = await page.locator('[data-vigil-row]').count()
console.log(`rows (quiet expanded)  = ${expandedRows}`)

await page.keyboard.press('e')
await page.waitForTimeout(150)

// Proves the colour-role indirection still holds after promotion: one attribute swaps
// success/danger to blue/orange and keeps `bot` visually distinct from `pass` (pitfall #3 in
// the promotion brief). There is no in-app toggle button for this — that was trial-harness
// chrome (`_trials/app/main.tsx`'s `Harness`), not part of Pattern 1's own component — so this
// sets the same `data-palette` attribute the CSS keys off directly.
await page.evaluate(() => {
  document.documentElement.dataset.palette = 'colorblind'
})
await page.waitForTimeout(150)
await page.screenshot({ path: path.join(OUT_DIR, 'colorblind.png') })

await browser.close()

if (failures.length) {
  console.error(`\n${failures.length} console/page errors:`)
  for (const f of failures.slice(0, 10)) console.error(`  ${f}`)
  process.exitCode = 1
} else {
  console.log('\nno console errors')
}

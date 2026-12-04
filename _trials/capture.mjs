/**
 * Captures one screenshot per pattern for the Phase 6 comparison report.
 *
 * Why it exists: the whole point of this workflow is "decide after seeing the real thing",
 * and a fair comparison needs an identical viewport, identical data and identical scroll
 * position across all three — which is exactly what a human clicking through will not produce.
 * The harness reads its pattern from the URL hash so this can drive it without clicking.
 *
 * Usage: start `pnpm dev`, then `node capture.mjs`. Requires Playwright's chromium
 * (`npx playwright install chromium` once).
 */
import fs from 'node:fs'
import path from 'node:path'

import { chromium } from 'playwright'

const BASE = process.env.RADAR_BASE ?? 'http://127.0.0.1:4180'
const VIEWPORT = { width: 1440, height: 900 }

const TARGETS = [
  { hash: 'p1', dir: 'pattern-1-triage-lanes' },
  { hash: 'p2', dir: 'pattern-2-decay-timeline' },
  { hash: 'p5', dir: 'pattern-5-morning-delta' },
]

const browser = await chromium.launch()
// deviceScaleFactor 2 so the 11px micro type in the research-matched scale stays legible.
const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 2, colorScheme: 'dark' })

const failures = []
page.on('console', (m) => {
  if (m.type() === 'error') failures.push(m.text())
})
page.on('pageerror', (e) => failures.push(String(e)))

for (const { hash, dir } of TARGETS) {
  const out = path.join(dir, 'screenshots')
  fs.mkdirSync(out, { recursive: true })

  await page.goto(`${BASE}/#/${hash}`, { waitUntil: 'networkidle' })
  // The harness only re-renders on hashchange, so a direct goto needs one nudge when the
  // page was already open on another pattern.
  await page.evaluate((h) => { window.location.hash = `/${h}` }, hash)
  await page.waitForTimeout(400)

  await page.screenshot({ path: path.join(out, 'preview.png') })
  await page.screenshot({ path: path.join(out, 'full.png'), fullPage: true })

  // Proves the colour-role indirection: one attribute swaps success/danger to blue/orange.
  await page.click('text=/palette:/')
  await page.waitForTimeout(200)
  await page.screenshot({ path: path.join(out, 'colorblind.png') })
  await page.click('text=/palette:/')

  const rows = await page.locator('[data-radar-row]').count()
  console.log(`${dir.padEnd(28)} rows=${rows}`)
}

await browser.close()

if (failures.length) {
  console.error(`\n${failures.length} console/page errors:`)
  for (const f of failures.slice(0, 10)) console.error(`  ${f}`)
  process.exitCode = 1
} else {
  console.log('\nno console errors')
}

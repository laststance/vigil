/**
 * Flattens failing `checkSuites` into `_raw-suites.json`.
 *
 * Exists because `statusCheckRollup` is not complete: measured against this org the rollup
 * sees 6 failing repos and the suites see 8, with only 5 in common. The three the suites add
 * are all Dependabot's own update job (`event: dynamic`) failing — a maintenance problem, not
 * a broken build — so `enrich.mjs` reports them separately rather than as a red build.
 *
 * Called by fetch.sh, after the gql-suites query writes /tmp/radar-suites.json.
 */
import fs from 'node:fs'

const nodes = JSON.parse(fs.readFileSync('/tmp/radar-suites.json', 'utf8')).data.organization.repositories.nodes.filter(
  (n) => !n.isArchived,
)
const now = Date.now()
const daysAgo = (s) => Math.floor((now - new Date(s)) / 864e5)

const out = {}
for (const n of nodes) {
  const failed = (n.defaultBranchRef?.target?.checkSuites?.nodes ?? []).filter((s) =>
    ['FAILURE', 'TIMED_OUT', 'STARTUP_FAILURE'].includes(s.conclusion),
  )
  if (!failed.length) continue
  out[n.name] = failed.map((s) => ({
    wf: s.workflowRun?.workflow?.name ?? '(status)',
    event: s.workflowRun?.event,
    age: daysAgo(s.createdAt),
    runs: s.checkRuns.nodes.map((r) => r.name),
  }))
}

fs.writeFileSync('_raw-suites.json', JSON.stringify(out, null, 2))
console.log(`  suites: ${Object.keys(out).length} repos with a failing suite`)

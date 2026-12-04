/**
 * Flattens `statusCheckRollup` contexts into `_raw-checks.json`.
 *
 * The rollup state alone cannot tell "one lint rule broke today" from "the only check has
 * been dead since February", so this keeps the failing check NAMES and separates contexts
 * that have been pending for more than two days — `mui-storybook` has a Chromatic status
 * stuck at pending for 284 days, which no red/green light can express.
 *
 * Called by fetch.sh, after the gql-checks query writes /tmp/vigil-checks.json.
 */
import fs from 'node:fs'

const nodes = JSON.parse(fs.readFileSync('/tmp/vigil-checks.json', 'utf8')).data.organization.repositories.nodes.filter(
  (n) => !n.isArchived,
)
const now = Date.now()
const daysAgo = (s) => Math.floor((now - new Date(s)) / 864e5)
const STUCK_AFTER_DAYS = 2

const out = {}
for (const n of nodes) {
  const target = n.defaultBranchRef?.target
  const rollup = target?.statusCheckRollup
  if (!rollup) {
    out[n.name] = { state: 'UNKNOWN', total: 0, failing: [], stuck: [] }
    continue
  }
  const contexts = rollup.contexts.nodes
  const failing = contexts
    .filter((c) => ['FAILURE', 'TIMED_OUT'].includes(c.conclusion) || ['FAILURE', 'ERROR'].includes(c.state))
    .map((c) => c.name ?? c.context)
  const stuck = contexts
    .filter((c) => {
      const pending = (c.status && c.status !== 'COMPLETED') || c.state === 'PENDING'
      return pending && daysAgo(c.startedAt ?? c.createdAt ?? target.committedDate) > STUCK_AFTER_DAYS
    })
    .map((c) => ({ name: c.name ?? c.context, ageDays: daysAgo(c.startedAt ?? c.createdAt ?? target.committedDate) }))
  out[n.name] = { state: rollup.state, total: rollup.contexts.totalCount, failing, stuck }
}

fs.writeFileSync('_raw-checks.json', JSON.stringify(out, null, 2))
console.log(`  rollup: ${Object.values(out).filter((c) => c.failing.length).length} failing, ${Object.values(out).filter((c) => c.stuck.length).length} stuck`)

/**
 * Builds `repos.enriched.json` — the single data source every trial pattern renders.
 *
 * Why it exists: GitHub's own signals lie about neglect. `pushedAt` moves when a bot
 * merges a dependency bump, a single `statusCheckRollup` state flattens "one lint rule
 * broke today" into the same pixel as "the only check has been dead for 8 months", and
 * an open-issue count is dominated by notes the owner wrote to themselves. Every derived
 * field below exists to undo one of those distortions, so a pattern can be judged on its
 * layout rather than on whose data cleaning it happened to inherit.
 *
 * Triggered manually (`node data/enrich.mjs`) after `fetch.sh` refreshes the raw payloads.
 * Called by nothing at runtime — the trials import the committed JSON.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const read = (f) => JSON.parse(fs.readFileSync(path.join(HERE, f), 'utf8'))

/** Both accounts are the same person: `ryotamurakami2fb` is the work account. */
const SELF = new Set(['ryota-murakami', 'ryotamurakami2fb'])
const BOT = /\[bot\]$|^dependabot|^renovate|^github-actions|^coderabbit|^cursor$/i
/** Release/dependency chores move `pushedAt` without representing product work. */
const CHORE =
  /^(chore|build)\(deps(-dev)?\)|^Merge pull request .*(dependabot|renovate)\/|^Bump |^chore: bump|^chore\(release\)/i

/**
 * Rewind the clock to reconstruct an earlier snapshot: `VIGIL_AS_OF_DAYS=7 node enrich.mjs`.
 *
 * Morning Delta needs a previous snapshot to diff against, and inventing one would make the
 * whole pattern a demo of fabricated data. Commit history carries real timestamps, so
 * anything derived from it — staleness, sparklines, bot inflation — can be reconstructed
 * exactly as it stood N days ago. CI state and issue replies cannot: GitHub only reports
 * them as of now. Those are emitted as `null` with `reconstructed: false` so the diff view
 * can say "unknown before today" instead of silently reporting "no change".
 */
const AS_OF_DAYS = Number(process.env.VIGIL_AS_OF_DAYS ?? 0)
const IS_HISTORICAL = AS_OF_DAYS > 0
const NOW = Date.now() - AS_OF_DAYS * 864e5
const daysAgo = (iso) => (iso ? Math.floor((NOW - new Date(iso)) / 864e5) : null)
const isBot = (login) => !login || BOT.test(login)
/** Commits after the rewind point did not exist yet in the snapshot being rebuilt. */
const hadHappened = (iso) => new Date(iso).getTime() <= NOW

/**
 * Redact for public distribution: `node enrich.mjs --public-only`.
 *
 * Two of the org's repos are private; the owner wants to publish this
 * dashboard on laststance.io while keeping today's full 57-repo tool working locally,
 * unchanged. Filtering private rows out in the UI would still ship their data inside the JS
 * bundle for anyone to read — the only way to guarantee they never leave this machine is to
 * never write them into the file `vite build` reads in the first place. See `vite.config.ts`
 * for the alias swap that points the public build at this flag's output.
 */
const IS_PUBLIC = process.argv.includes('--public-only')

const rawReposAll = read('_raw-repos.json').data.organization.repositories.nodes.filter((r) => !r.isArchived)
// Filtered before any derived tallies/sorting below, so `repos.length` and every console tally
// describe only the shipped set without any downstream code having to re-check `isPrivate`.
// Sweep detection deliberately still runs over the *unfiltered* history — see the `sweeps`
// redaction near the bottom of this file for why.
const rawRepos = IS_PUBLIC ? rawReposAll.filter((r) => !r.isPrivate) : rawReposAll
const rawHistory = read('_raw-history.json').data.organization.repositories.nodes
const checks = read('_raw-checks.json')
const suites = read('_raw-suites.json')
const openIssues = read('_raw-issues.json')
const openPRs = read('_raw-prs.json')

const historyByRepo = Object.fromEntries(
  rawHistory.map((n) => [n.name, n.defaultBranchRef?.target?.history ?? null]),
)

/**
 * Finds org-wide sweeps: one mechanical edit applied across many repos in a single sitting.
 *
 * A sweep makes every repo it touched look freshly maintained. The discriminating feature
 * is the *time window*, not the repeated message — `init` and `fix: resolve CodeRabbit
 * review findings` recur across repos over months and are legitimately separate work, so a
 * headline-only match would wrongly discount them.
 */
function detectSweeps(windowMs = 10 * 60 * 1000, minRepos = 3) {
  const byHeadline = new Map()
  for (const node of rawHistory) {
    for (const c of node.defaultBranchRef?.target?.history?.nodes ?? []) {
      const key = c.messageHeadline.trim()
      if (!byHeadline.has(key)) byHeadline.set(key, [])
      byHeadline.get(key).push({ repo: node.name, at: new Date(c.committedDate).getTime() })
    }
  }
  const sweeps = []
  for (const [headline, hits] of byHeadline) {
    if (new Set(hits.map((h) => h.repo)).size < minRepos) continue
    hits.sort((a, b) => a.at - b.at)
    let best = null
    // Slide a window over each commit; keep the burst that covers the most repos.
    for (const start of hits) {
      const inWindow = hits.filter((h) => h.at >= start.at && h.at <= start.at + windowMs)
      const repos = new Set(inWindow.map((h) => h.repo))
      if (repos.size >= minRepos && (!best || repos.size > best.repos.size)) {
        best = { repos, spanMs: Math.max(...inWindow.map((h) => h.at)) - start.at, at: start.at }
      }
    }
    if (best) {
      sweeps.push({
        headline,
        repoCount: best.repos.size,
        spanSeconds: Math.round(best.spanMs / 1000),
        at: new Date(best.at).toISOString(),
        repos: [...best.repos],
      })
    }
  }
  return sweeps.sort((a, b) => b.repoCount - a.repoCount)
}

const sweeps = detectSweeps()
const sweptHeadlines = new Set(sweeps.map((s) => s.headline))

/**
 * Collapses CI into pass / fail / stuck / unknown, plus a separate automation flag.
 *
 * Two GitHub fields disagree and neither is complete on its own. `statusCheckRollup` is a
 * MIN over the contexts of HEAD and misses three repos; `checkSuites` catches those but
 * misses `react-flow-scrollbar`. Their union is 9 repos, not 6.
 *
 * The three that only `checkSuites` sees are all the same thing — Dependabot's own update
 * job (`event: dynamic`) failing — which is a maintenance problem, not a broken build.
 * Merging them into one red dot would say "your build is broken" about a repo whose build
 * is fine, so they are reported as `automationFailing` alongside the build state.
 */
function ciState(repoName, committedDate) {
  const c = checks[repoName]
  const suiteFailures = suites[repoName] ?? []
  const automation = suiteFailures
    .filter((s) => s.event === 'dynamic' || /dependabot/i.test(s.wf))
    .map((s) => ({ workflow: s.wf, ageDays: s.age }))
  // A non-Dependabot suite failure is a real build failure the rollup may have missed.
  const buildSuiteFailures = suiteFailures.filter((s) => !automation.some((a) => a.workflow === s.wf))

  const base = (() => {
    if (!c || c.total === 0) {
      return buildSuiteFailures.length
        ? { state: 'fail', total: 0, failing: buildSuiteFailures.map((s) => s.wf), stuck: [] }
        : { state: 'unknown', total: 0, failing: [], stuck: [] }
    }
    if (c.failing.length) return { state: 'fail', total: c.total, failing: c.failing, stuck: c.stuck }
    if (buildSuiteFailures.length) {
      return { state: 'fail', total: c.total, failing: buildSuiteFailures.map((s) => s.wf), stuck: c.stuck }
    }
    if (c.stuck.length) return { state: 'stuck', total: c.total, failing: [], stuck: c.stuck }
    if (c.state === 'SUCCESS') return { state: 'pass', total: c.total, failing: [], stuck: [] }
    return { state: 'unknown', total: c.total, failing: [], stuck: [], committedDate }
  })()

  return { ...base, automationFailing: automation }
}

/** Issues from a real third party that the maintainer has never replied to. */
function waitingOn(repoName) {
  const mine = openIssues.filter(
    (i) => i.repository.name === repoName && !SELF.has(i.author?.login) && !isBot(i.author?.login),
  )
  const unanswered = mine.filter((i) => !i.comments.nodes.some((c) => SELF.has(c.author?.login)))
  unanswered.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
  return {
    external: mine.length,
    unanswered: unanswered.length,
    oldestDays: unanswered.length ? daysAgo(unanswered[0].createdAt) : null,
    oldest: unanswered[0]
      ? { number: unanswered[0].number, title: unanswered[0].title, author: unanswered[0].author.login, url: unanswered[0].url }
      : null,
  }
}

const WEEKS = 13

const repos = rawRepos.map((r) => {
  const history = historyByRepo[r.name]
  const commits = history?.nodes ?? []

  // "Real" = a human, not a dependency chore, not part of an org-wide sweep.
  const real = commits.filter((c) => {
    const who = c.author.user?.login ?? c.author.name ?? ''
    if (!hadHappened(c.committedDate)) return false
    return !isBot(who) && !CHORE.test(c.messageHeadline) && !sweptHeadlines.has(c.messageHeadline.trim())
  })

  const sparkline = new Array(WEEKS).fill(0)
  for (const c of real) {
    const week = Math.floor(daysAgo(c.committedDate) / 7)
    if (week >= 0 && week < WEEKS) sparkline[WEEKS - 1 - week] += 1
  }

  const target = r.defaultBranchRef?.target
  const prs = openPRs.filter((p) => p.repository.name === r.name)

  return {
    name: r.name,
    url: r.url,
    description: r.description,
    isPrivate: r.isPrivate,
    language: r.primaryLanguage?.name ?? null,
    topics: r.repositoryTopics.nodes.map((t) => t.topic.name),
    stars: r.stargazerCount,

    // Three different answers to "when was this last touched", deliberately kept apart.
    pushedAt: r.pushedAt,
    pushedDaysAgo: daysAgo(r.pushedAt),
    lastRealCommitAt: real[0]?.committedDate ?? null,
    lastRealCommitDaysAgo: real[0] ? daysAgo(real[0].committedDate) : null,
    lastRealCommitHeadline: real[0]?.messageHeadline ?? null,
    /** Days of apparent freshness that come from bots and sweeps rather than work. */
    freshnessInflationDays: real[0] ? daysAgo(real[0].committedDate) - daysAgo(r.pushedAt) : null,

    commits90d: history?.totalCount ?? 0,
    realCommits90d: real.length,
    sparkline,
    sweptBy: sweeps.filter((s) => s.repos.includes(r.name)).map((s) => s.headline),

    // GitHub reports CI and reply state only as of now, so a rewound snapshot must admit it.
    ci: IS_HISTORICAL
      ? { state: 'unknown', total: 0, failing: [], stuck: [], automationFailing: [], reconstructed: false }
      : { ...ciState(r.name, target?.committedDate), reconstructed: true },
    issues: IS_HISTORICAL
      ? { open: r.issues.totalCount, external: 0, unanswered: 0, oldestDays: null, oldest: null, reconstructed: false }
      : {
          open: r.issues.totalCount,
          ...waitingOn(r.name),
          // Public builds must not name external issue authors: the wait duration is not an
          // identity, but the handle/title/url are. Redacted here (spread last, so it wins over
          // `waitingOn`'s `oldest`) rather than in the UI, so the data never leaves the
          // generator — `triageModel.ts`'s count-only fallback is what renders this branch.
          ...(IS_PUBLIC ? { oldest: null } : {}),
          reconstructed: true,
        },
    prs: {
      open: r.pullRequests.totalCount,
      external: prs.filter((p) => !SELF.has(p.author?.login) && !isBot(p.author?.login)).length,
      draft: prs.filter((p) => p.isDraft).length,
      reconstructed: !IS_HISTORICAL,
    },
    latestRelease: r.latestRelease
      ? { tag: r.latestRelease.tagName, daysAgo: daysAgo(r.latestRelease.publishedAt) }
      : null,
  }
})

repos.sort((a, b) => (a.lastRealCommitDaysAgo ?? 9999) - (b.lastRealCommitDaysAgo ?? 9999))

/**
 * Public builds must not name private repos in `sweeps[].repos`, but `repoCount` and
 * `spanSeconds` stay as originally measured: the sweep really did touch that many repos in that
 * window, and shrinking the count to match the redacted name list would misreport a detection
 * fact in order to protect one.
 */
const publicRepoNames = new Set(rawRepos.map((r) => r.name))
const outputSweeps = IS_PUBLIC
  ? sweeps.map((s) => ({ ...s, repos: s.repos.filter((name) => publicRepoNames.has(name)) }))
  : sweeps

const payload = {
  generatedAt: new Date(NOW).toISOString(),
  asOfDaysAgo: AS_OF_DAYS,
  org: 'laststance',
  self: [...SELF],
  weeks: WEEKS,
  sweeps: outputSweeps,
  repos,
}

const outFile = IS_PUBLIC
  ? IS_HISTORICAL
    ? 'repos.enriched.public.prev.json'
    : 'repos.enriched.public.json'
  : IS_HISTORICAL
    ? 'repos.enriched.prev.json'
    : 'repos.enriched.json'
fs.writeFileSync(path.join(HERE, outFile), JSON.stringify(payload, null, 2))
console.log(
  `wrote            ${outFile}${IS_HISTORICAL ? ` (as of ${AS_OF_DAYS}d ago)` : ''}${IS_PUBLIC ? ' [PUBLIC]' : ''}`,
)
if (IS_PUBLIC) {
  const droppedCount = rawReposAll.length - rawRepos.length
  console.log(`dropped          ${droppedCount} private repo${droppedCount === 1 ? '' : 's'}`)
}

const tally = (fn) => repos.filter(fn).length
console.log(`repos            ${repos.length}`)
console.log(`sweeps detected  ${sweeps.length} (touching ${new Set(sweeps.flatMap((s) => s.repos)).size} repos)`)
console.log(`ci fail/stuck/unknown  ${tally((r) => r.ci.state === 'fail')} / ${tally((r) => r.ci.state === 'stuck')} / ${tally((r) => r.ci.state === 'unknown')}`)
console.log(`someone waiting  ${tally((r) => r.issues.unanswered > 0)}`)
console.log(`automation red   ${tally((r) => r.ci.automationFailing.length > 0)}`)
console.log(`no real commit in 90d  ${tally((r) => r.realCommits90d === 0)}`)
console.log(`freshness inflated >=7d  ${tally((r) => (r.freshnessInflationDays ?? 0) >= 7)}`)

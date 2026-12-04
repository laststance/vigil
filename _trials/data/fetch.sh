#!/usr/bin/env bash
# Refreshes every raw GitHub payload the trials render, then rebuilds the fixtures.
#
# Why it exists: the enriched fixture is derived from five different GitHub shapes, and two of
# them disagree with each other (see RESEARCH.md §2.2). Keeping the fetch in one script means a
# refresh can never pick up three of the five and silently drop the CI reconciliation.
#
# Run from this directory. Measured cost of a full refresh: 4 GraphQL points of 5000/hr, ~11s.
set -euo pipefail

cd "$(dirname "$0")"

ORG=laststance
# The personal account owns these repos; `gh`'s active account is the work one.
TOKEN="$(gh auth token --user ryota-murakami)"
SINCE="$(node -e 'console.log(new Date(Date.now() - 90 * 864e5).toISOString())')"

echo "→ repos, issues, PRs, releases, rollup"
GH_TOKEN="$TOKEN" gh api graphql -F org="$ORG" -F query=@gql-laststance.graphql > _raw-repos.json

echo "→ 90d commit history (for sweep detection and sparklines; since $SINCE)"
GH_TOKEN="$TOKEN" gh api graphql -F org="$ORG" -F query=@gql-hist.graphql > _raw-history.json

echo "→ statusCheckRollup contexts"
GH_TOKEN="$TOKEN" gh api graphql -F owner="$ORG" -F query=@gql-checks.graphql > /tmp/radar-checks.json
node shape-checks.mjs

echo "→ checkSuites (catches the red builds the rollup misses)"
GH_TOKEN="$TOKEN" gh api graphql -F owner="$ORG" -F query=@gql-suites.graphql > /tmp/radar-suites.json
node shape-suites.mjs

echo "→ open issues and PRs with authors and replies"
GH_TOKEN="$TOKEN" gh api graphql -F q="org:$ORG is:issue is:open sort:created-asc" -F query=@gql-issues.graphql > /tmp/radar-issues-p1.json
CURSOR="$(node -e 'console.log(require("/tmp/radar-issues-p1.json").data.search.pageInfo.endCursor)')"
GH_TOKEN="$TOKEN" gh api graphql -F q="org:$ORG is:issue is:open sort:created-asc" -F cursor="$CURSOR" -F query=@gql-issues.graphql > /tmp/radar-issues-p2.json
GH_TOKEN="$TOKEN" gh api graphql -F q="org:$ORG is:pr is:open" -F query=@gql-issues.graphql > /tmp/radar-prs.json
node -e '
const fs = require("fs")
const nodes = (f) => require(f).data.search.nodes
fs.writeFileSync("_raw-issues.json", JSON.stringify([...nodes("/tmp/radar-issues-p1.json"), ...nodes("/tmp/radar-issues-p2.json")]))
fs.writeFileSync("_raw-prs.json", JSON.stringify(nodes("/tmp/radar-prs.json")))
'

echo "→ enrich"
node enrich.mjs
RADAR_AS_OF_DAYS=7 node enrich.mjs

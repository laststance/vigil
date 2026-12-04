# Vigil

Laststance's "needs attention" triage board for the org's repositories.

**Live site:** https://vigil-three-coral.vercel.app (the `pnpm build:public` build, public repos only)

GitHub's own signals lie about neglect: `pushed_at` moves every time a bot merges a dependency
bump, so a repo can look freshly maintained for months after the last real human commit. Vigil
reads through that noise — four lanes (build red, someone waiting, automation broken, CI blind)
plus a fifth band for repos whose apparent freshness is inflated by bots — and sorts each one by
what actually got worse, not by arrival order.

See [`_trials/RESEARCH.md`](_trials/RESEARCH.md) for the measurements and design evidence
behind these choices, and `_trials/COMPARISON.md` for why this layout (of three built and
compared) was the one promoted into `src/`.

## Two-build model

The org also has private repos. Vigil ships as two builds from the same source so the public
site never sees them:

- `pnpm build` — every repo, private ones included, for local use only. Renders `data/repos.enriched.json`.
- `pnpm build:public` — public repos only, with external issue authors reduced to a bare
  count (no handle, title, or URL). Renders `data/repos.enriched.public.json` via a Vite alias
  swap (`vite.config.ts`), so the private fixture is never opened during a public build — not
  just filtered out of it afterwards.

## Refreshing data

```sh
pnpm dev              # http://127.0.0.1:4181
./data/fetch.sh       # refetch raw GitHub payloads, rebuild the full fixtures
pnpm data:public      # rebuild the redacted public fixture from those payloads
```

`.github/workflows/refresh-public-data.yml` runs the public refresh weekly (and on demand) in
CI, using the runner's own repo-scoped `GITHUB_TOKEN` — which cannot see the org's private repos
at all — and commits the result back to `main` only when it actually changed.

## Data is gitignored on purpose

`data/repos.enriched.json`, `data/repos.enriched.prev.json`, and every `data/_raw-*.json`
payload are gitignored: they embed the private repos' names and data, and must never enter this
history. Only the redacted `data/repos.enriched.public.json` is committed — see the comment
block at the top of `.gitignore` for the full boundary.

This repository is **public**. It was private until 2026-12, because the research archive in
`_trials/` named private repos in its prose and showed them in its screenshots. Before it went
public:

- the private repo names in `_trials/RESEARCH.md` and `_trials/pattern-*/PATTERN.md` were
  replaced with `(private repo)`;
- every committed `*.png` (`screenshots/` and `_trials/pattern-*/screenshots/`) was captured
  again from the public build;
- the repository restarted from one commit with no history, so no old file or image is
  reachable.

If you add a screenshot, capture it from `pnpm build:public` + `vite preview`, never from
`pnpm dev` (which renders the full fixture). A text scan, `git grep` included, cannot see a name
inside an image.

## Deploy

`vercel.json` pins the deployed build to `pnpm build:public`, never the default `pnpm build`.
That is belt and braces: the full fixture is gitignored, so a deploy that tried the default
build would fail to resolve its import rather than quietly publish private rows.

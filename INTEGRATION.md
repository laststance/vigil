# Bringing Vigil onto laststance.io

Notes for the version of us that picks this up later. The short version: it is a normal port,
with exactly one thing that has to be got right, and one cheap mechanism that gets it right.

## The one constraint

`laststance.io` is a **public** repository, and so is this one now (see the README). A local
checkout still holds files that would leak the org's private repos if they crossed over:

| | Caught by `git grep`? |
|---|---|
| `data/repos.enriched.json` + `.prev.json` (full fixtures) | yes |
| `data/_raw-*.json` (raw GitHub payloads) | yes |
| `_trials/RESEARCH.md`, two `_trials/pattern-*/PATTERN.md` (prose) | fixed — names replaced with "(private repo)" |
| `data/enrich.mjs` comments | fixed — names replaced with "two of the org's repos" |
| **`_trials/pattern-*/screenshots/*.png`** | **no — the names are pixels** (recaptured from the public build) |

The last row is the one that bites. A clean text scan says nothing about the images.

## Shape A — don't port at all

The public build is already deployed and contains none of the above (verified by fetching the
live bundle and grepping it). laststance.io can link to it, or iframe it, and be done. Zero
port, zero risk, and it stays on one deploy cadence.

Worth actually considering before doing Shape B — the reason to port is wanting the site's own
header/footer/theme around it, not anything technical.

## Shape B — port the source

Copy **only** `src/`, `vite.config.ts`'s alias idea, and `data/` minus the full fixtures and raw
payloads. Leave `_trials/` and `screenshots/` here; they are the research archive.

Then:

1. **Add the commit guard** (below). Without it, one `git add -A` in a checkout where someone
   has run `pnpm data` locally publishes the full fixture. This is the whole risk, and it is a
   six-line hook.
2. **Prefix the design tokens.** `laststance.io/src/styles/global.css` runs Tailwind v4 through
   the `@config '../../tailwind.config.ts'` bridge and defines no `@theme` of its own. Vigil's
   `@theme` tokens (`--color-canvas`, `--color-fg-1`, `--color-status-*`) would become
   site-wide utilities, so rename them `--color-vigil-*`.
3. **`'use client'`** on the interactive tree — `useRowCursor` owns the `j`/`k`/`Enter` handlers.
4. **Decide the theme.** The site is light-first (`bg-zinc-50 dark:bg-black`, ~289 `dark:`
   classes, next-themes). Vigil is dark-only and its palette research assumed dark. Either
   embed it as a deliberately dark console panel, or budget for re-deriving the colour ladder —
   it is not a find-and-replace.
5. **Move the refresh workflow, don't rewrite it.** `.github/workflows/refresh-public-data.yml`
   works as-is in laststance.io, and is *safer* there: a repo-scoped `GITHUB_TOKEN` cannot see
   the org's private repos at all, so CI physically cannot generate a fixture containing them.
   Only a human running `pnpm data` locally can — which is what the guard is for.

Note `data/fetch.sh` already prefers `$GH_TOKEN` when set and falls back to
`gh auth token --user ryota-murakami`, so it runs in both places unchanged.

## The commit guard

`laststance.io` already has `.husky/pre-commit` containing `pnpm lint-staged`. **Append** to it;
do not replace it:

```sh
# Vigil's full fixtures and raw payloads name the org's private repos. They are gitignored,
# but `git add -f` and a stale ignore rule both get past that — this is the backstop.
if git diff --cached --name-only | grep -Eq '(repos\.enriched\.(json|prev\.json)|_raw-.*\.json)$'; then
  echo "refusing to commit a full Vigil fixture — it names private repos" >&2
  exit 1
fi
```

Verify it works by trying to commit one on purpose. A guard nobody has seen fail is a guard
nobody knows is wired up.

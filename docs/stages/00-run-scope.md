# Stage 00 — Run scope, isolation, and dependencies

Parent: [PLANE.md](../../PLANE.md). This file is subordinate to `PLANE.md`.

## Workspace

1. Start a monotonic total timer and record stage durations as they finish, including tool
   preparation and review wait. Record the absolute repository path, Node.js and npm versions, OS, model, run mode, plan
   revision, `tool-policy`, `tools-revision`, and `cache-policy`. Compare total run times only
   inside a series whose full key matches. The target Node.js version is `24.15.0`; a newer
   `24.x` is recorded and marked incomparable with the `24.15.0` series.
2. Create a unique, empty directory in a writable temporary location. If subagents can only access
   the project workspace, use `<repo-root>/build/llm-runs/` and record the absolute path. Keep the
   directory for inspection.
3. Build the client from [the specification](../spec/setup.md), [opcodes](../spec/opcodes.md),
   and [listings](../spec/listings.md). Exclude the root `src/`, manifests, lockfile, installed
   dependencies, and build output. Exclude code from other branches, commits, earlier runs, and
   external clients. Generate starter files and a fresh lockfile in the run directory. Record
   `git status --short --branch` and `git rev-parse HEAD` before the run.
4. **No commits or new branches, including those created by subagents or automatic isolation.**
   `add`, `commit`, `branch`, `checkout`, `switch`, `stash`, `reset`, `clean`, `worktree`, `init`,
   and `push` are prohibited, as are changes to the Git index, refs, or history. Preserve the
   user's source working tree.
5. Use `<repo-root>/.env` as the sole source of live settings. Read credentials and other sensitive
   values only at launch. If an approval mechanism requires
   the destination before launch, inspect only the configured login host and port and optional game
   host and port; do not read credentials for this purpose. The game server may also be selected
   from the login server response. Pass live settings through the child environment, clear inherited
   client settings, and preserve the absence
   of the optional `L2_GAME_IP`. Treat the source `.env` as read-only. Keep usernames, passwords,
   session keys, and authentication payloads out of arguments, stdout, reports, and subagent
   assignments. Only `.env.example` belongs in the run directory.
6. Use one `package.json` at the root of the run directory.

## Series key

`planRevision + toolPolicy + toolsRevision + cachePolicy + Node.js + npm + OS + model +
serverSettingsHash`

Never compare a `fixed` run with a `generated` run, or a `cold-online` run with a
`seeded-offline` run, in one median. Report the key in `RUN_REPORT.md`. `serverSettingsHash` covers
the login and game server settings, including the literal `L2_GAME_IP` value (empty when unset);
credentials are excluded. Compute it only at authorized live launch, not during offline setup or
review. If no launch was attempted, mark the hash unavailable and do not compare the run with live
series. The current `plan-revision` is `8`.

## Dependency installation

Use `npm.cmd` in PowerShell if execution of `npm.ps1` is restricted. Keep the writable cache inside
the run directory and use the manifest's exact pinned versions.

- `cache-policy: cold-online` (control):
  `npm install --cache .npm-cache --no-audit --no-fund` to create `package-lock.json`.
- `cache-policy: seeded-offline` (fast):
  copy `<repo-root>/.benchmark-cache/npm` to `<run>/.npm-cache`, then run
  `npm install --offline --cache .npm-cache --no-audit --no-fund`. If the seed is incomplete,
  fall back to `cold-online`, record the fallback, and keep the run in the `cold-online` subseries.
- On registry failure (`ENOTFOUND`, network `EACCES`), seed the cache from available metadata and
  tarballs and retry `--offline`. If the cache is still incomplete, use approved registry access
  with bounded retries or report the blocking dependency.
- Local acceptance reproduces the installation from the lockfile with
  `npm ci --offline --cache .npm-cache --no-audit --no-fund` after the cache is populated.
  Record the cache policy, actual commands, and exit codes.

The seed cache never replaces a fresh lockfile; the lockfile is still generated in the run.

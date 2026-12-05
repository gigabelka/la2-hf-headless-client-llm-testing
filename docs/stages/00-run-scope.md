# Stage 00 — Run scope, isolation, and dependencies

Parent: [PLAN.md](../../PLAN.md). This file is subordinate to `PLAN.md`.

## Workspace

1. Before creating the run directory, start the total timer and run `node --version` and
   `npm --version`. Record the actual versions, absolute repository path, OS, model, run mode,
   plan revision, `tool-policy`, `tools-revision`, and `cache-policy`. The target Node.js version
   is exactly `24.21.0` for comparative runs. If unavailable, report `BLOCKED` before creating
   the run directory. Use a newer `24.x` only for an explicitly requested out-of-series run;
   record the exact version and mark the run `incomparable`.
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
series. Use the current `plan-revision` from [PLAN.md](../../PLAN.md#series-key).

## Execution environment

On Windows, sandbox restrictions can block the launcher's child processes. Recognize these
symptoms separately from npm registry or cache errors:

| Stage | Typical symptom | Operation |
| --- | --- | --- |
| `prepare`, `local` | `launcher: spawn EPERM` | Launching child processes with piped stdio |
| `gate` | `cannot verify active clients: spawnSync powershell EPERM` | Active-client inspection via PowerShell |
| `live` | `spawn EPERM` | Launching the live client |

`launcher: spawn EPERM` can indicate a restriction on child-process creation or piped
stdio. Sandbox `Access denied` from OS or process queries is also an environment restriction,
not a client defect; never treat failed process inspection as proof that no client is running.
If `Get-CimInstance` is denied while collecting OS metadata, record `[System.Environment]::OSVersion`
and identify it as the source. A denied active-client query instead leaves the gate unpassed.

If the runner is already known to require approval for a stage command, request it upfront for
that specific command, after its prerequisites are met. Once one command in the table above has
failed from the sandbox restriction, every remaining command in the table is known to require
approval for the rest of the run, `gate` included. Do not combine approvals across local
acceptance, independent review, the gate, and live authorization. Otherwise, record the failed
command and output. If the restriction is confirmed and the process
state is known, retry the affected command once through the platform's explicit, one-shot
approval flow, with a specific justification. For `prepare`, follow the
[fixed prepare recovery rule](02-scaffold.md#recovering-from-a-failed-fixed-prepare). If process
state is unknown or approval is denied, stop and report `BLOCKED`; never bypass the denial, change
copied tools, or substitute direct client execution. Apply the separate
[live authorization and retry rules](07-live.md) to `live`.

## Timing

Use one orchestrator-side monotonic clock across stages. For PowerShell, start
`$timer = [System.Diagnostics.Stopwatch]::StartNew()` in a persistent controller and record
`$timer.Elapsed.TotalMilliseconds` at each boundary; do not start a new timer per shell call.
`Get-Date` is not a monotonic substitute. If each tool call starts a separate PowerShell process
on the same Windows host, save `[System.Diagnostics.Stopwatch]::GetTimestamp()` at preflight and
at each boundary in the orchestrator, with `[System.Diagnostics.Stopwatch]::Frequency`. Convert
elapsed ticks using `(end - start) * 1000 / frequency`; do not rely on a `$timer` or run path
stored in another shell process. Record total time from before preflight through completion of
the report.
For fixed tools, measure `tool-preparation-ms` from immediately before copying the tools through
the end of their permitted verification, excluding client extraction and dependency installation.
For generated tools, measure `tool-authoring-ms` from the first tool prompt through verification.
Take a monotonic reading immediately before each review dispatch and as soon as the verdict is
returned; subtract the readings. Time the handoff separately. Record approval wait separately
from command execution if measured; the continuous total still includes the wait.
Keep ISO timestamps for chronology only. If a duration could not be measured, record `unavailable`
with the reason; do not reconstruct it from mtimes. See [reporting](08-report.md).

## Dependency installation

Before the first install, confirm the isolated run directory is writable and that its
`.npm-cache` can be created or written. Use that cache on every install, including the first;
do not fall back to the user cache. Use `npm.cmd` in PowerShell if execution of `npm.ps1` is
restricted, and use the manifest's exact pinned versions.

- `cache-policy: cold-online` (default for a clean checkout; no seed is shipped):
  `npm install --cache .npm-cache --no-audit --no-fund` to create `package-lock.json`.
- `cache-policy: seeded-offline` (only with a prepared seed):
  copy `<repo-root>/.benchmark-cache/npm` to `<run>/.npm-cache`, then run
  `npm install --offline --cache .npm-cache --no-audit --no-fund`. If the requested seed is missing or incomplete,
  fall back to `cold-online`, record the fallback, and keep the run in the `cold-online` subseries.
- On `EACCES`, distinguish a denied write to the cache/log path from denied registry access;
  both can occur in one command. For a cache error, restore a writable isolated cache before
  retrying. For a registry failure (`ENOTFOUND` or network `EACCES`), use an available seed with
  `--offline` or approved registry access with bounded retries. Do not seek network approval
  to fix a cache-write error. If the dependency still cannot be installed, report `BLOCKED`.
  Apply the [fixed prepare recovery rule](02-scaffold.md#recovering-from-a-failed-fixed-prepare)
  to any new `prepare` invocation after a failed one.
- Local acceptance reproduces the installation from the lockfile with
  `npm ci --offline --cache .npm-cache --no-audit --no-fund` after the cache is populated.
  Record the cache policy, actual commands, and exit codes.

The seed cache never replaces a fresh lockfile; the lockfile is still generated in the run.

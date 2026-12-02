---
name: run
description: Connect a HighFive client and keep the character online, run a timed smoke check, or perform benchmark acceptance under PLANE.md.
---

## Benchmark acceptance

Follow the [stage order](../../../PLANE.md#stage-order), then the
[local acceptance](../../../docs/stages/05-local-acceptance.md),
[review](../../../docs/stages/06-review.md), [live](../../../docs/stages/07-live.md), and
[report](../../../docs/stages/08-report.md) stages. For the full role sequence, use
[full-roles](../../../docs/stages/full-roles.md). For an existing client, use
[existing-review](../../../docs/stages/existing-review.md). For a new client, the benchmark must launch the reviewed
`dist/index.js`, not `npm run dev`. PLANE benchmark acceptance requires a complete `IN_GAME`
line followed by the [entry dwell](../../../PLANE.md#live-acceptance-entry-dwell); after the dwell
the launcher stops the client and confirms cleanup. `14/14`, the final report, and its
`pingsAnswered` count are not collected and are recorded unverified; ping replies are exercised
during the dwell.

## Persistent server session

Use this path when the user asks to connect to the server, log in with the character, or keep the
character online without asking for a benchmark or timed smoke check. Follow the
[persistent session contract](../../../PLANE.md#persistent-server-session).

1. Select the client directory and verify `npm run typecheck` and `npm run selftest` (`12/12`).
   Inspect whether the client implements `--stay-online`. If not, the persistent session is not
   available until the client is updated; do not launch the timed mode as a substitute.
2. Load settings only at launch and inject them as described below. Start
   `npm run dev -- --stay-online` in a managed background process or dedicated terminal.
   Do not use the fixed benchmark launcher. Bound the wait for entry, not the online session.
3. Wait for a complete `IN_GAME` line and verify the process is still running at handoff. Report
   that observation and how to stop the session (Ctrl+C in its terminal or stopping its managed
   task). Do not terminate it after the line; `--stay-online` has no post-entry deadline. If the
   connection drops, report the failure without restarting on the same account automatically.

## Standalone run

Use this timed smoke check only when the user explicitly wants to verify the client, not to
leave the character online.

Use the [local build workflow](../build-l2/SKILL.md#local-scaffold-or-build) for build requests.

1. Use the selected client directory with `src/index.ts` as the working directory.
2. Before connecting, confirm that `npm run typecheck` and `npm run selftest` both exit 0 and that
   the self-test reports `self-tests: 12/12`.
3. Use the selected client's local `.env` if present. For an isolated client under `build/llm-runs/`
   with settings in the repository root, use the child environment procedure in
   [Run scope](../../../docs/stages/00-run-scope.md) to load the root `.env` at launch. Keep the
   file read-only and pass its values only via the child environment. Launch `npm run dev` with a
   120-second external timeout. In PowerShell, use `npm.cmd` if execution of `npm.ps1` is
   restricted. After a timeout, confirm process-tree exit before retrying on the same account.
   If monitoring a redirected log while the child is writing, stream it or open it with
   `FileShare.ReadWrite` on Windows rather than using `ReadAllText`. A monitor error does not
   confirm a session; verify the previous process tree has stopped before retrying.
4. Check the exit code and the single `=== REPORT ===` block against the report format in
   [DebugTools](../../../docs/spec/listings.md). Record the state path, test count, keepalive
   duration, and redacted `notes`. A successful run reaches `IN_GAME`, stays connected for at least
   10 seconds, reports `PASS` with `14/14` and a `pingsAnswered` count (which can be `0`), and exits
   0. On failure, record the ping count if reported and give `debug-l2` the last state and the
   observed symptom.

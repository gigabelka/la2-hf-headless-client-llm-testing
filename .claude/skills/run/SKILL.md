---
name: run
description: Run a standalone HighFive client against a live server, or follow PLANE.md for full benchmark acceptance.
---

## Benchmark acceptance

Follow the [stage order](../../../PLANE.md#stage-order), then the
[local acceptance](../../../docs/stages/05-local-acceptance.md),
[review](../../../docs/stages/06-review.md), [live](../../../docs/stages/07-live.md), and
[report](../../../docs/stages/08-report.md) stages. For the full role sequence, use
[full-roles](../../../docs/stages/full-roles.md). For an existing client, use
[existing-review](../../../docs/stages/existing-review.md). PLANE benchmark acceptance stops at
`IN_GAME`; `14/14`, keepalive, and ping counts are not observed and are recorded unverified.

## Standalone run

This contract applies to standalone runs only.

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
4. Check the exit code and the single `=== REPORT ===` block against the report format in
   [DebugTools](../../../docs/spec/listings.md). Record the state path, test count, keepalive
   duration, and redacted `notes`. A successful run reaches `IN_GAME`, stays connected for at least
   60 seconds, reports `PASS` with `14/14` and a `pingsAnswered` count (which can be `0`), and exits
   0. On failure, record the ping count if reported and give `debug-l2` the last state and the
   observed symptom.

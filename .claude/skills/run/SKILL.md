---
name: run
description: Run a standalone HighFive client against a live server, or follow PLANE.md for full benchmark acceptance.
---

## Benchmark acceptance

For Lite, copy the versioned tools into the run and follow the plan's fixed-tool workflow.

For a new-client benchmark, follow the live handoff for the
[full role sequence](../../../PLANE.md#required-subagents) or [Lite](../../../PLANE.md#from-scratch-lite-workflow).
For an [Existing client review](../../../PLANE.md#existing-client-review-workflow), establish the live scope before the baseline.
Use the plan's [acceptance checks](../../../PLANE.md#acceptance-checks),
[launcher verification](../../../PLANE.md#launcher-verification), [retry rules](../../../PLANE.md#retrying-live-checks),
and [report criteria](../../../PLANE.md#agent-report).

## Standalone run

Use the [local build workflow](../build-l2/SKILL.md#local-scaffold-or-build) for build requests.

1. Use the selected client directory with `src/index.ts` as the working directory.
2. Before connecting, confirm that `npm run typecheck` and `npm run selftest` both exit 0 and
   that the self-test reports `self-tests: 12/12`.
3. Use the selected client's local `.env` if present. For an isolated client under `build/llm-runs/`
   with settings in the repository root, use the [child environment procedure](../../../PLANE.md#run-scope-and-inputs)
   to load the root `.env` at launch. Keep the file read-only and pass its values only via the
   child environment. Launch `npm run dev` with a 120-second external timeout. In
   PowerShell, use `npm.cmd` if execution of `npm.ps1` is restricted. After a timeout, confirm
   process-tree exit before retrying on the same account.
4. Check the exit code and the single `=== REPORT ===` block against the [report format](../../../PLANE.md#srcdebugdebugtoolsts-self-debug-toolkit--copy-verbatim).
   Record the state path, test count, keepalive duration, and redacted `notes`. A successful run
   reaches `IN_GAME`, stays connected for at least 60 seconds, reports `PASS` with `14/14` and a
   `pingsAnswered` count (which can be `0`), and exits 0. On failure, record the ping count if
   reported and give `debug-l2` the last state and the observed symptom.

---
name: run
description: Run a standalone HighFive client against a live server, or follow PLANE.md for full benchmark acceptance.
---

## Benchmark acceptance

Use [Acceptance checks](../../../PLANE.md#acceptance-checks) from the isolated run directory.
Complete the local checks first. Use a single launcher to run `npm run dev` and then `npm start`
after the first process exits. Apply the external timeout to each run and measure keepalive from
the standalone `IN_GAME` line using a monotonic clock.

At each live launch, inject the source `.env` into the child environment after clearing inherited
client settings, as specified in [Run scope and inputs](../../../PLANE.md#run-scope-and-inputs).
Use the [benchmark report criteria](../../../PLANE.md#agent-report) after both commands finish.

## Standalone run

1. Use the selected client directory with `package.json`, `src/`, and installed dependencies.
   For a build request, use `build-l2`. Treat the client's `.env` as read-only.
2. Confirm that `npm run typecheck` exits 0 and that `npm run selftest` exits 0 with
   `self-tests: 12/12`.
3. Run `npm run dev` with the external timeout from the acceptance checks. In PowerShell, use
   `npm.cmd` if execution of `npm.ps1` is restricted.
4. Check the exit code and the single `=== REPORT ===` block. Record the state path, test count,
   keepalive duration, `pingsAnswered` when present, and redacted `notes`. A successful run reaches
   `IN_GAME`, stays connected for at least 60 seconds, reports `PASS` with `14/14`, and exits 0.
   On failure, give `debug-l2` the last state and the observed symptom.

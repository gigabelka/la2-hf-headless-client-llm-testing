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

1. Use the selected client directory with `src/index.ts` as the working directory. For a build
   request, use `build-l2`.
2. Before connecting, confirm that `npm run typecheck` and `npm run selftest` both exit 0 and
   that the self-test reports `self-tests: 12/12`.
3. Use the selected client's local `.env` if present. For an isolated client under `build/llm-runs/`
   with settings in the repository root, use the [child environment procedure](../../../PLANE.md#run-scope-and-inputs)
   to load the root `.env` at launch. Keep the file read-only and pass its values only via the
   child environment. Launch `npm run dev` with a 120-second external timeout. In
   PowerShell, use `npm.cmd` if execution of `npm.ps1` is restricted.
4. Check the exit code and the single `=== REPORT ===` block. Record the state path, test count,
   keepalive duration, `pingsAnswered` when present, and redacted `notes`. A successful run reaches
   `IN_GAME`, stays connected for at least 60 seconds, reports `PASS` with `14/14`, and exits 0.
   On failure, give `debug-l2` the last state and the observed symptom.

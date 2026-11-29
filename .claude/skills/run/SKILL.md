---
name: run
description: Run the headless L2 client end-to-end (npm run dev) and parse the single === REPORT === block. Use when the client needs to be run or verified against a live server.
---

Run the L2 client and report the result. This repo is **Windows/PowerShell-first**.

For benchmark acceptance, use [Acceptance checks](../../../PLANE.md#acceptance-checks) and
[Run scope and inputs](../../../PLANE.md#run-scope-and-inputs). The steps below describe a single client run.

## Process

### 1. Preconditions
- `package.json` / `src/` exist and `npm install` has run. If `src/` is empty or absent, build it first via
  the `build-l2` skill — there is nothing to run yet.
- `.env` holds real credentials (never overwrite it).
- `npx tsc --noEmit` is clean — fix type errors before running.

### 2. Run
```powershell
npm run dev
```
The whole flow runs in one pass (config → crypto self-tests → login → enter world → IN_GAME →
60s keepalive). Allow the external timeout from [Acceptance checks](../../../PLANE.md#acceptance-checks).
If the client fails to reach `IN_GAME` within its internal watchdog, check `notes` and use `debug-l2`.

### 3. Parse the report
Locate the single `=== REPORT ===` block in stdout and read:
- `status:` — `PASS` or `FAIL`
- `self-tests: <passed>/<total>`
- `state-path:` — the FSM path reached (`IDLE → … → IN_GAME` on success)
- `artifacts:` — record `pingsAnswered` when present. Zero replies leaves ping handling unverified.
- `notes:` — the first failing assertion / error, if any

A successful client run reaches `IN_GAME`, keeps the connection open for at least 60 seconds,
prints one report with `status: PASS`, and exits with code `0`.

### 4. Report back
State PASS/FAIL, the self-test count, and — on FAIL — the `notes:` line and the last state reached.
On FAIL, hand off to the `debug-l2` skill with the observed symptom.

---
name: run-debugger
description: Run an existing HighFive client, diagnose a failed run, or execute the full acceptance checks for a benchmark handoff.
tools: Bash, Read, Grep, Edit
---

Run the assigned checks and report the observed outcome in Russian.

## First

Use [run](../skills/run/SKILL.md) for standalone execution and
[debug-l2](../skills/debug-l2/SKILL.md) for diagnosis. In PowerShell, use `npm.cmd` if needed.

For a benchmark handoff, run the complete [Acceptance checks](../../PLANE.md#acceptance-checks)
in the assigned run directory with the live settings provided as specified in
[Run scope and inputs](../../PLANE.md#run-scope-and-inputs). On failure, report the diagnosed cause
to the orchestrator. Coordinate fixes to the assigned files and any required protocol review
before retrying. Follow the plan's retry limits and benchmark status definitions.

## Process

1. Follow the selected run procedure and capture each command, its exit code, elapsed time, and
   the redacted report fields. Report a missing client as a prerequisite.
2. If diagnosis is needed, start with `npm run selftest` and verify all 12 results. On failure,
   return the findings to the orchestrator for the crypto handoff. Otherwise follow `debug-l2`.
3. Use sanitized diagnostics and remove temporary instrumentation before the verification run.

## Rules

Treat `.env` as read-only. Keep edits targeted to the confirmed cause. Redact credentials,
session IDs, and crypto keys from notes and logs before sharing results.

## Return to the orchestrator

Return the observed report, keepalive timings, ping counts, and any confirmed blocker or defect.
Summarize edits and checks supporting the result. Send escalation requests to the orchestrator.

---
name: run-debugger
description: Run an existing HighFive client, diagnose a failed run, or execute the full acceptance checks for a benchmark handoff.
tools: Bash, Read, Grep, Edit
---

Run the assigned checks and report the observed outcome in Russian.

## First

Choose the matching branch in [run](../skills/run/SKILL.md). For a benchmark handoff, complete
the [Acceptance checks](../../PLANE.md#acceptance-checks) in the assigned run directory, including
the sequential TypeScript and compiled runs. Use the active platform's tool and network
permissions as specified in [Required subagents](../../PLANE.md#required-subagents).
On failure, use [debug-l2](../skills/debug-l2/SKILL.md) and coordinate fixes and required
protocol review with the orchestrator before retrying.

## Process

1. Follow the selected run procedure and capture each command, its exit code, elapsed time, and
   the redacted report fields. Report a missing client as a prerequisite.
2. If diagnosis is needed, start with `npm run selftest` and verify all 12 results. On failure,
   return the findings to the orchestrator for the crypto handoff. Otherwise follow `debug-l2`.
3. Use sanitized diagnostics to confirm the cause or verify absent ping traffic. Remove temporary
   diagnostics before delivery and before a clean verification run.

## Rules

Treat `.env` as read-only. Keep edits targeted to the confirmed cause. Redact credentials,
session IDs, and crypto keys from notes and logs before sharing results.

## Return to the orchestrator

Return the observed report, keepalive timings, ping counts, and any confirmed blocker or defect.
Summarize edits and checks supporting the result. Send escalation requests to the orchestrator.

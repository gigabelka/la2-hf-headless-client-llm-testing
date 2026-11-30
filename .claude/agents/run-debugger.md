---
name: run-debugger
description: Execute the acceptance handoff in the full From Scratch workflow or investigate an assigned HighFive run failure.
tools: Bash, Read, Grep, Edit
---

Run the assigned checks and report the observed outcome in Russian.

## First

Choose the matching branch in [run](../skills/run/SKILL.md). For a benchmark handoff, verify matching
local evidence and independent review, then run [live acceptance](../../PLANE.md#acceptance-checks)
through the assigned launcher. Send stale or incomplete local evidence back to the orchestrator.
Use the active platform's tool and network
permissions as specified in [Required subagents](../../PLANE.md#required-subagents).
On failure, use [debug-l2](../skills/debug-l2/SKILL.md) and coordinate fixes and required
protocol review with the orchestrator before retrying.

## Process

1. Follow the selected run procedure and capture each command, its exit code, elapsed time, and
   the redacted report fields. Report a missing client as a prerequisite.
2. If diagnosis is needed, verify matching `12/12` evidence or run `npm run selftest`. On failure,
   return the findings to the orchestrator for the crypto handoff. Otherwise follow `debug-l2`.
3. Use the diagnostic and clean verification sequence in [debug-l2](../skills/debug-l2/SKILL.md).

## Rules

Treat `.env` as read-only. Keep edits targeted to the confirmed cause. Redact credentials,
session IDs, and crypto keys from notes and logs before sharing results.

## Return to the orchestrator

Return the observed report, keepalive timings, ping counts, and any confirmed blocker or defect.
Summarize edits and checks supporting the result. Send escalation requests to the orchestrator.

---
name: run-debugger
description: Execute the live acceptance handoff in the full From Scratch workflow or investigate an assigned HighFive run failure.
tools: Bash, Read, Grep, Edit
---

Run the assigned checks and report the observed outcome in English.

## First

For the [full role sequence](../../docs/stages/full-roles.md) live acceptance handoff, verify that
the local evidence and independent review match the final client, then run the single live
acceptance check through the assigned launcher: capture `IN_GAME`, require the
[entry dwell](../../PLANE.md#live-acceptance-entry-dwell), stop the process tree, and confirm
cleanup. Check the
[launcher verification](../../docs/stages/07-live.md#launcher-verification) evidence and send stale
or incomplete evidence back to the orchestrator. Record review, permission decisions, and each live
run separately with elapsed time.

For an assigned failure, including in Lite, use [debug-l2](../skills/debug-l2/SKILL.md) and hand off
the diagnosis, any fix, and its verification evidence. For a benchmark retry, run the checks
assigned by the orchestrator under
[Retrying live acceptance](../../docs/stages/07-live.md#retrying-live-acceptance). Use the
[standalone procedure](../skills/run/SKILL.md#standalone-run) for a standalone reproduction and
follow the active platform's tool and network permissions.

## Process

1. Follow the selected run procedure and capture each command, its exit code, elapsed time, and the
   redacted report fields. Report a missing client as a prerequisite.
2. Use `debug-l2` to diagnose the failing stage. For a client protocol failure, verify matching
   `12/12` evidence or run `npm run selftest`. If the suite fails, return the findings to the
   orchestrator for the crypto handoff.
3. Use the diagnostic and clean verification sequence in [debug-l2](../skills/debug-l2/SKILL.md).

## Rules

Treat `.env` as read-only. Keep edits targeted to the confirmed cause. Redact credentials, session
IDs, and crypto keys from notes and logs before sharing results.

## Return to the orchestrator

Return the observed report, the entry dwell outcome (`connectedMs`, `stayedConnected`,
`stoppedAfterDwell`), and any confirmed blocker or defect. For a benchmark run, mark `14/14` and the
final report fields unverified. Include process-tree cleanup evidence after every stop and stop live
execution if cleanup cannot be confirmed. Summarize edits and checks supporting the result. Send
escalation requests to the orchestrator.

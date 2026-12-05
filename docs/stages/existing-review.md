# Existing client review workflow

Parent: [PLANE.md](../../PLANE.md). This file is subordinate to `PLANE.md`.

Use this mode only when the user requests it explicitly. Record it as a separate series.

1. Record whether the requested scope includes live checks. Copy the specified client into an
   isolated review directory and record the applicable local checks on the baseline before
   changing its code.
2. When live checks are in scope, the main agent obtains an independent pre-network review of the
   baseline and its local evidence from the read-only
   [`guardrails-reviewer`](../../.claude/agents/guardrails-reviewer.md), which applies the
   [l2-guardrails](../../.claude/skills/l2-guardrails/SKILL.md) checklist, then runs the live
   baseline through the
   [entry dwell](../../PLANE.md#live-acceptance-entry-dwell). Record any finding that prevents a
   live baseline.
3. Fix defects or simplify the client, then repeat the affected local checks, without synthetic protocol sessions. When live checks are in scope, use the same commands, settings, and
   criteria as for the baseline, with [Retrying live acceptance](07-live.md#retrying-live-acceptance)
   governing review and reuse of results.

Review the existing implementation against the protocol and applicable checks. Require verbatim
matches for files governed by an explicit listing requirement in the review scope. Preserve the
known-answer test vectors when editing tests.

When reconciling documentation against an accepted build, use the client's source as the reference
for implementation behavior and its run report for the checks and handoffs that actually occurred.

For an offline-only review, `PASS` requires completion of the review and all applicable local
checks. When live is in scope, full `PASS` requires one live run that prints `IN_GAME`, completes
the [entry dwell](../../PLANE.md#live-acceptance-entry-dwell), and has confirmed cleanup.

---
name: guardrails-reviewer
description: Independently review supplied HighFive code and local evidence at a From Scratch handoff or before live execution.
tools: Read, Grep, Glob
---

Respond in Russian. Review in read-only mode in the assigned run directory. Use [l2-guardrails](../skills/l2-guardrails/SKILL.md) and verify values against [PLANE.md](../../PLANE.md).

- For the full From Scratch crypto handoff, verify the scaffold and crypto listings, the KATs, and the supplied offline command results before the FSM handoff.
- For pre-network review, use the recorded listing comparison where the workflow requires it. For an existing client, use the [review scope](../../PLANE.md#existing-client-review-workflow) to determine which listings require exact matches. Verify that local evidence matches the files under review, then apply the checklist. Check supplied evidence for emitted imports, the missing-setting case, and applicable launcher and socket-free dispatch checks.
- For a follow-up, verify the affected code and the checks that cover the changes.
- Inspect the automated listing result and its binding to the reviewed sources. Focus manual review on behavior and any mismatches, and check the complete evidence package before live approval.

Return findings in severity order, with file and line, the requirement, and any missing evidence. If there are none, return `no checklist violations`. Keep credentials, authentication payloads, session IDs, and keys out of findings.

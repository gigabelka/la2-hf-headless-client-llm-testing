# Stage 06 — One independent pre-network review

Parent: [PLANE.md](../../PLANE.md). This file is subordinate to `PLANE.md`.

In Lite the main agent delegates **one** independent read-only review to
[`guardrails-reviewer`](../../.claude/agents/guardrails-reviewer.md) or to a general-purpose
subagent with the same assignment. Do not launch `crypto-porter`, `fsm-builder`, or `run-debugger`
in Lite.

## Input package

Give the reviewer the run directory, the relevant specification sections, and one complete
evidence package:

- `evidence/local.json` (fingerprint, checks, tools hash, cache policy);
- the listing comparison result;
- the exact commands, exit codes, and output for local checks;
- the client source under review.

The reviewer checks that the evidence fingerprint matches the files under review, inspects the
automated listing result and its binding, applies the [l2-guardrails checklist](../../.claude/skills/l2-guardrails/SKILL.md),
and focuses manual review on behavior and mismatches.

The reviewer must not require `14/14`, keepalive, or socket-free branch evidence: those are
unobserved in a benchmark run and are reported unverified. Require only `12/12`, the
static/compile checks, the non-networked missing-setting case, and code inspection.

## Verdict

- Return findings in severity order with file and line, the requirement, and any missing evidence,
  or `no checklist violations`.
- Persist the verdict verbatim in schema-2 `evidence/review.json`, including the matching
  fingerprint (`sources`, `manifest`, `dist`), `toolsRevision`, and `toolsHash`. Do not read `.env`.
- Resolve findings, repeat permitted local checks, and obtain a new verdict bound to the new fingerprint.
- `launcher gate` refuses a review whose fingerprint or tools identity does not match local results
  and the current run. An accepted review uses the verdict `no checklist violations` with empty
  `findings`.

If independent review is unavailable, report full acceptance as `BLOCKED`. Do not open sockets
without a matching review. Continue to [live](07-live.md).

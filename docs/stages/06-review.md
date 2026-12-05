# Stage 06 — Independent pre-network review

Parent: [PLAN.md](../../PLAN.md). This file is subordinate to `PLAN.md`.

In Lite, delegate to one independent, read-only [`guardrails-reviewer`](../../.claude/agents/guardrails-reviewer.md)
or a general-purpose subagent with the same assignment. A repeat round is not a new role.
[Full](full-roles.md) retains its separate crypto handoff; [Existing client review](existing-review.md)
retains its own scope and listing requirements.

## Handoff

For `tool-policy: fixed`, the orchestrator runs `node .benchmark-tools/launcher.cjs fingerprint <run>`
and checks its `sources`, `manifest`, `dist`, `toolsRevision`, and `toolsHash` against
`evidence/local.json`. If they disagree, refresh local acceptance before dispatch. For `generated`,
use the assigned tool's evidence binding and the [generated-tool contract](01-tools.md#generated-tools-control).
Then send the reviewer:

```text
Run: <absolute path>; mode: <mode>; tool policy: <policy>
Local evidence: <path to evidence/local.json>; current client/tool identity: <values>
Local summary: <check → exit code → result, including 12/12 and listing result where required>
Manual scope: <client paths and applicable l2-guardrails sections>
Repeat only: <previous review, baseline identity, full diff, affected checklist items>
```

Keep exact commands and full output in the evidence; don't paste the logs, sources, or entire
specification into the assignment. Never include `.env` or secrets.

Start the [review round timer](00-run-scope.md#timing) just before dispatch and stop the
interval when the verdict returns. Record the handoff separately. If the runtime does not
expose reviewer input/output usage, mark each missing count `unavailable` with the reason.

After dispatch, wait for the verdict in the same turn: block or poll on the reviewer until it
returns. Do not end the turn, hand control back, or post a progress summary while the review is
running; a background reviewer may be stopped when the turn ends. If the reviewer is stopped or
returns no verdict, dispatch a fresh first-round review; if no reviewer is available, apply the
`BLOCKED` rule under [Verdict](#verdict).

## Review

Compare the supplied identity with the original local evidence and check that all required
results are present. Use the saved listing, crypto, build, and import-check results; do not
re-extract the listings, reread their fenced bodies under `fixed`, or rerun fresh checks.
Open detailed output if evidence is missing, stale, or contradictory.

Read only what the checklist needs, in one batch:

- the four authored files and the saved evidence;
- [module contracts](../spec/contracts.md), [packet pipeline](../spec/pipeline.md),
  [timeouts](../spec/timeouts.md), [login protocol](../spec/protocol-login.md), and
  [game protocol](../spec/protocol-game.md);
- the [opcode map](../spec/opcodes.md) prose (L1-56) for both direction maps;
- the [stage 04 invariants](04-fsm.md#invariants) and the two `listings.md` prose ranges named
  in its [reading list](04-fsm.md#read);
- the extracted `src/types.ts`, `src/debug/DebugTools.ts`, `src/net/PacketReader.ts`,
  `src/net/PacketWriter.ts`, and `src/net/Connection.ts` when a check needs their API.

Do not read `PLAN.md`, the other stage files, fenced listing bodies, or crypto module bodies:
the checklist, the module contracts, and the saved `12/12` cover them.

On the first round, apply all applicable [l2-guardrails](../../.claude/skills/l2-guardrails/SKILL.md).
Focus manual inspection on behavior not proven by local checks: framing and decryption,
login/game transitions and edge branches, timers/cleanup, reporting, and secret handling.
Explicitly verify every
[stage 04 invariant](04-fsm.md#invariants), including the unknown budget (including non-ping
`0xFE`), `statePath` and watchdog notes, ordered PASS artifacts, block alignment in all login
states, and the remaining-byte check before each fixed-width read or skip.
Trace packet dispatch and each FSM timer callback (including the GameGuard timeout) to verify
that any thrown exception reaches the same single-settlement failure and cleanup path. Explicit
checks for expected errors alone do not satisfy this requirement.

For `fixed`, inspect the startup path to confirm missing settings are rejected before socket
creation; label the runtime case unverified. For `generated`, check the non-networked
missing-setting execution evidence where required by the tool contract. Benchmark acceptance
requires `12/12` and the [entry dwell](../../PLAN.md#live-acceptance-entry-dwell), not `14/14`;
`14/14` and post-entry report fields are not proven by inspection. Ping handling is exercised live
during the dwell. Do not request synthetic dispatch checks.

## Verdict

The reviewer returns `no checklist violations` with no findings, or a non-pass verdict with
findings in severity order (file and line, violated requirement or missing evidence). The
**orchestrator**, not the reviewer, writes the verdict and findings verbatim to
`evidence/review.json` as UTF-8 **without BOM** (for example with Node `fs.writeFileSync` and
`utf8`, or .NET `UTF8Encoding(false)`). Do not use Windows PowerShell 5.1 `-Encoding utf8`
for this file, because it adds a BOM. If only encoding was wrong, rewrite without changing the
verdict or fingerprint and repeat the gate. Successful fixed-tool schema-2 example:

```json
{
  "schema": 2,
  "reviewer": "guardrails-reviewer",
  "toolsRevision": "<from local evidence>",
  "toolsHash": "<from local evidence>",
  "fingerprint": {
    "sources": "<sources digest>",
    "manifest": "<manifest digest>",
    "dist": "<dist digest>"
  },
  "verdict": "no checklist violations",
  "findings": []
}
```

A non-pass review must not use the success verdict. `launcher gate` checks the current files,
local `PASS`, matching fingerprint and tool identity, and the exact success verdict with empty
`findings`. It does not replace independent review. If independent review is unavailable,
report full acceptance as `BLOCKED`; do not open sockets without a matching review.

## Repeat review

After changing the client, refresh applicable local evidence and obtain a fresh verdict bound to
the new fingerprint. When possible, continue with the same reviewer. Provide the previous review
and complete diff against its verified baseline, including additions and deletions. The run
may be outside Git or ignored; do not assume `git diff` includes its files. Review the changes,
affected checklist items, and fresh evidence, then return a verdict for the entire new identity.
If the prior reviewer or reliable baseline/diff is unavailable, or the impact cannot be bounded,
perform a full independent review. Continue to [live acceptance](07-live.md) only after clearance.

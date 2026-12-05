# Full From Scratch role sequence

Parent: [PLANE.md](../../PLANE.md). This file applies to the self-contained and short-reference
From Scratch prompts, not to Lite.

The orchestrator launches each required role through the platform's subagent mechanism and waits
for its handoff. Each named role is defined under `.claude/agents/`; use general-purpose subagents
for unavailable named roles, with that role definition as the assignment. Give each role the
absolute plan path and revision, relevant section names, absolute run directory, allowed files,
and Git and secret-handling restrictions. Hand off the checker command, exit code, timing, concise
evidence, and file paths for findings.

Use launch options that preserve the Git index, branches, and working tree. If the platform cannot
launch subagents, report full acceptance as `BLOCKED` and list completed local checks.

| Order | Owner | Assignment and handoff criteria |
| --- | --- | --- |
| 1 | Orchestrator | Set up and verify the [selected tool policy](01-tools.md). Create the manifest, `tsconfig.json`, `.env.example`, `src/config.ts`, and the exact scaffold listings. Hand off the lockfile, comparison from the selected checker, and passing typecheck covering the authored config. |
| 2 | [`crypto-porter`](../../.claude/agents/crypto-porter.md) | Copy the six crypto modules, `crypto/selfTests.ts`, and `src/selftest.ts`; reach `12/12` without sockets, then pass typecheck. |
| 3 | [`guardrails-reviewer`](../../.claude/agents/guardrails-reviewer.md) | Verify the scaffold and crypto listing evidence from the same checker and the unchanged KAT vectors; return findings read-only. |
| 4 | [`fsm-builder`](../../.claude/agents/fsm-builder.md) | After crypto checks and independent crypto review, copy `net/Connection.ts` and implement the FSMs and entry point; hand off passing typecheck and build. |
| 5 | [`guardrails-reviewer`](../../.claude/agents/guardrails-reviewer.md) | Review the complete client and matching local evidence before sockets; check disconnect handling, timer cleanup, reporting, and secret handling; wait for fixes and recheck. |
| 6 | [`run-debugger`](../../.claude/agents/run-debugger.md) | Use the assigned launcher to run the reviewed `dist/index.js` for live acceptance after local evidence and review match the final client. On failure, coordinate the fix and required re-review with the orchestrator before retrying. |

Run stages that edit files sequentially. The debugger and orchestrator use the test account for
only one live client at a time. The orchestrator records which role ran, what it delivered, and how
the result was verified.

After the FSM handoff, the orchestrator completes [Stage 05](05-local-acceptance.md) for the
selected tool policy and supplies the full local evidence for independent review. A passing build
alone is not enough: include the AST import check, final `17/17` comparison, and current fingerprint.
The reviewer checks that the results cover the current code. The debugger verifies that the review and local results match the final
client, then runs live acceptance. Follow [Retrying live acceptance](07-live.md#retrying-live-acceptance)
for follow-up runs.

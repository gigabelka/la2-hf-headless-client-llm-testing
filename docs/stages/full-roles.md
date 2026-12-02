# Full From Scratch role sequence

Parent: [PLANE.md](../../PLANE.md). This file applies to the self-contained and short-reference
From Scratch prompts, not to Lite.

The orchestrator launches each required role through the platform's subagent mechanism and waits
for its handoff. Use general-purpose subagents for unavailable named roles. Give each role the
absolute plan path and revision, relevant section names, absolute run directory, allowed files,
and Git and secret-handling restrictions. Hand off the checker command, exit code, timing, concise
evidence, and file paths for findings.

Use launch options that preserve the Git index, branches, and working tree. If the platform cannot
launch subagents, report full acceptance as `BLOCKED` and list completed local checks.

| Order | Owner | Assignment and handoff criteria |
| --- | --- | --- |
| 1 | Orchestrator | Create the manifest, `tsconfig.json`, `.env.example`, `src/config.ts`, and the exact scaffold listings. Hand off the lockfile, listing comparison, and passing typecheck. |
| 2 | `crypto-porter` | Copy the six crypto modules, `crypto/selfTests.ts`, and `src/selftest.ts`; reach `12/12` without sockets, then pass typecheck. |
| 3 | `guardrails-reviewer` | Verify the scaffold and crypto listings and unchanged KAT vectors; return findings read-only. |
| 4 | `fsm-builder` | After crypto checks and independent crypto review, copy `net/Connection.ts` and implement the FSMs and entry point; hand off passing typecheck and build. |
| 5 | `guardrails-reviewer` | Review the complete client and matching local evidence before sockets; check disconnect handling, timer cleanup, reporting, and secret handling; wait for fixes and recheck. |
| 6 | `run-debugger` | Use the assigned launcher to run the reviewed `dist/index.js` for live acceptance after local evidence and review match the final client. On failure, coordinate the fix and required re-review with the orchestrator before retrying. |

Run stages that edit files sequentially. The debugger and orchestrator use the test account for
only one live client at a time. The orchestrator records which role ran, what it delivered, and how
the result was verified.

After the FSM handoff, the orchestrator runs the permitted local checks without synthetic protocol
sessions, then supplies the results for independent review. The reviewer checks that the results
cover the current code. The debugger verifies that the review and local results match the final
client, then runs live acceptance. Follow [Retrying live acceptance](07-live.md#retrying-live-acceptance)
for follow-up runs.

---
name: debug-l2
description: Diagnose HighFive client build, launcher, or protocol failures. Use when installation or acceptance fails, the client disconnects, packets look scrambled, or IN_GAME never prints.
argument-hint: "What symptom are you seeing?"
---

Diagnose the symptom in `$ARGUMENTS`. If empty, use the failed command, its output, and the last
`=== REPORT ===` block (`notes:`, `state-path:`) when present. State the observed symptom.
Use [Troubleshooting](../../../docs/spec/troubleshooting.md) to map the symptom to a hypothesis and
verify it against the specification.

Route installation errors to [dependency installation](../../../docs/stages/00-run-scope.md#dependency-installation).
For launcher failures involving process detection, timeout cleanup, or report parsing, reproduce
the failure with the corresponding [launcher verification](../../../docs/stages/07-live.md#launcher-verification)
check. For a client protocol failure, use the sequence below.

## Process

### 1. Build a tight feedback loop first

A **tight** loop goes red on _this_ bug and runs in milliseconds. The tightest one here is the
crypto round-trip — it needs no socket, so it isolates the crypto from every network cause before
you touch either:

- `blowfishDecrypt(blowfishEncrypt(x, k), k).equals(x)`
- `receiver.decrypt(sender.encrypt(x)).equals(x)` after initializing two `GameCrypt` instances,
  `sender` and `receiver`, with the same 8-byte key and `enable = true`.

Use matching `12/12` evidence or run the crypto gate with **`npm run selftest`**, including the
KATs. A round-trip stays green under any symmetric transcription error, so a green round-trip next
to a red KAT still needs investigation. Compare the code and test inputs with the listings and
preserve the expected hex. Proceed to network diagnosis after all 12 checks pass.

For a fixed-tool run, do not use synthetic dispatch, a socket shim, or simulated frames. Reproduce
protocol failures only against the configured live server, and report any branch the server did
not exercise as unverified.

### 2. Instrument the failing transition

Start with state, decoded opcode, and body length. If field bytes are needed, log only explicitly
selected non-sensitive fields and compare them to the protocol reference. Compare observed packet
layouts with the protocol reference; do not manufacture synthetic frames for dispatch. Keep
credentials, authentication payloads, session IDs, and crypto keys out of diagnostics and reports.

If a live attempt stalls at `WAIT_INIT`, inspect the real captured bytes and the unchanged Init KAT
in `src/crypto/selfTests.ts`. Do not build or run a synthetic Init fixture.

### 3. Re-run

Remove temporary instrumentation before verifying the fix. For a benchmark, report the confirmed
cause, changed files, and verification evidence to the orchestrator for
[Retrying live acceptance](../../../docs/stages/07-live.md#retrying-live-acceptance). A retry is
allowed when the prior attempt ended before `IN_GAME` or before the entry dwell completed; an
attempt that completed the dwell is accepted. For a standalone
reproduction, run the applicable KAT/static checks before using the
[standalone run procedure](../run/SKILL.md#standalone-run) to verify a live fix. Verify protocol
behavior only on the live server.

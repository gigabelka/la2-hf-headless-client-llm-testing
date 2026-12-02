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

Use matching `12/12` evidence or run the no-socket suite with **`npm run selftest`**, including the
KATs. A round-trip stays green under any symmetric transcription error, so a green round-trip next
to a red KAT still needs investigation. Compare the code and test inputs with the listings and
preserve the expected hex. Proceed to network diagnosis after all 12 checks pass.

For a fixed-tool run, reproduce dispatch failures with
`node .benchmark-tools/dispatch.mjs <run> login|game` before changing the client. It uses an
in-memory socket and the same synthetic branches as local acceptance.

### 2. Instrument the failing transition

Start with state, decoded opcode, and body length. If field bytes are needed, log only explicitly
selected non-sensitive fields and compare them to the protocol reference. Inspect full packet
layouts with synthetic inputs. Keep credentials, authentication payloads, session IDs, and crypto
keys out of diagnostics and reports.

If a socket-free login test stalls at `WAIT_INIT`, verify the
[synthetic Init fixture](../../../docs/spec/fixtures.md) before changing the client.

### 3. Re-run

Remove temporary instrumentation before verifying the fix. For a benchmark, report the confirmed
cause, changed files, and verification evidence to the orchestrator for
[Retrying live checks](../../../docs/stages/07-live.md#retrying-live-checks). For a standalone
reproduction, run the applicable socket-free branch checks before using the
[standalone run procedure](../run/SKILL.md#standalone-run) to verify a live fix.

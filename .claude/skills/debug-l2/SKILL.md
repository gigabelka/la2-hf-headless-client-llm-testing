---
name: debug-l2
description: Diagnose a failing run of the headless L2 client by mapping the symptom to PLANE.md's TROUBLESHOOTING table, verifying crypto in isolation first. Use when the run reports FAIL, the client disconnects, packets look scrambled, or IN_GAME never prints.
argument-hint: "What symptom are you seeing?"
---

Diagnose the symptom in `$ARGUMENTS`. If empty, use the last `=== REPORT ===` block
(`notes:`, `state-path:`) and preceding output. State the observed symptom.
Use [Troubleshooting](../../../PLANE.md#troubleshooting-common-failure-modes) to map the symptom to a hypothesis and verify it against the specification.

## Process

### 1. Build a tight feedback loop first
A **tight** loop goes red on _this_ bug and runs in milliseconds. The tightest one here is the crypto
round-trip — it needs no socket, so it isolates the crypto from every network cause before you touch either:
- `blowfishDecrypt(blowfishEncrypt(x, k), k).equals(x)`
- `receiver.decrypt(sender.encrypt(x)).equals(x)` after initializing two `GameCrypt` instances,
  `sender` and `receiver`, with the same 8-byte key and `enable = true`.

Use matching `12/12` evidence or run the no-socket suite with **`npm run selftest`**, including the KATs.
A round-trip stays green under any symmetric transcription error, so a green round-trip next to a red
KAT still needs investigation. Compare the code and test inputs with the listings and preserve the
expected hex. Proceed to network diagnosis after all 12 checks pass.

### 2. Instrument the failing transition
Start with state, decoded opcode, and body length. If field bytes are needed, log only explicitly
selected non-sensitive fields and compare them to the protocol reference. Inspect full packet
layouts with synthetic inputs. Keep credentials, authentication payloads, session IDs, and
crypto keys out of diagnostics and reports.

### 3. Re-run
Remove temporary instrumentation before verifying the fix. For a benchmark, report the confirmed
cause, changed files, and verification evidence to the orchestrator for
[Retrying live checks](../../../PLANE.md#retrying-live-checks). For a standalone reproduction, run the
applicable [socket-free branch checks](../../../PLANE.md#keep-the-implementation-small) before using
the [standalone run procedure](../run/SKILL.md#standalone-run) to verify a live fix.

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
- `gameCrypt.decrypt(gameCrypt.encrypt(x)).equals(x)` (two instances, same 8-byte key, `enabled=true`)

Run the full suite in isolation with **`npm run selftest`** (`src/selftest.ts`) — no socket is
opened, unlike `npm run dev`. It also carries the **KATs** (known-answer vectors).
A round-trip stays green under any symmetric transcription error, so a green round-trip next to a red
KAT still needs investigation. Compare the code and test inputs with the listings and preserve the
expected hex. Proceed to network diagnosis after all 12 checks pass.

### 2. Instrument the failing transition
Start with state, decoded opcode, and body length. If field bytes are needed, log only explicitly
selected non-sensitive fields and compare them to the protocol reference. Inspect full packet
layouts with synthetic inputs. Keep credentials, authentication payloads, session IDs, and
crypto keys out of diagnostics and reports. Remove temporary instrumentation after verification.

### 3. Re-run
After the fix, repeat the check that failed. For a benchmark, coordinate any required review
before retrying and follow the plan's acceptance criteria.

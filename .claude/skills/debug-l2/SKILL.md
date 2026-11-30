---
name: debug-l2
description: Diagnose a failing run of the headless L2 client by mapping the symptom to PLANE.md's TROUBLESHOOTING table, verifying crypto in isolation first. Use when the run reports FAIL, the client disconnects, packets look scrambled, or IN_GAME never prints.
argument-hint: "What symptom are you seeing?"
---

Diagnose the symptom in `$ARGUMENTS`. If empty, use the last `=== REPORT ===` block
(`notes:`, `state-path:`) and preceding output. State the observed symptom.
Use the troubleshooting section of [PLANE.md](../../../PLANE.md) to verify requirements.
Use `l2-guardrails` as a checklist and `build-l2` for build order.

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

### 2. Map the symptom → cause → where the fix lives

Use the table to route a symptom to the checklist, then confirm exact values in PLANE.md.

| Symptom | Likely cause | Fix lives in |
| ------- | ------------ | ------------ |
| Blowfish garbage / round-trip fails | crypto not pasted verbatim / `node:crypto` / padding added | guardrails → Login crypto; PLANE.md → LoginCrypt |
| Init won't decode | wrong Init decode path | guardrails → Login crypto (Init) |
| LoginFail right after AuthLogin | RSA setup (modulus / padding / offsets) | guardrails → Login crypto (RSA) |
| Server drops you on login (checksum) | outgoing login packet build order | guardrails → Login crypto (outgoing) |
| Nothing happens on game server | textbook opcodes used | guardrails → Opcodes; PLANE.md → OPCODE MAP |
| AuthRequest rejected | wrong session-key field order | guardrails → Game FSM (AuthRequest) |
| CharacterSelected ignored | missing zero padding | guardrails → Game FSM (CharacterSelected) |
| No UserInfo / silent disconnect | enter-world sequence incomplete | guardrails → Game FSM (enter world) |
| Game packets scrambled | crypt flag ignored / wrong key tail | guardrails → Game crypto |
| Server closes the connection before keepalive ends | a missing or rejected ping reply is one possible cause | Check elapsed time from `IN_GAME`, the final report, and sanitized ping diagnostics. The client closes the connection and reports `PASS` after a successful 60 s keepalive. |
| Server rejects frames | double length prefix | guardrails → Framing |
| Duplicate EnterWorld warning | UserInfo arrived before CharSelected confirm | guardrails → Game FSM (skipped CharSelected) |
| Run hangs / never settles | run promise left pending on close | guardrails → Game FSM (server close) |
| Run stalls in one state until the watchdog | an unbounded wait, or silence mistaken for a packet (GGAuth) | guardrails → Timeouts |
| Opcode looks wrong, every field shifted by 2 | frame parsed instead of the body | guardrails → Packet pipeline |
| Game stream decodes, then turns to noise | an ignored packet was dropped before decryption | guardrails → Packet pipeline |
| A KAT is red but its round-trip is green | implementation or input differs from the reference | PLANE.md → REUSABLE CODE |
| `npm run dev` dies before any output | module format (`type`, missing `.ts` in an import) | guardrails → TypeScript / build |
| `IN_GAME` printed but report says FAIL | disconnect during keepalive, another runtime error, or informational text passed as `notes` | PLANE.md → TIMEOUTS & LIVENESS / DebugTools |

### 3. Instrument the failing transition
Start with state, decoded opcode, and body length. If field bytes are needed, log only explicitly
selected non-sensitive fields and compare them to the protocol reference. Inspect full packet
layouts with synthetic inputs. Keep credentials, authentication payloads, session IDs, and
crypto keys out of diagnostics and reports. Remove temporary instrumentation after verification.

### 4. Re-run
After the fix, repeat the check that failed. For a benchmark, coordinate any required review
before retrying and follow the plan's acceptance criteria.

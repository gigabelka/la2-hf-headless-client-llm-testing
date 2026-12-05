---
name: l2-guardrails
description: Check the HighFive client's framing, crypto, state transitions, timeouts, and build before live execution or after protocol edits.
---

Verify exact values and edge cases in [PLANE.md](../../../PLANE.md) and the
[specification](../../../docs/spec/). Report each violation with the code location and the
applicable requirement.

Review evidence for the current client fingerprint before live acceptance. For benchmark
handoff and policy-specific evidence, follow [Stage 06](../../../docs/stages/06-review.md).

- Apply the listing requirements for the selected workflow; normalize only line endings for
  exact matches. For fixed benchmark review, use the saved listing comparison and successful
  `12/12` result (including KATs). Otherwise, verify the [known-answer vectors](../../../docs/spec/listings.md)
  and applicable standalone crypto evidence. Code-inspect both runtime assertions; the pre-network
  reviewer cannot observe runtime behavior. Benchmark acceptance requires the
  [live entry dwell](../../../PLANE.md#live-acceptance-entry-dwell), and `14/14` plus post-entry
  report fields remain unverified by inspection.
- [Framing and pipeline](../../../docs/spec/pipeline.md) apply one length prefix and decrypt each
  encrypted body once before opcode dispatch, including packets later ignored. Process
  pre-initialization game traffic as plaintext. Check [opcodes](../../../docs/spec/opcodes.md)
  against both direction maps. Each login body is a multiple of 8 in every login state after the
  frame prefix is removed and before decryption.
- Before every fixed-width read or skip, the code checks the remaining byte count, including
  primitive reads such as `readUInt8` and `readInt32LE`: the opcode, fixed headers and fields of
  handled packets, both ping formats, and each 21-byte ServerList record. A caught out-of-bounds
  exception does not replace these checks.
- [Login](../../../docs/spec/protocol-login.md) uses the correct Init and AuthLogin pipeline and
  treats the `Init` revision as informational, never comparing it with game `L2_PROTOCOL`, and
  selects the configured server record with the specified host override and port fallback. Check
  the [common GameGuard transition](../../../docs/spec/timeouts.md) for silence, redispatch, and a
  genuine response of `0`.
- [Game](../../../docs/spec/protocol-game.md) follows the encryption flag, exact key order and
  packet layouts, the early UserInfo branch, and the at-most-once enter-world sequence. Check
  packet budgets and their exemptions.
- [Keepalive](../../../docs/spec/protocol-game.md) uses one reply handler for both ping formats in
  every game state. [Timeouts and liveness](../../../docs/spec/timeouts.md) cover early close,
  watchdog, cleanup, and the [live entry dwell](../../../PLANE.md#live-acceptance-entry-dwell).
  Arm the 15 s timer only in eligible `WAIT_*` states; clear it at entry and never rearm it in
  `IN_GAME`, even on a ping or ignored frame. Each stage settles once. Packet dispatch and every
  FSM timer callback, including the GameGuard timeout, catch thrown exceptions at the outer
  boundary and route them to the same single-settlement failure and cleanup path.
- For changes to ping or GameGuard dispatch, inspect the code against the specification and report
  branches the live server did not exercise as unverified. Do not run socket-free dispatch or
  synthetic Init fixtures.
- [Setup](../../../docs/spec/setup.md) and [contracts](../../../docs/spec/contracts.md) cover
  numeric validation before parsing, native TypeScript and compiled ESM, type-only imports, shared
  types, and module boundaries.
- [Single report](../../../docs/spec/listings.md) records the state path and required fields, with
  sanitized errors and no credentials, session IDs, or keys. Check that the source `.env` stays
  read-only. Verify local evidence against the
  [acceptance criteria](../../../docs/stages/05-local-acceptance.md).
- When reviewing a benchmark launcher, check its
  [verification evidence](../../../docs/stages/07-live.md#launcher-verification) for report
  parsing, entry-line detection, dwell scoring, retry rules, process detection, and timeout cleanup.

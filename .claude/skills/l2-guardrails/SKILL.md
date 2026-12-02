---
name: l2-guardrails
description: Check the HighFive client's framing, crypto, state transitions, timeouts, and build before live execution or after protocol edits.
---

Verify exact values and edge cases in [PLANE.md](../../../PLANE.md) and the
[specification](../../../docs/spec/). Report each violation with the code location and the
applicable requirement.

Review the complete evidence package for the current client fingerprint before live acceptance.

- Apply the listing requirements for the selected workflow and normalize only line endings when
  comparing required exact matches. Verify the [known-answer vectors](../../../docs/spec/listings.md)
  and confirm that the standalone command exits 0 with `12/12` before sockets. Code-inspect both
  runtime assertions; `14/14`, ping replies, and keepalive are standalone-run observations and are
  unverified in a benchmark run.
- [Framing and pipeline](../../../docs/spec/pipeline.md) apply one length prefix and decrypt each
  encrypted body once before opcode dispatch, including packets later ignored. Process
  pre-initialization game traffic as plaintext. Check [opcodes](../../../docs/spec/opcodes.md)
  against both direction maps.
- [Login](../../../docs/spec/protocol-login.md) uses the correct Init and AuthLogin pipeline and
  selects the configured server record with the specified host override and port fallback. Check
  the [common GameGuard transition](../../../docs/spec/timeouts.md) for silence, redispatch, and a
  genuine response of `0`.
- [Game](../../../docs/spec/protocol-game.md) follows the encryption flag, exact key order and
  packet layouts, the early UserInfo branch, and the at-most-once enter-world sequence. Check
  packet budgets and their exemptions.
- [Keepalive](../../../docs/spec/protocol-game.md) uses one reply handler for both ping formats in
  every game state. [Timeouts and liveness](../../../docs/spec/timeouts.md) cover early close,
  watchdog, and cleanup. Each stage settles once.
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
  parsing, process detection, and timeout cleanup.

---
name: l2-guardrails
description: Check the HighFive client's framing, crypto, state transitions, timeouts, and build before live execution or after protocol edits.
---

Verify exact values and edge cases in PLANE.md. Report each violation with the code location and the applicable requirement.

- [Listings and KATs](../../../PLANE.md#reusable-code--copy-verbatim) match after normalizing line endings. The standalone command exits 0 with `12/12` before sockets. Check both runtime assertions contribute to live `14/14`.
- [Framing and pipeline](../../../PLANE.md#packet-pipeline) apply one length prefix and decrypt each encrypted body once before opcode dispatch, including packets later ignored. Process pre-initialization game traffic as plaintext. Check [opcodes](../../../PLANE.md#opcode-map-critical--highfive) against both direction maps.
- [Login](../../../PLANE.md#part-a--login-server) uses the correct Init and AuthLogin pipeline, handles both GGAuth fallback triggers, and selects the configured server record with the specified host override and port fallback.
- [Game](../../../PLANE.md#part-b--game-server-flag-driven-16-byte-shifting-xor) follows the encryption flag, exact key order and packet layouts, the early UserInfo branch, and the at-most-once enter-world sequence. Check packet budgets and their exemptions.
- [Timeouts and liveness](../../../PLANE.md#timeouts--liveness) cover both ping formats in every game state, early close, watchdog and keepalive, and cleanup of sockets, timers and abort listeners. Each stage settles once.
- [Setup](../../../PLANE.md#project-setup) and [contracts](../../../PLANE.md#module-contracts) match native TypeScript and compiled ESM. Check type-only imports, shared types and module boundaries.
- [Single report](../../../PLANE.md#entry-point-indexts) records the state path and required fields, with sanitized errors and no credentials, session IDs, or keys. Check that the source `.env` stays read-only. Verify local evidence against the [acceptance criteria](../../../PLANE.md#acceptance-checks).

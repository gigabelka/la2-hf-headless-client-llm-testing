---
name: l2-guardrails
description: Check the HighFive client's framing, crypto, state transitions, timeouts, and build before live execution or after protocol edits.
---

Verify exact values and edge cases in PLANE.md. Report each violation with the code location and the applicable requirement.

Review the complete evidence package for the current client fingerprint before live acceptance.

- Apply the [listing requirements](../../../PLANE.md#keep-the-implementation-small) for the selected workflow and normalize only line endings when comparing required exact matches. Verify the [known-answer vectors](../../../PLANE.md#reusable-code--copy-verbatim) and confirm that the standalone command exits 0 with `12/12` before sockets. Check both runtime assertions contribute to live `14/14`.
- [Framing and pipeline](../../../PLANE.md#packet-pipeline) apply one length prefix and decrypt each encrypted body once before opcode dispatch, including packets later ignored. Process pre-initialization game traffic as plaintext. Check [opcodes](../../../PLANE.md#opcode-map-critical--highfive) against both direction maps.
- [Login](../../../PLANE.md#part-a--login-server) uses the correct Init and AuthLogin pipeline and selects the configured server record with the specified host override and port fallback. Check the [common GameGuard transition](../../../PLANE.md#timeouts--liveness) for silence, redispatch, and a genuine response of `0`.
- [Game](../../../PLANE.md#part-b--game-server-flag-driven-16-byte-shifting-xor) follows the encryption flag, exact key order and packet layouts, the early UserInfo branch, and the at-most-once enter-world sequence. Check packet budgets and their exemptions.
- [Keepalive](../../../PLANE.md#part-b--game-server-flag-driven-16-byte-shifting-xor) uses one reply handler for both ping formats in every game state. [Timeouts and liveness](../../../PLANE.md#timeouts--liveness) cover early close, watchdog, and cleanup. Each stage settles once.
- For changes to ping or GameGuard dispatch, verify evidence from the [required socket-free branch checks](../../../PLANE.md#keep-the-implementation-small) before clearing the client for live execution. If a check enters through `WAIT_INIT`, verify the [Init fixture evidence](../../../PLANE.md#synthetic-init-fixtures).
- [Setup](../../../PLANE.md#project-setup) and [contracts](../../../PLANE.md#module-contracts) cover numeric validation before parsing, native TypeScript and compiled ESM, type-only imports, shared types, and module boundaries.
- [Single report](../../../PLANE.md#entry-point-indexts) records the state path and required fields, with sanitized errors and no credentials, session IDs, or keys. Check that the source `.env` stays read-only. Verify local evidence against the [acceptance criteria](../../../PLANE.md#acceptance-checks).
- When reviewing a benchmark launcher, check its [verification evidence](../../../PLANE.md#launcher-verification) for report parsing, process detection where applicable, and timeout cleanup.

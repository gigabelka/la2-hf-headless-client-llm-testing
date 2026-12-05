<!-- Retained specification snapshot derived from plan revision 4 (commit 275a53b); amended in plan revision 12. PLANE.md is authoritative on conflicts. -->

# HighFive Client Specification (Retained Snapshot)

This directory is the retained normative client specification: protocol bytes, module interfaces,
listings, and the report format. The snapshot was created at plan revision 4 (source revision
`275a53b`) and is amended in place in the current revision; the current revision is stated in
[PLANE.md](../../PLANE.md). The directory is not regenerated on every plan revision.

**`PLANE.md` is the authoritative source.** `PLANE.md` wins on any disagreement about the workflow,
acceptance, series, or policy; this directory adds the protocol specification to it. If the
protocol text and `PLANE.md` disagree, `PLANE.md` wins.

**Listings are not copied by hand.** The 17 verbatim listings are extracted by the deterministic
extractor `benchmark-tools/listings.cjs` (manifest `benchmark-tools/listings.json`) from the files
in this directory (`docs/spec/setup.md`, `docs/spec/opcodes.md`, `docs/spec/listings.md`). Do not
rewrite or move code from the listings by hand — use the extractor.

## Files

| File | Content |
| --- | --- |
| `setup.md` | Full prompt text: role, hard constraints, project structure, `package.json`, `tsconfig.json`, `.env.example`, requirements for `index.ts`. |
| `opcodes.md` | HighFive opcode map (login and game), `0xD0`/`0xFE` extended opcodes, the verbatim `src/game/Opcodes.ts` listing. |
| `listings.md` | The `REUSABLE CODE — COPY VERBATIM` block: `types.ts`, `PacketReader`, `PacketWriter`, `Connection`, `Blowfish`, `NewCrypt`, `ScrambledRsaKey`, `RsaCrypt`, `LoginCrypt`, `GameCrypt`, `DebugTools`, `selfTests`, `selftest`, report format. |
| `contracts.md` | Module contracts: the exact exported interface of each module and the imports/types rule. |
| `pipeline.md` | The single packet pipeline: receive/send, the per-stage decryption table, invariants (length, offsets, decryption order). |
| `timeouts.md` | Wait budgets and liveness: connect, per-state, `WAIT_GG_AUTH`, watchdog, the 10-second keepalive after `IN_GAME`, stage completion rules. |
| `protocol-login.md` | Login server field by field: FSM, `Init`, `RequestGGAuth`, `GGAuth`, `RequestAuthLogin`, `LoginOk`, `ServerList`, `PlayOk`, carrying the session id into the game. |
| `protocol-game.md` | Game server field by field: FSM, unknown-packet budget, `ProtocolVersion`, `CryptInit`, `AuthRequest`, character selection, enter-world, `UserInfo`, ping/pong. |
| `troubleshooting.md` | Typical failures and their causes: module formats, `tsc`/TS1484, crypto, opcodes, paddings, offsets, timers, reports. |
| `deliverable.md` | Final result of the standalone client: clean `typecheck`, end-to-end `npm run dev`, `IN_GAME`, 10 s keepalive, one report, correct exit code. |

## Acceptance scope

A benchmark run requires holding the connection after `IN_GAME` for the live entry dwell
([PLANE.md](../../PLANE.md#live-acceptance-entry-dwell)). `14/14`, the ping/pong counter, and the
final report of a standalone run are marked `unverified` in a benchmark rather than `failed`; a
missed ping that breaks the session is a `FAIL`. Synthetic fixtures and socket-free dispatch are
not used in this repository.

## Updating the snapshot

After editing text, verify the listings with `node benchmark-tools/listings.cjs verify .`
from the repository root. Keep the `planRevision` field in `listings.json` in sync with `PLANE.md`.
Recalculate `sha256` only when the listings change; bump `toolsRevision` on any tool change and
start a new series. Do not create synthetic Init fixtures or socket-free dispatch.

## Reminders

- The source of truth for the workflow and acceptance is `PLANE.md`; this directory is a retained protocol snapshot.
- Every file starts with the `<!-- Retained specification snapshot ... -->` comment.
- Code listings are extracted with `benchmark-tools/listings.cjs`, not copied by hand.

# Stage 04 — Network layer, FSMs, and entry point

Parent: [PLAN.md](../../PLAN.md). This file is subordinate to `PLAN.md`.

Only four files are authored in this stage:

- `src/login/LoginClient.ts` — `runLogin(cfg, statePath, signal): Promise<LoginResult>`;
- `src/game/GameClient.ts` —
  `runGame(cfg, input, statePath, signal, onInGame): Promise<Artifacts>`;
- `src/index.ts` — `main(): Promise<void>`, invoked at module load, owns the shared
  `statePath: string[]`;
- the already-created `src/config.ts`.

`src/net/Connection.ts` is a verbatim listing. Do not edit any extracted listing.

## Read

Read this list in one batch.

- [Module contracts](../spec/contracts.md) for the exact exported surface.
- [Packet pipeline](../spec/pipeline.md) for framing, one decrypt per body, and send semantics.
- [Timeouts and liveness](../spec/timeouts.md) for budgets, no-progress timers, and cleanup.
- [Login protocol](../spec/protocol-login.md) and [game protocol](../spec/protocol-game.md) for
  field layouts and state transitions.
- In the mixed listings document, read only the [DebugTools prose](../spec/listings.md#L734-L737)
  and the [report and socket-phase prose](../spec/listings.md#L910-L944) for artifact order,
  the 128-byte modulus check, and `14/14`. Under `fixed`, skip fenced code and inspect
  extracted files when code is needed.
- [Opcode map](../spec/opcodes.md) for both direction maps: the prose at L1-56 only.
- When a check needs code, inspect the extracted `src/game/Opcodes.ts`,
  `src/net/PacketReader.ts`, `src/net/PacketWriter.ts`, `src/net/Connection.ts`, and
  `src/debug/DebugTools.ts`. Do not read the crypto module bodies: the module contracts give
  their exported surface and the `12/12` gate proves them.
- [Troubleshooting](../spec/troubleshooting.md) on failure. Do not construct synthetic fixtures or
  dispatch inputs.

## Invariants

- `Connection.send()` prepends the length; never add a second prefix.
- `frame.subarray(2)` before decryption; parse from the start of the decrypted body.
- Decrypt every encrypted body exactly once in arrival order, including ignored packets.
- Use the 15 s no-progress timer only in `WAIT_*` states other than `WAIT_GG_AUTH`. Reset it on
  successfully parsed frames only in eligible states. Clear it on entry and never rearm it
  in `IN_GAME`.
- `WAIT_GG_AUTH` has one transition for a real response, silence, and an unexpected opcode;
  set `ggSkipped`, send response `0`, and redispatch once in `WAIT_LOGIN_OK`.
- Use `import type` for shared types (`verbatimModuleSyntax`, TS1484) and explicit `.ts`
  extensions on relative source imports.
- Print `IN_GAME` exactly once, from the game stage, and clear the 45 s watchdog synchronously.
- Clear per-state timers, the watchdog, and keepalive timers before resolving.
- After `IN_GAME`, keep the timed keepalive armed for the
  [entry dwell](../../PLAN.md#live-acceptance-entry-dwell) and keep answering pings;
  `--stay-online` replaces the deadline with no post-entry timer. Clear stage timers only on final
  exit.
- Guard each state transition with `assertState`. Catch exceptions at the outer boundary of
  packet dispatch and every FSM timer callback, even when expected parse or decrypt failures
  already call the failure handler. Route caught exceptions through the same single-settlement
  failure and cleanup path. A shared wrapper is sufficient; do not duplicate catches in each
  inner handler.
- Check the remaining byte count before reading or skipping fixed-size fields, including
  primitive reads (`readUInt8`, `readUInt16LE`, `readInt32LE`), not just `readBytes()` and `skip()`.
  One check can cover a consecutive block if it includes every byte read or skipped. Include the
  opcode, fixed headers and fields of handled packets, both ping formats, and each 21-byte
  ServerList record. A caught out-of-bounds exception does not replace these checks. Preserve
  the ignore rule below for unexpected packets, including non-ping `0xFE`.
- Follow the single-report and exit ordering in [setup](../spec/setup.md), including the success
  call without a `notes` argument.

- In `WAIT_USER_INFO` and `IN_GAME`, silently drop unexpected packets (including non-ping `0xFE`)
  without spending unknown-opcode budget. Handle known pings separately.
- Initialize the shared `statePath` to `["IDLE"]` and append every state actually entered via the
  guarded transition path. Watchdog `notes` must identify the last entered state.
- On client `PASS`, include the required artifacts in order: `gameHost`, `gamePort`, `serverId`,
  `charCount`, `ggSkipped`, `encryptionFlag`, `pingsAnswered`.
- Check every login body length after removing the frame prefix, before decryption: it must be
  divisible by 8 in all login states, not just `WAIT_INIT`. Include the offending length in `notes`.

## Checks

Pass the same `statePath` array to `runLogin(cfg, statePath, signal)` and
`runGame(cfg, input, statePath, signal, onInGame)`; see [module contracts](../spec/contracts.md).
Run the commands below in order. If typecheck exits nonzero, fix it before starting the build.
Check the native exit code explicitly when chaining commands (for example `$LASTEXITCODE` in
Windows PowerShell 5.1).

```sh
npm run typecheck
npm run build
```

Verify protocol behavior on the configured live server after local acceptance and review. Do not
run socket-free dispatch or other simulated protocol sessions. Record every branch the live server
does not exercise as unverified, never as failed or passed. Continue to
[local acceptance](05-local-acceptance.md).

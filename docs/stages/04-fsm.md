# Stage 04 — Network layer, FSMs, and entry point

Parent: [PLANE.md](../../PLANE.md). This file is subordinate to `PLANE.md`.

Only four files are authored in this stage:

- `src/login/LoginClient.ts` — `runLogin(cfg, statePath, signal): Promise<LoginResult>`;
- `src/game/GameClient.ts` —
  `runGame(cfg, input, statePath, signal, onInGame): Promise<Artifacts>`;
- `src/index.ts` — `main(): Promise<void>`, invoked at module load, owns the shared
  `statePath: string[]`;
- the already-created `src/config.ts`.

`src/net/Connection.ts` is a verbatim listing. Do not edit any extracted listing.

## Read

- [Module contracts](../spec/contracts.md) for the exact exported surface.
- [Packet pipeline](../spec/pipeline.md) for framing, one decrypt per body, and send semantics.
- [Timeouts and liveness](../spec/timeouts.md) for budgets, no-progress timers, and cleanup.
- [Login protocol](../spec/protocol-login.md) and [game protocol](../spec/protocol-game.md) for
  field layouts and state transitions.
- [Opcode map](../spec/opcodes.md) for both direction maps.
- [Troubleshooting](../spec/troubleshooting.md) and [Init fixtures](../spec/fixtures.md) on failure.

## Invariants

- `Connection.send()` prepends the length; never add a second prefix.
- `frame.subarray(2)` before decryption; parse from the start of the decrypted body.
- Decrypt every encrypted body exactly once in arrival order, including ignored packets.
- Per-state 15 s is a no-progress timer, reset on every successfully parsed frame, not a deadline.
- `WAIT_GG_AUTH` has one transition for a real response, silence, and an unexpected opcode;
  set `ggSkipped`, send response `0`, and redispatch once in `WAIT_LOGIN_OK`.
- Use `import type` for shared types (`verbatimModuleSyntax`, TS1484) and explicit `.ts`
  extensions on relative source imports.
- Print `IN_GAME` exactly once, from the game stage, and clear the 45 s watchdog synchronously.
- Clear per-state timers, the watchdog, and keepalive timers before resolving.

## Checks

```sh
npm run typecheck
npm run build
node .benchmark-tools/dispatch.mjs <run> login
node .benchmark-tools/dispatch.mjs <run> game
node .benchmark-tools/dispatch.mjs <run> gg-silence
node .benchmark-tools/dispatch.mjs <run> gg-redispatch
```

For changes to ping or GameGuard dispatch, the socket-free dispatcher must cover both ping formats,
pre-initialization plaintext, `GGAuth` with response `0`, silence, unexpected-opcode redispatch,
early `UserInfo`, and the unknown-packet budget. Continue to [local acceptance](05-local-acceptance.md).

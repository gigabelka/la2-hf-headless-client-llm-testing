---
name: build-l2
description: Build the HighFive client from PLANE.md when asked to generate, scaffold, or benchmark a new client. Run self-tests before implementing the network stages.
---

Follow the [plan](../../../PLANE.md) for benchmark scope, build order, and protocol. Use
`l2-guardrails` as a checklist for implementation and review.

Before scaffolding, create the isolated run directory specified in
[Run scope and inputs](../../../PLANE.md#run-scope-and-inputs). Create files and run commands there.
Follow [Prepare and verify the scaffold](../../../PLANE.md#prepare-and-verify-the-scaffold)
for listing verification, npm cache placement, and installation retries.

## Build order

Each step ends on a checkable criterion. Do not start a step until the previous criterion holds.

### 1. Read the spec

Read PLANE.md sections `PROJECT SETUP`, `REUSABLE CODE — COPY VERBATIM`, `OPCODE MAP`, `MODULE CONTRACTS`,
and the `l2-guardrails` skill. **Done when** you can name the six crypto modules (+ `crypto/selfTests.ts`) and the `src/` layout
(including `src/types.ts`) without re-opening the file.

### 2. Scaffold the project

Create `package.json`, `tsconfig.json`, `.env.example`, the `src/` layout
(`net/ crypto/ login/ game/ debug/`), and these five modules from their PLANE.md listings:

- `src/types.ts` — the only home for shared types;
- `src/game/Opcodes.ts` — the whole HighFive map (`login.in`/`login.out` + `game.in`/`game.out`),
  `ExtendedOpcode`, `ServerExtendedOpcode`;
- `src/net/PacketReader.ts`, `src/net/PacketWriter.ts`;
- `src/debug/DebugTools.ts` — imports only `types.ts`, so it compiles before any crypto exists.

Also write `src/config.ts` here (`loadConfig(): Config` per `MODULE CONTRACTS` — `dotenv`, `parseInt`,
a clear `Error` for missing required settings or invalid settings). The `dev` script is
`node --experimental-strip-types src/index.ts` — **no `ts-node`**; pin dependency versions exact (no `^`).
`package.json` uses `"type": "module"` and every relative source import has a `.ts` extension.
**Done when** `npm install` and `npm run typecheck` both exit 0 on the scaffold.

### 3. Crypto first

Copy **verbatim** from PLANE.md `REUSABLE CODE` into `src/crypto/`: `Blowfish.ts`, `NewCrypt.ts`,
`ScrambledRsaKey.ts`, `RsaCrypt.ts`, `LoginCrypt.ts`, `GameCrypt.ts`, and `selfTests.ts`
(`runLoginCryptoSelfTests`/`runGameCryptoSelfTests`, reporting through `check` from
`debug/DebugTools`, which step 2 already created). Blowfish/NewCrypt/LoginCrypt/GameCrypt are pure TS
(no `node:crypto`); `RsaCrypt` is the one exception (uses `node:crypto` for RSA-1024, NO_PADDING).
Also copy `src/selftest.ts` verbatim (PLANE.md `### src/selftest.ts`) — the
`npm run selftest` entry point that runs both suites with no socket. It is what makes gate 1
checkable before `index.ts` exists.
**Done when** all six modules + `selfTests.ts` + `selftest.ts` compile.

### 4. Gate 1 — crypto green before any socket

This is the **tightest feedback loop** in the build: crypto self-tests run without a network, in milliseconds.
Run them with **`npm run selftest`**, which uses the standalone entry point from step 3.
A green gate prints `self-tests: 12/12`. The live run reaches `14/14` after the two
socket-phase `check(...)` calls.
**Done when** `npm run typecheck` exits 0 and all 12 checks pass. If a KAT fails, compare the code
and inputs with the listings and preserve the expected hex.

### 5. Net layer

Copy `net/Connection.ts` **verbatim** from PLANE.md `REUSABLE CODE` — `Connection.send()` prepends the
2-byte LE length itself, callers never add it. (`PacketReader.ts` / `PacketWriter.ts` already exist from
step 2.) Both FSMs decode and build packets through the single path in PLANE.md `## PACKET PIPELINE`
(strip the 2-byte length → decrypt the body → parse from offset 0; build → encrypt → `send()`).
**Done when** it compiles and framing matches `l2-guardrails` → Framing / Packet pipeline.

### 6. Login FSM

Write `login/LoginClient.ts`: `WAIT_INIT → WAIT_GG_AUTH → WAIT_LOGIN_OK → WAIT_SERVER_LIST → WAIT_PLAY_OK`.
It imports `OPCODES` from `game/Opcodes.ts` (written in step 2 — PLANE.md keeps the *whole* map there,
login opcodes included; this one import is the allowed exception to the `login/` ↔ `game/` separation).
Import `Config` / `LoginResult` from `src/types.ts` — do not redefine them.
Follow `TIMEOUTS & LIVENESS`, including both branches of the `WAIT_GG_AUTH` fallback.
**Done when** it resolves a `LoginResult` carrying `loginOkId1/2`, `playOkId1/2`, `gameHost`, `gamePort`
and `ggSkipped`. Resolve the host override and port fallback per the plan.

### 7. Game FSM → IN_GAME

Write `game/GameClient.ts` (game opcodes are already in `game/Opcodes.ts` from step 2):
`WAIT_CRYPT_INIT → WAIT_CHAR_LIST → WAIT_CHAR_SELECTED → WAIT_USER_INFO → IN_GAME`, including
`RequestKeyMapping` + `EnterWorld` (each sent at most once), ping replies, and the 60s keepalive.
Use the full [`runGame` signature](../../../PLANE.md#module-contracts), including `cfg`,
`input`, the shared `statePath`, the watchdog `signal` and the `onInGame` callback.
Resolve with `Artifacts` and keep the login and game implementations separate.
Every wait is bounded and every exit path settles the promise once (`l2-guardrails` → Timeouts).
**Done when** the enter-world and keepalive rules in `l2-guardrails` → Game FSM / Keepalive are satisfied.

### 8. One linear index.ts

Write `index.ts` as a single straight-line `main()`: config → self-tests → `runLogin` → `runGame` → one final
`report()`. Run both stages from the same entry point and print a single report. The `statePath` array
is owned by `index.ts` and shared into both stages so the report shows one `IDLE → … → IN_GAME` sequence.
`index.ts` owns the watchdog, passes its signal to both stages, and clears it in `onInGame`.
On failure it passes `notes` to `report(...)`.
**Done when** the flow emits one final report and `npm run typecheck` and `npm run build` both pass.

### 9. Gate 2 — accept the benchmark run

Hand off to `run-debugger` for [Acceptance checks](../../../PLANE.md#acceptance-checks).
Use `debug-l2` to diagnose client failures.

## Who owns which step (agent chain)

The steps above are owned by specialized subagents; the **orchestrator** (the main thread) drives the chain
and is the only party that can spawn a subagent — a subagent cannot spawn another, so any "escalate to X"
in an agent's report is a recommendation back to the orchestrator, not a direct call.

| Steps | Owner | Gate after |
| ----- | ----- | ---------- |
| 1–2 (scaffold: config, verbatim non-crypto modules, `npm install`) | **orchestrator** (do this before calling `crypto-porter`) | — |
| 3–4 (crypto + self-tests) | `crypto-porter` | gate 1 green, then `guardrails-reviewer` |
| 5–8 (net + login/game FSM + linear `index.ts`) | `fsm-builder` | then `guardrails-reviewer` |
| 9 (full benchmark acceptance) | `run-debugger` | gate 2 |

So a from-scratch build is: orchestrator scaffolds → `crypto-porter` (gate 1) → `guardrails-reviewer` →
`fsm-builder` → `guardrails-reviewer` → `run-debugger` (gate 2). Re-run `guardrails-reviewer` after any fix
that touches framing, opcodes, crypto, the FSMs, or keepalive.

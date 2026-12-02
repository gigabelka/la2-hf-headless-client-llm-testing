<!-- Retained specification snapshot derived from plan revision 4 (commit 275a53b); amended in plan revision 12. PLANE.md is authoritative on conflicts. -->

# TEST PROMPT — Build a Headless Lineage 2 Auto-Login Client (Node.js 24.15.0 + TypeScript)

> The client automatically connects, authenticates, enters the game world with the selected
> character, and stays connected while answering server pings.
>
> This prompt is deliberately self-contained: every opcode, byte layout, and crypto routine you
> need is included inline. Do **not** invent values — use only what is written here.
>
> **Game-server encryption is flag-driven.** Apply the 16-byte shifting XOR cipher only when
> CryptInit reports a non-zero flag; when the flag is `0`, the stream is plaintext. Honor whatever
> flag the server sends — do not hard-code encryption on or off.
>
> **Verified against implementation.** This prompt has been reconciled with a working TypeScript
> implementation. Code snippets, opcode values, packet layouts, and state-machine behavior reflect what the
> reference source actually does, including edge cases such as skipped `GGAuth`, skipped
> `CharSelected`, server-side extended opcodes (`0xFE`), and the exact `Connection.send()` contract.
>
> **PROMPT VERSION 3.** Version 2 pinned the module format (`"type": "module"` + explicit `.ts`
> extensions in relative imports — version 1 did not run), added `## PACKET PIPELINE` and
> `## TIMEOUTS & LIVENESS`, and replaced the tautological crypto round-trips with known-answer
> vectors. This revision closes the gaps that made an otherwise *correct* implementation fail
> anyway: the `import type` requirement of `verbatimModuleSyntax`, the one allowed
> `login/ → game/Opcodes.ts` import, the `UserInfo`-before-`CharSelected` dead end, a runnable
> crypto gate (`npm run selftest`), the `CryptInit` byte layout, unknown-packet and
> per-state-timer semantics, ping handling in every state, and an optional `L2_GAME_IP` override.
> Clients generated from versions 1 and 2 of this prompt are not directly comparable with version 3.

---

## ROLE & GOAL

You are a senior TypeScript network engineer. Build a small, headless **Lineage 2 game client**
that targets a **HighFive** server (protocol `267`).

The program must, with **no human interaction**:

1. Connect to the **Login Server** over TCP, authenticate with a username/password, pick a game
   server from the server list, and obtain session keys.
2. Connect to the **Game Server** over TCP, authenticate with those session keys, select a
   character by slot index, and **enter the world**.
3. Print `IN_GAME` to the console when the character is in the world.
4. **Keep the connection alive**: when the server sends a ping, reply with a pong. Stay connected.

**Client smoke check:** running `npm run dev` connects end-to-end against a real server, logs
`IN_GAME`, keeps answering pings for at least 10 seconds without crashing, and `npm run typecheck`
reports no type errors.

### Out of scope (do NOT build these)

No REST API, no WebSocket server, no web dashboard, no combat, no movement, no inventory logic,
no database, no dependency-injection framework. Keep it small and single-purpose. One small class
per file is fine. All code comments in English.

---

## HARD CONSTRAINTS (read carefully — most failures come from breaking these)

1. **Node.js 24.15.0** is the benchmark target. See Run scope and inputs for newer Node.js 24 releases. Use **TypeScript** with strict mode enabled.
2. **Packet integer fields are little-endian.** Embedded formats such as RSA DER keep their own encoding.
3. **Packet framing.** The wire frame is `[uint16LE size][body]`. The size field **includes itself**,
   so a 5-byte frame has size `0x0005`. The plaintext body is `[1-byte opcode][payload...]`.
   Decrypt an encrypted body before reading its opcode.
4. **Strings are UTF-16LE, null-terminated** (two `0x00` bytes terminator), unless stated otherwise.
5. **Extended packets:** a client extended packet is `[0xD0][2-byte sub-opcode LE][payload]` — the
   sub-opcode is a `uint16LE`, **not** a byte, however small its value. `RequestKeyMapping` has
   sub-opcode `0x0021` and is still sent as `0xD0 0x0021`; it is the only extended packet this
   client sends. The server sends its own extended packets prefixed with `0xFE`: read the 2-byte
   sub-opcode that follows and dispatch accordingly (`0xFE 0x00D3` = `NetPingRequest`).
6. **Use the opcodes from the OPCODE MAP below — never the "textbook" L2 opcodes.** This server
   uses its own opcode set, confirmed by packet captures.
7. **Login uses crypto; game crypto is flag-driven.** Login Server: Blowfish ECB + RSA + XOR
   checksum (always on). Game Server: after `CryptInit` (`0x2E`), read `encryptionFlag`. If `flag != 0`,
   enable the 16-byte shifting XOR cipher and apply it to every subsequent sent/received body; if
   `flag == 0`, the stream is plaintext. The first game packet (`ProtocolVersion 0x0E`) is always
   sent raw. Honor the flag — never hard-code encryption on or off.
8. Never block the event loop. Use Node's `net` module with proper TCP stream reassembly.
9. **One pipeline, and every wait is bounded.** Turning a received frame into parsed fields and a
   reply into bytes follows the single path in `## PACKET PIPELINE`; no state waits forever
   (`## TIMEOUTS & LIVENESS`). A run that hangs is a bug in the client, not a slow server.

---

## PROJECT SETUP

Create this structure:

```
l2-headless-client/
├── package.json
├── tsconfig.json
├── .env.example
└── src/
    ├── index.ts             # entry point: login, enter world, keepalive — one run
    ├── config.ts            # load + validate .env
    ├── selftest.ts          # `npm run selftest`: the crypto gate alone, no sockets
    ├── types.ts             # shared types/contracts (Config, LoginResult, GameInput, …)
    ├── net/
    │   ├── Connection.ts     # TCP socket + packet reassembly
    │   ├── PacketReader.ts    # binary reader (LE)
    │   └── PacketWriter.ts    # binary writer (LE)
    ├── crypto/
    │   ├── Blowfish.ts       # Blowfish ECB encrypt/decrypt
    │   ├── NewCrypt.ts       # checksum + rolling-XOR helpers
    │   ├── ScrambledRsaKey.ts # unscramble RSA modulus
    │   ├── RsaCrypt.ts       # encrypt credentials
    │   ├── LoginCrypt.ts     # login packet enc/dec orchestration
    │   ├── GameCrypt.ts      # game-server 16-byte shifting XOR (HighFive)
    │   └── selfTests.ts      # crypto round-trips, run before any socket I/O
    ├── debug/
    │   └── DebugTools.ts      # self-debug toolkit: check counters, [STATE] log, final report
    ├── login/
    │   └── LoginClient.ts     # login-server state machine
    └── game/
        ├── GameClient.ts      # game-server state machine
        └── Opcodes.ts        # HighFive opcode map
```

### `package.json`

```json
{
  "name": "l2-headless-client",
  "version": "1.0.0",
  "type": "module",
  "engines": { "node": ">=24.15.0" },
  "scripts": {
    "dev": "node --experimental-strip-types src/index.ts",
    "selftest": "node --experimental-strip-types src/selftest.ts",
    "build": "tsc",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "dotenv": "17.2.1"
  },
  "devDependencies": {
    "typescript": "5.7.3",
    "@types/node": "24.3.0"
  }
}
```

> **Runner: native TypeScript, no `ts-node`.** Node 24 strips types itself — `npm run dev` runs
> `src/index.ts` directly. Because this is plain type-stripping (not a full transform), the code
> **must avoid TS syntax that emits runtime code**: no `enum`, no `namespace`, no
> constructor parameter-properties (`constructor(private x: T)`) — declare fields in the class body
> and assign in the constructor. `Opcodes.ts` is a `const … as const` object, never an `enum`.
> `isolatedModules` checks compatibility with per-file transpilation. Verify native type-stripping
> compatibility separately with the Node runner.
> Dependency versions are **pinned exact** (no `^`) so `tsc` behaves identically across runs.
>
> **Use ESM for this client.** Set `"type": "module"` and write **explicit `.ts` extensions on
> every relative source import** (`import { … } from "./Blowfish.ts"`). Node's ESM resolver requires
> the file extension for these imports. `node:` specifiers keep no extension. `tsc` accepts the `.ts` specifiers
> through `allowImportingTsExtensions` and rewrites them to `.js` in `dist/` through
> `rewriteRelativeImportExtensions`, so `npm run build` emits resolvable JavaScript imports.

### `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022"],
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "types": ["node"],
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "noEmitOnError": true,
    "isolatedModules": true,
    "allowImportingTsExtensions": true,
    "rewriteRelativeImportExtensions": true,
    "verbatimModuleSyntax": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true
  },
  "include": ["src/**/*.ts"]
}
```

> `strict` is on but **`noUncheckedIndexedAccess` is deliberately off**. The verbatim crypto uses
> non-null assertions (`this.S0[i]!`) that are correct as written under this config — do not remove
> them and do not enable `noUncheckedIndexedAccess` (it would force `undefined` handling into every
> reader/writer and add errors). `isolatedModules` + `skipLibCheck` keep the typecheck fast and
> aligned with the native-TS runner.
>
> **`verbatimModuleSyntax` makes type imports mandatory — this is the most common way a first
> `tsc` pass fails.** `src/types.ts` exports *only* types, so a value import of anything from it
> is a hard error: `TS1484: 'Config' is a type and must be imported using a type-only import when
> 'verbatimModuleSyntax' is enabled`. Every module that needs a shared type writes the `type`
> keyword — it is not optional:
>
> ```typescript
> import type { Config, LoginResult, Artifacts } from "../types.ts";  // correct
> import { Config } from "../types.ts";                               // TS1484, build fails
> ```
>
> A module that needs both a value and a type uses two statements:
> `import { OPCODES } from "./Opcodes.ts";` plus
> `import type { GameInput } from "../types.ts";`. This applies to `config.ts`, `index.ts`,
> `login/LoginClient.ts`, `game/GameClient.ts` and `debug/DebugTools.ts` alike.

### `.env.example`

```bash
L2_LOGIN_IP=127.0.0.1     # Login server IP
L2_LOGIN_PORT=2106        # Login server port
L2_GAME_PORT=7777         # Game server port (host comes from the server list)
#L2_GAME_IP=              # OPTIONAL. Set only to override the host from the server list
L2_USERNAME=qwerty          # Account login (max 14 chars)
L2_PASSWORD=qwerty          # Account password (max 16 chars)
L2_SERVER_ID=2            # Server id to pick from the login server list
L2_CHAR_SLOT=0            # Character slot index (0-based)
L2_PROTOCOL=267           # HighFive protocol (this prompt targets 267 only)
```

`config.ts` exports `loadConfig(): Config` (type from `src/types.ts`), loads these via `dotenv.config({ quiet: true })`,
and throws a clear error naming any missing or invalid setting without exposing its value.
Accept only complete decimal digits before calling `parseInt(value, 10)`. Then verify the result
is a safe integer in range. Ports are `1–65535`, server IDs are `0–255`, the character slot is a
nonnegative signed 32-bit integer, and `L2_PROTOCOL` is `267` for game `ProtocolVersion` only.
Do not compare it with the login `Init` revision. Credentials use printable ASCII
and the length limits above. Treat empty or whitespace-only required values as missing. Trim host
values. `L2_GAME_IP` is optional and an empty value after trimming means unset. Use `.env.example`
as the template. For a benchmark run, inject the source repository settings at launch
as described in **Run scope and inputs**. The inline comments above belong to the example file only.

### Entry point (`index.ts`)

There are no build phases and no `PHASE` environment variable. `index.ts` is a single linear
program: running `npm run dev` executes the whole flow in one pass.

1. Load and validate the config.
2. Run the crypto self-tests (`runLoginCryptoSelfTests()` + `runGameCryptoSelfTests()`) once,
   before any socket I/O. A red check — round-trip or KAT — stops the run here.
3. Connect to the login server, authenticate, and obtain the session ids + game server
   host/port.
4. Open a fresh game connection with that session data, select the character, and enter the
   world.
5. Answer server pings for 10 seconds, then close the socket cleanly and exit 0. (The separate
   `--stay-online` mode has no post-entry deadline; see `PLANE.md`.) The `IN_GAME` line is printed
   by the **game stage**, on `UserInfo` (see `### PART B`) — `index.ts` must not print it a second
   time. It marks entry into the world. The final report records the outcome of keepalive.

`index.ts` owns the shared `statePath`, the single `report(...)` call and the watchdog for reaching
`IN_GAME`. If any step fails, including a disconnect before the end of the 10-second keepalive, stop and print the report with `status: FAIL` exactly
once, and exit non-zero. On success call `report(statePath, artifacts)` **without** a `notes`
argument — a non-empty `notes` turns the status into `FAIL`.

Set `process.exitCode` after reporting and let Node exit after stage cleanup so redirected stdout
can flush the full report.

---


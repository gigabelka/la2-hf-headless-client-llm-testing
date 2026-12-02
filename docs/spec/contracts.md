<!-- Retained specification snapshot (plan revision 4, commit 275a53b). PLANE.md is authoritative on conflicts. -->

## MODULE CONTRACTS

The exact exported surface each module must expose. Wire the modules to these signatures so
cross-module calls typecheck on the first `tsc` pass. **Shared types come only from
`src/types.ts`, always through `import type` (see the `verbatimModuleSyntax` note in
`## PROJECT SETUP`); `login/` and `game/` never import from each other — with one exception:
`login/LoginClient.ts` imports `OPCODES` from `game/Opcodes.ts`, because that file holds the
whole opcode map, the login opcodes included.**

| Module | Exports (signature) |
| ------ | ------------------- |
| `types.ts` | `Config`, `LoginResult`, `GameInput`, `Artifacts`, `LoginState`, `GameState`, `AnyState` (see the verbatim listing) |
| `selftest.ts` | no exports — the `npm run selftest` entry point: runs both crypto suites, prints `self-tests: N/M`, exits non-zero on a red check (verbatim) |
| `config.ts` | `loadConfig(): Config` — loads and validates settings per PROJECT SETUP. `L2_GAME_IP` is optional. |
| `crypto/Blowfish.ts` | `blowfishEncrypt(data: Buffer, key: Buffer): Buffer`, `blowfishDecrypt(data: Buffer, key: Buffer): Buffer` |
| `crypto/NewCrypt.ts` | `NewCrypt` object: `appendChecksum(raw: Uint8Array): void`, `decXORPass(raw: Uint8Array, key: number): void` |
| `crypto/ScrambledRsaKey.ts` | `unscrambleModulus(scrambled: Buffer): Buffer` |
| `crypto/RsaCrypt.ts` | `encryptCredentials(login: string, password: string, modulus: Buffer): Buffer` |
| `crypto/LoginCrypt.ts` | `class LoginCrypt` — `setSessionKey(k: Buffer): void`, `decryptInit(body: Buffer): Buffer`, `decrypt(body: Buffer): Buffer`, `encrypt(body: Buffer): Buffer` |
| `crypto/GameCrypt.ts` | `class GameCrypt` — `init(xorKey: Buffer, enable: boolean): void`, `isEnabled(): boolean`, `decrypt(data: Buffer): Buffer`, `encrypt(data: Buffer): Buffer` |
| `crypto/selfTests.ts` | `runLoginCryptoSelfTests(): void`, `runGameCryptoSelfTests(): void` (verbatim) |
| `game/Opcodes.ts` | `OPCODES` (`as const`), `ExtendedOpcode`, `ServerExtendedOpcode` |
| `net/Connection.ts` | `class Connection` (verbatim) — `send(body: Buffer): void` prepends the length itself |
| `net/PacketReader.ts` | `class PacketReader` (verbatim) |
| `net/PacketWriter.ts` | `class PacketWriter` (verbatim) |
| `debug/DebugTools.ts` | `check`, `selfTestCounts`, `logState`, `assertState`, `report`, and the `DebugTools` object (verbatim); imports only `src/types.ts` |
| `login/LoginClient.ts` | `runLogin(cfg: Config, statePath: string[], signal: AbortSignal): Promise<LoginResult>` |
| `game/GameClient.ts` | `runGame(cfg: Config, input: GameInput, statePath: string[], signal: AbortSignal, onInGame: () => void): Promise<Artifacts>` |
| `index.ts` | `main(): Promise<void>` (invoked at module load); owns the shared `statePath: string[]` |

---


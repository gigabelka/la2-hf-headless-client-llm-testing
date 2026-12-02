# Stage 02 — Scaffold and the 17 listings

Parent: [PLANE.md](../../PLANE.md). This file is subordinate to `PLANE.md`.

## Extract and compare

Under `tool-policy: fixed`:

```sh
node .benchmark-tools/launcher.cjs prepare <run> --cache cold-online
node .benchmark-tools/listings.cjs compare <repo-root> <run> --group all
```

Use `--cache seeded-offline` instead only with a prepared seed, per [stage 00](00-run-scope.md#dependency-installation). Record the effective policy from prepare evidence.

`prepare` extracts the scaffold group, starts `npm install`, extracts the crypto and network
groups, compares all 17 files, waits for installation, and runs `npm run typecheck`. Continue when
all 17 listings match and typecheck exits `0`. This early typecheck covers the extracted modules
only, not the authored config, FSMs or entry point. Those are checked after stage 04 and again
at [local acceptance](05-local-acceptance.md).

Under `tool-policy: generated`, run the generated listing tool's extraction and comparison for the
same groups. Share one listing tool across roles.

The 17 listings are:

- scaffold (8): `package.json`, `tsconfig.json`, `.env.example`, `src/types.ts`,
  `src/game/Opcodes.ts`, `src/net/PacketReader.ts`, `src/net/PacketWriter.ts`,
  `src/debug/DebugTools.ts`;
- crypto (8): `src/crypto/Blowfish.ts`, `src/crypto/NewCrypt.ts`,
  `src/crypto/ScrambledRsaKey.ts`, `src/crypto/RsaCrypt.ts`, `src/crypto/LoginCrypt.ts`,
  `src/crypto/GameCrypt.ts`, `src/crypto/selfTests.ts`, `src/selftest.ts`;
- network (1): `src/net/Connection.ts`.

Under `fixed`, read the prose and tables in [setup](../spec/setup.md),
[opcodes](../spec/opcodes.md), and [listings](../spec/listings.md) as needed. For code, inspect
the extracted files, not the fenced listing bodies. Normalize only line endings when comparing.
Never overwrite an existing file.

## Authored scaffold file

Create `src/config.ts` from [PROJECT SETUP](../spec/setup.md). It exports `loadConfig(): Config`,
loads settings with `dotenv`, and throws a clear error naming any missing or invalid setting
without exposing its value. Validate complete decimal digits before `parseInt`, then verify a safe
integer in range: ports `1–65535`, server IDs `0–255`, character slot a nonnegative signed 32-bit
integer, protocol `267`. Credentials use printable ASCII and the stated length limits. Treat empty
or whitespace-only required values as missing. Trim host values. `L2_GAME_IP` is optional; an
empty trimmed value means unset.

## Gate

- `prepare` exits `0`;
- `listings.cjs compare` reports `17/17`;
- `package-lock.json` exists;
- `npm run typecheck` exits `0`.

Continue to [crypto](03-crypto.md).

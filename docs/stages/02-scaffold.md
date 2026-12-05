# Stage 02 — Scaffold and the 17 listings

Parent: [PLAN.md](../../PLAN.md). This file is subordinate to `PLAN.md`.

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

Under `tool-policy: generated`, run the verified Node listing tool's extraction and comparison
for the same groups, and use the [dependency installation procedure](00-run-scope.md#dependency-installation).
Share one listing tool across roles; do not invoke the fixed `prepare` or substitute an ad hoc shell check.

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

Read this stage's inputs in one batch: [setup](../spec/setup.md) at L1-88, L119-160, and
L184-258 (the prose around the `package.json`, `tsconfig.json`, and `.env.example` listings;
`prepare` extracts the fenced bodies), plus the extracted `src/types.ts`, `.env.example`,
`package.json`, and `tsconfig.json`. If the headings have moved, locate the prose with `Grep`
on `^#{1,3} ` headings and fence lines.

## Recovering from a failed fixed prepare

`prepare` may extract files before an install, child-process, or typecheck failure. Extraction
refuses to overwrite existing files, so do not simply rerun it in a partially populated directory.

- Preserve the original directory and record the failing command, exit code if available, and
  sanitized cause. Confirm the previous child processes have exited before any retry. If their
  state is unknown or the required approval was denied, stop and report `BLOCKED`.
- After correcting the cause, use the same directory only if you confirmed that the failed
  command wrote no run artifacts; an empty `evidence/` directory is not a run artifact.
  Otherwise, create a fresh empty run directory and repeat fixed
  tool setup and `prepare` there with any required command approval. Do not delete the failed
  files or use them as client inputs for the new directory.
- Record both attempts, the directory change if any, and the effective cache policy in the
  [run report](08-report.md). Count this as preparation recovery, not a live retry.

## Authored scaffold file

Create `src/config.ts` from [PROJECT SETUP](../spec/setup.md). It exports `loadConfig(): Config`,
loads settings with `dotenv`, and throws a clear error naming any missing or invalid setting
without exposing its value. Validate complete decimal digits before `parseInt`, then verify a safe
integer in range: ports `1–65535`, server IDs `0–255`, character slot a nonnegative signed 32-bit
integer, protocol `267`. Credentials use printable ASCII and the stated length limits. Treat empty
or whitespace-only required values as missing. Trim host values. `L2_GAME_IP` is optional; an
empty trimmed value means unset.

## Gate

- Fixed: `prepare` exits `0` and `listings.cjs compare` reports `17/17`.
- Generated: the verified listing tool reports an exact match for all files extracted so far;
  complete the `17/17` comparison at [local acceptance](05-local-acceptance.md).
- Both: `package-lock.json` exists and typecheck exits `0` for the available scaffold. State
  which files the check covered; Full follows its [role handoff](full-roles.md) for authored config.

Continue to [crypto](03-crypto.md).

# benchmark-tools

Versioned harness for the HighFive benchmark. `PLANE.md` is authoritative; this directory
implements the fixed-tool policy described in [the tools stage](../docs/stages/01-tools.md).

The tools are harness code, not client inputs. Under `tool-policy: fixed`, copy this directory
verbatim to `<run>/.benchmark-tools/`, record `tools-revision` and `tools-hash`, and run
`node .benchmark-tools/launcher.cjs selftest`. Do not edit the copy inside a run. Remove it before
delivery only after `evidence/` and `RUN_REPORT.md` are complete.

## Commands

```sh
node listings.cjs verify <repo-root>
node listings.cjs extract <repo-root> <run-dir> --group scaffold|crypto|network|all
node listings.cjs compare <repo-root> <run-dir> --group scaffold|crypto|network|all
node listings.cjs list <repo-root>
node listings.cjs manifest <repo-root>
node listings.cjs selftest <repo-root>

node launcher.cjs selftest
node launcher.cjs prepare <run-dir> --cache cold-online|seeded-offline
node launcher.cjs local <run-dir>
node launcher.cjs gate <run-dir>
node launcher.cjs live <run-dir> --mode both|dev|start|one [--command dev|start]
node launcher.cjs fingerprint <run-dir>

node import-check.mjs <run-dir>
node dispatch.mjs <run-dir> login|game|game-preinit|game-early|game-budget|all|gg-silence|gg-redispatch|selftest
node tree-fixture.cjs check
node seed-cache.cjs ensure <repo-root>
```

## Contracts

- `listings.cjs` reads the 17 listings from `docs/spec/setup.md`, `docs/spec/opcodes.md`, and
  `docs/spec/listings.md`. It fails on missing or duplicate headings, path escapes, symlinks, and
  overwrites. Comparison normalizes only CRLF to LF. It never prints listing bodies.
- `launcher.cjs` runs one monotonic clock per stage. Live runs use a 120-second external deadline,
  read the source `.env` at each launch, inject only client settings, clear inherited `L2_*`
  values, preserve the absence of `L2_GAME_IP`, parse exactly one `=== REPORT ===`, and write
  redacted evidence. On timeout it kills the process tree and refuses the next launch until cleanup
  is confirmed.
- `import-check.mjs` parses emitted `dist/**/*.js` with the TypeScript compiler API and verifies
  every relative module specifier.
- `dispatch.mjs` runs the compiled client under `net-shim.mjs` with synthetic login/game frames.
  Cover `GGAuth` response `0`, silence, unexpected-opcode redispatch, early `UserInfo`, both ping
  formats, pre-initialization plaintext, and the unknown-packet budget.
- `net-shim.mjs` replaces `node:net` with an in-memory socket and counts real connection attempts.
- `no-socket.mjs` is the loader hook for the missing-setting case.
- `tree-fixture.cjs` proves timeout cleanup on a synthetic process tree.
- `seed-cache.cjs` optionally populates `<repo>/.benchmark-cache/npm`.

## Failure policy

If a fixed-tool selftest fails, do not patch the copy inside the run. Write `FIX_TOOLS.md` with the
command, exit code, and symptom; mark the fixed series `BLOCKED`; fix the repository and bump
`VERSION`. Never mix a repaired tool into an existing series.

# benchmark-tools

Versioned harness for the HighFive benchmark. `PLANE.md` is authoritative; this directory
implements the fixed-tool policy described in [the tools stage](../docs/stages/01-tools.md).

The tools are harness code, not client inputs. Under `tool-policy: fixed`, copy this directory
verbatim to `<run>/.benchmark-tools/`, record `tools-revision` and `tools-hash`, and run
`node .benchmark-tools/launcher.cjs selftest`. Do not edit the copy inside a run. Remove it before
delivery only after `evidence/` and `RUN_REPORT.md` are complete.

The repository follows the server-only protocol verification policy in `PLANE.md`. No tool in this
directory may start a synthetic client, a simulated server, a socket-free dispatch run, or a
process-tree fixture: protocol behavior is verified on the configured live server only.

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
node launcher.cjs live <run-dir> --mode dist
node launcher.cjs live <run-dir> --mode dev
node launcher.cjs live <run-dir> --mode one --command dev
node launcher.cjs fingerprint <run-dir>

node import-check.mjs <run-dir>
node seed-cache.cjs ensure <repo-root>
```

`dist` (the default) runs `dist/index.js` directly with the current Node executable. It is
required for new-client acceptance. The two explicit dev forms run `npm run dev` for compatible
existing-client workflows only. Retries must keep the original launch target.

Live acceptance waits for a complete standalone `IN_GAME` line, keeps the client connected for the
[entry dwell](../PLANE.md#live-acceptance-entry-dwell), then stops or confirms the exit of the
process tree and confirms cleanup. A run that ends before the dwell completes fails; a completed
dwell is final and is not retried. The dwell is measured on a monotonic clock from the observed
line; a clean client-initiated exit is scored with a 250 ms stdout/clock-skew allowance, and a
forced stop happens at 10,250 ms.

No synthetic scenario tool ships with this harness. Versions before `6.0.0` contained a synthetic
dispatch driver, a socket shim, a missing-setting loader hook, and a process-tree fixture; they
were removed because the benchmark verifies protocol behavior only on the configured live server.
A run that contains or invokes such a tool is `BLOCKED`.

## Contracts

- `listings.cjs` reads the 17 listings from `docs/spec/setup.md`, `docs/spec/opcodes.md`, and
  `docs/spec/listings.md`. It fails on missing or duplicate headings, path escapes, symlinks, and
  overwrites. Comparison normalizes only CRLF to LF. It never prints listing bodies.
- `launcher.cjs` runs one monotonic clock per stage. Live runs use a 120-second external deadline,
  read the source `.env` at each launch, inject only client settings, clear inherited `L2_*`
  values, preserve the absence of `L2_GAME_IP`, wait for a complete standalone `IN_GAME` line plus
  the [entry dwell](../PLANE.md#live-acceptance-entry-dwell), then stop the process tree and confirm
  cleanup before writing evidence. An exit before the dwell completes fails the attempt. On timeout
  it kills the process tree and confirms cleanup.
- `prepare`, `local`, `gate`, and `fingerprint` do not access `.env`; `live` reads it only once
  after the gate. Evidence schema 2 binds local/review to the three client digests and the fixed
  tools revision/hash. Live evidence records the accepted identity, a separate settings hash, and
  the dwell fields (`dwellMs`, `connectedMs`, `stayedConnected`, `stoppedAfterDwell`), not the raw
  settings. Retry evidence is appended only within the same settings series.
- `launcher.cjs local` runs `npm ci → typecheck → selftest → build → import-check → listing
  comparison` and writes one `evidence/local.json`. It starts no client process.
- `launcher.cjs selftest` checks in-process functions only: the report parser, entry-line
  detection, pure dwell and live-outcome scoring, retry-history rules, redaction, live mode
  selection, the gate's identity checks, and offline `.env` isolation. It starts no child process,
  so process-tree cleanup and active-client detection are not covered by it.
- `import-check.mjs` parses emitted `dist/**/*.js` with the TypeScript compiler API and verifies
  every relative module specifier.
- `seed-cache.cjs` optionally populates `<repo>/.benchmark-cache/npm`.
- `toolsHash` covers every file under `.benchmark-tools/`, including `VERSION`. The run copy must
  match `<repo>/benchmark-tools/VERSION`; `prepare`, `local`, and `gate` refuse a mismatch.
- `serverSettingsHash` covers `L2_LOGIN_IP`, `L2_LOGIN_PORT`, `L2_GAME_PORT`, `L2_GAME_IP` (literal
  value, empty when unset), `L2_SERVER_ID`, `L2_CHAR_SLOT`, and `L2_PROTOCOL`; credentials are
  excluded.

## Failure policy

If a fixed-tool selftest fails, do not patch the copy inside a run. Write `FIX_TOOLS.md` with the
command, exit code, and symptom; mark the fixed series `BLOCKED`; fix the repository and bump
`VERSION`. Never mix a repaired tool into an existing series.

# Stage 05 — Local acceptance

Parent: [PLANE.md](../../PLANE.md). This file is subordinate to `PLANE.md`.

Local status `PASS` is a prerequisite, not a final verdict. The fingerprinted `dist/index.js` must
still print `IN_GAME` and complete the [entry dwell](../../PLANE.md#live-acceptance-entry-dwell)
during [live acceptance](07-live.md) for a new client.

Complete local acceptance before independent review and before any socket. Run the checks in this
order from the run directory, using the TypeScript compiler installed with the project.

## Fixed tools

```sh
node .benchmark-tools/launcher.cjs local <run>
```

`local` runs `npm ci → typecheck → selftest → build → import-check → listing comparison` and writes
one `evidence/local.json` that binds the results to the client and tools identity. It does not
access `.env`, start a client process, or run a synthetic protocol session. A fixed tool that runs such a scenario is
incompatible with the server-only policy: do not invoke it and mark the series `BLOCKED`.

## Generated tools

Use the verified generated launcher and listing checker from [stage 01](01-tools.md#generated-tools-control).
They must produce equivalent local results in the same order without invoking fixed commands.
Record the separate missing-setting check required by the generated contract: the expected
non-zero exit with a sanitized missing-setting error is a passing negative check, not a build or
live failure. In fixed runs that case is inspected at [review](06-review.md#review), not executed.

## Required checks

| Check | Required evidence |
| --- | --- |
| Install and typecheck | `npm ci` reproduces the installation from the lockfile using the [isolated cache](00-run-scope.md#dependency-installation); `npm run typecheck` exits `0`. |
| Crypto before connecting | `npm run selftest` exits `0` and reports `self-tests: 12/12`, including KATs; no sockets. |
| Build | `npm run build` exits `0` and emits `dist/index.js`; every relative module specifier in emitted JavaScript resolves to an existing `.js` file, inspected as syntax nodes (`import-check.mjs` in fixed, equivalent AST check in generated). |
| Listing comparison | The verified checker (`listings.cjs compare` in fixed) reports `17/17` with no duplicate or missing headings; only CRLF is normalized to LF. |

`12/12` is the only self-test count required before networking. Benchmark acceptance then requires
the [live entry dwell](../../PLANE.md#live-acceptance-entry-dwell); `14/14` and final report
artifacts are not collected and are reported unverified.

## Evidence

`evidence/local.json` must contain the tool policy, tools hash, cache policy, fingerprint, the
check table with commands and exit codes, and `status: PASS` only when every check passed. Keep
the evidence package intact for the reviewer. An `npm notice` or dotenv tip alone is not a failure;
use the exit status and required result markers. Keep diagnostics in the saved output. Do not include `.env` values; the launcher redacts
secret settings.

If a check fails, identify whether the command, tool, environment, or client failed and rerun the
local checks with the applicable tool policy once the cause is resolved. Never patch a copied
fixed tool. Do not proceed to review with stale or incomplete evidence. Continue to [review](06-review.md).

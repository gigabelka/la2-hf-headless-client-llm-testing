# Stage 05 — Local acceptance

Parent: [PLANE.md](../../PLANE.md). This file is subordinate to `PLANE.md`.

Complete local acceptance before independent review and before any socket. Run the checks in this
order from the run directory, using the TypeScript compiler installed with the project.

## Fixed-tool command

```sh
node .benchmark-tools/launcher.cjs local <run>
```

`local` runs `npm ci → typecheck → selftest → build → import-check → dispatch login/game/gg-silence/gg-redispatch → missing-setting`
and writes one `evidence/local.json` that binds the results to the source fingerprint.

## Required checks

| Check | Required evidence |
| --- | --- |
| Install and typecheck | `npm ci` reproduces the installation from the lockfile; `npm run typecheck` exits `0`. |
| Crypto before connecting | `npm run selftest` exits `0` and reports `self-tests: 12/12`, including KATs; no sockets. |
| Build | `npm run build` exits `0` and emits `dist/index.js`; every relative module specifier in emitted JavaScript resolves to an existing `.js` file, inspected as syntax nodes. |
| Local failure case | `npm run dev` with a required setting deliberately absent and without the real `.env`: exactly one `=== REPORT ===`, `status: FAIL`, non-empty `notes` naming the missing setting, nonzero exit, no socket access. |
| Socket-free dispatch | Both ping formats, pre-initialization plaintext, `GGAuth` response `0`, a 3 s silence path, unexpected-opcode redispatch, early `UserInfo`, and the unknown-packet budget. |
| Tools self-test | `launcher.cjs selftest` exits `0`; listings and import checks pass. |
| Listing comparison | `listings.cjs compare` reports `17/17` with no duplicate or missing headings after CRLF normalization. |

## Evidence

`evidence/local.json` must contain the tool policy, tools hash, cache policy, fingerprint, the
check table with commands and exit codes, and `status: PASS` only when every check passed. Keep
the evidence package intact for the reviewer. Do not include `.env` values; the launcher redacts
secret settings.

If a check fails, fix the client or the environment and rerun `launcher local`. Do not proceed to
review with stale evidence. Continue to [review](06-review.md).

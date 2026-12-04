# Stage 01 — Tools and tool policy

Parent: [PLANE.md](../../PLANE.md). This file is subordinate to `PLANE.md`.

## Tool policy and series key

Lite supports two tool policies:

- `fixed` (default): copy [`benchmark-tools/`](../../benchmark-tools/README.md) verbatim to
  `<run>/.benchmark-tools/`, record `tools-revision` and `tools-hash`, and use only commands
  compatible with the server-only policy. `local` runs the
  [local acceptance](05-local-acceptance.md) checks and `launcher.cjs selftest` exercises
  in-process functions; neither starts a client process. A fixed tool that still runs a synthetic
  scenario must not be used; the fixed series is `BLOCKED` until the tools are adapted.
- `generated` (control): author and verify temporary tools from the prompts below inside the run.
  Record `tool-authoring-ms` separately.

Do not edit tools copied into a run. Adapt incompatible tools in the repository, bump `VERSION`,
and start a new series.

## Fixed tool gate

```powershell
Copy-Item -Recurse <repo-root>/benchmark-tools <run>/.benchmark-tools
node <run>/.benchmark-tools/listings.cjs verify <repo-root>
node <run>/.benchmark-tools/launcher.cjs selftest
```

Require both checks to pass before `prepare`. Use this Node listing tool for fixed comparisons;
do not replace it with an ad hoc shell or PowerShell comparison.

If the run directory is outside the repository, pass `--repo <repo-root>` to `launcher.cjs`.
Record `tools-revision` from `VERSION` and `tools-hash` from `launcher.cjs fingerprint <run>`.
The tools are harness code, outside the client fingerprint. Remove them from a clean client
delivery only after `evidence/` and `RUN_REPORT.md` are complete. In a retained run directory for
offline inspection, keep the exact copy and record that choice in the report.

The fixed tools are:

| File | Contract |
| --- | --- |
| `listings.cjs` | `verify`, `extract`, `compare`, `list`, `manifest`, `selftest`. Reads the 17 listings from `docs/spec/setup.md`, `docs/spec/opcodes.md`, and `docs/spec/listings.md`. Fails on duplicate or missing headings, path escapes, symlinks, and overwrites. Normalizes only CRLF to LF. |
| `launcher.cjs` | `selftest`, `prepare`, `local`, `gate`, `live`, `fingerprint`. `selftest` runs in-process checks only; `local` runs `npm ci → typecheck → selftest → build → import-check → listing comparison` without starting a client. Direct `dist/index.js` launch for new-client live acceptance; monotonic live timing; entry-dwell scoring; retry-history rules; 120 s deadline; report parser; process detection and tree kill; allowlisted env injection; redacted evidence. |
| `import-check.mjs` | Parses `dist/**/*.js` with the TypeScript compiler API and verifies every relative module specifier resolves to an existing file. |
| `seed-cache.cjs` | Optional. Populates `<repo>/.benchmark-cache/npm`. |

No synthetic dispatch, socket shim, loader hook, or process-tree fixture ships with the harness
(removed in tools `6.0.0`). A run that contains or invokes one is `BLOCKED`; never edit a copied
tool and never claim an unperformed check passed. Protocol branches are verified only on the
configured live server; branches the server does not exercise are reported unverified.

Evidence schema (schema 2 for local, review, and live): `evidence/local.json` contains
`toolPolicy`, `toolsRevision`, `toolsHash`, `cachePolicy`, `fingerprint` (`sources`, `manifest`,
`dist` only), `checks[]` (`name`, `command`, `exitCode`, `elapsedMs`, `result`, `stdout`, `stderr`), and `status`.
`evidence/review.json` contains the reviewer, the matching fingerprint, `toolsRevision`,
`toolsHash`, the verdict, and findings. `evidence/live.json` carries the accepted client and
tools identity plus a separate `serverSettingsHash` computed only at launch; each live run records
`dwellMs`, `connectedMs`, `stayedConnected`, and `stoppedAfterDwell`. Evidence does not include raw
settings; the launcher redacts secrets from notes. `prepare.json` is unchanged.

## Generated tools (control)

Use this section only under `tool-policy: generated`. Under `fixed`, use the supplied tools above.
Assign the generated set a revision, record the hash of the verified tool files, and carry the
same identity through local evidence, review, and live. No fixed `VERSION` or fixed gate command
is required for this policy.

### Listing tool prompt

> Build a temporary Node.js 24 tool using built-in modules. Read the listings from this revision of
> the specification by their exact file headings and fenced code blocks. Use explicit groups for
> scaffold (`package.json`, `tsconfig.json`, `.env.example`, plus the five listed scaffold modules
> in the full role table), crypto (six modules, `src/crypto/selfTests.ts`, and `src/selftest.ts`),
> and network (`src/net/Connection.ts`). Provide extraction and comparison commands for each group
> and a comparison command for all 17 files. Fail on duplicate or missing listings and print the
> affected file. Refuse outputs outside the isolated run, including through symlinks. Create absent
> files exclusively and compare existing files without overwriting them. Compare contents after
> normalizing CRLF to LF only. Share this one checker across roles. Verify extraction and comparison
> in an empty disposable directory, including an otherwise identical file using CRLF, and require
> `17/17` for the whole set. Then change one extracted file and verify that comparison exits
> non-zero and extraction preserves the changed file.

### Acceptance tool prompt

> Build a temporary Node.js 24 launcher with local and compiled live modes. Run npm checks in
> the isolated run, then launch the reviewed `dist/index.js` directly with Node from that directory
> for live acceptance and retries. Do not fall back to source or rebuild after review. Record the
> actual invocation and accepted fingerprint in evidence. Follow
> [Acceptance checks](05-local-acceptance.md) and [Launcher verification](07-live.md#launcher-verification).
> Use the TypeScript installed in the run to parse `dist/**/*.js` into syntax trees; inspect relative
> static imports, re-exports, and literal `import()` specifiers, not text matches. Verify that
> comments and strings containing fake imports do not fail the check and that an actual relative
> import of a missing file does. Use only disposable JavaScript files for this offline tool check;
> do not start a client or simulate the protocol.
> Require `IN_GAME` plus the entry dwell before stopping the process tree.
> For the missing-setting test, clear inherited client settings, prevent local env-file loading,
> and confirm the client exits non-zero with a sanitized `notes` value naming the missing setting
> before any connection is opened; support the ordering by static inspection. Do not add a
> socket-detection loader hook, synthetic frames, or a simulated server. Bind successful local
> results to the checked sources, manifests, configuration, Node version, and emitted JS. Require
> matching local results and the orchestrator's confirmation of independent review before live
> execution.
>
> Read the source `.env` at each live launch and inject only client settings into the child
> environment, preserving the absence of optional settings. Capture complete stdout lines and
> process exit with one monotonic clock. Enforce the external deadline and halt if process-tree
> termination cannot be confirmed. Emit only allowlisted or redacted evidence required by the plan.
> Verify live orchestration on the authorized server; do not run synthetic scenarios.

Keep generated tools inside the isolated run. Record verification results and remove them before
delivery.

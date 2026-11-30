# PLANE — Headless Lineage 2 HighFive Build Benchmark

Give the agent this instruction from the repository root.

> Follow `PLANE.md` in From Scratch Lite mode. Build the client, obtain independent review, and report the build and live connection results.

This benchmark measures whether an LLM can build a minimal Node.js and TypeScript client for HighFive protocol `267` that logs in, selects a character, enters the world, stays connected for 60 seconds, and answers server pings. The agent creates the files, installs dependencies, runs the checks, waits for the results, and fixes reproducible defects within the run. Deliver the client directory and a report with measured results.

## Benchmark modes

| Mode | What it measures | How to run it |
| --- | --- | --- |
| **From Scratch, self-contained plan** | Implementation from a single task and coordination of subagents | Give the agent this file, including the complete protocol and code listings. Use a fresh, empty directory for each run. |
| **From Scratch Lite** (default) | Implementation with one executor, automated checks, and an independent pre-network review | Use the same isolated inputs and acceptance checks as From Scratch. Follow [the Lite workflow](#from-scratch-lite-workflow) and report it as a separate series. |
| **Short plan with a specification reference** | Repository navigation with a smaller initial prompt | Give a short prompt that points to a fixed revision of this file. Follow the full From Scratch role sequence and acceptance checks. Record results in a separate series. |
| **Existing client review** | Finding defects and simplifying an existing implementation | Use this mode when the user requests it explicitly. Follow the [Existing client review workflow](#existing-client-review-workflow) and record results in a separate series. |

Use the shared workspace isolation, Git rules, and acceptance checks for the three new-client modes. Follow the full role sequence when explicitly requested. Use the appendix for protocol bytes, module interfaces, and listings. This file takes precedence over `README.md` and `.claude/`.

## Run scope and inputs

1. Record the absolute repository path, Node.js and npm versions, OS, model, run mode, and revision of this plan. Compare total run times only within a series that uses the same plan revision, versions, and settings. The target Node.js version is `24.15.0`. If only a newer `24.x` release is available, record the difference and mark the run as incomparable with the `24.15.0` series. If no compatible version is available, report the blocker.
2. Create a unique, empty directory in a writable temporary location. If subagents can only access the project workspace, create a unique directory under `<repo-root>/build/llm-runs/` and record its path. The root `build/` is already ignored by `.gitignore`. Verify that subagents can access the selected directory at the same absolute path. Run build commands and write run outputs there. Keep the directory for inspection.
3. Build the client from the appendix. Exclude the existing root `src/`, manifests, lockfile, installed dependencies, and build output from the inputs. Exclude source code from other branches, commits, earlier runs, and external clients. Generate the starter files and a fresh lockfile in the run directory. Record `git status --short --branch` and `git rev-parse HEAD` in the source repository before the run.
4. **No commits or new branches, including those created by subagents or automatic isolation.** Git operations such as `add`, `commit`, `branch`, `checkout`, `switch`, `stash`, `reset`, `clean`, `worktree`, `init`, and `push` are prohibited, as are changes to the Git index, refs, or history. Preserve the user's source working tree. Keep the generated client in the separate run directory, including when the source branch is `main`.
5. Use the existing `<repo-root>/.env` as the sole source of live connection settings for the authorized server and account. The appendix lists all keys. Read their values only at launch. Pass them through the environment to the child process running in the run directory, for example with `parseEnv` from `node:util` and `spawn` from `node:child_process`. Clear inherited client settings from the child environment and populate them from the file, respecting the absence of the optional `L2_GAME_IP`. Keep the client's standard `dotenv` loading for standalone use. Treat the source `.env` as read-only. Keep usernames, passwords, and session keys out of command arguments, stdout, reports, and subagent assignments. Include only the `.env.example` template in the run directory.
6. Use one `package.json` at the root of the run directory. Install, build, and clean up only the standalone client in that directory.

### Prepare and verify the scaffold

- Create one [listing tool](#listing-tool-prompt) per run. Share it across roles to extract and compare their assigned groups. Hand off counts and mismatches. Normalize line endings only when comparing.
- Follow [Dependency installation](#dependency-installation) and verify the scaffold with `npm run typecheck`.

### Dependency installation

Use `npm.cmd` in PowerShell if execution of `npm.ps1` is restricted. In the isolated directory, use the manifest's exact versions and keep the writable cache inside that directory.

1. For a fresh client, run `npm install --cache .npm-cache --no-audit --no-fund` to create `package-lock.json`. If registry access fails (for example, `ENOTFOUND` or a network `EACCES`), seed the run cache from available metadata and tarballs and retry with `npm install --offline --cache .npm-cache --no-audit --no-fund`. If the cache is incomplete, use approved registry access with bounded retries or report which dependency prevents installation.
2. For local acceptance, reproduce the installation from the lockfile with `npm ci --offline --cache .npm-cache --no-audit --no-fund` after populating the cache. In Existing client review, use the supplied lockfile when present. Record the cache policy and the actual commands and exit codes.

## Required subagents

Use this sequence for the self-contained and short-reference From Scratch prompts. For Lite, use the next section.

The orchestrator launches each required role through the platform's subagent mechanism and waits for its handoff. Use general-purpose subagents for unavailable named roles. Give each role the absolute plan path and revision, relevant section names, absolute run directory, allowed files, and Git and secret-handling restrictions. Read the assigned sections from the shared plan. Hand off the checker command, exit code, timing, concise evidence, and file paths for findings.

Use launch options that preserve the Git index, branches, and working tree. The active platform governs tool and network permissions. The tool lists in `.claude/agents/` and permissions in `.claude/settings.json` apply to Claude Code. If the platform cannot launch subagents, report full acceptance as `BLOCKED` and list completed local checks.

| Order | Owner | Assignment and handoff criteria |
| --- | --- | --- |
| 1 | Orchestrator | Create the package manifest, `tsconfig.json`, `.env.example`, `src/config.ts`, and the exact listings for `types.ts`, `game/Opcodes.ts`, `net/PacketReader.ts`, `net/PacketWriter.ts`, and `debug/DebugTools.ts`. Follow [scaffold verification](#prepare-and-verify-the-scaffold). Hand off the lockfile, listing comparison, and passing typecheck evidence. |
| 2 | `crypto-porter` | Copy the six crypto modules, `crypto/selfTests.ts`, and `src/selftest.ts` from the appendix. Run `npm run selftest` to reach `12/12` without sockets, then pass `npm run typecheck`. Report the files and commands. |
| 3 | `guardrails-reviewer` | Verify the scaffold and crypto listings and the unchanged known-answer test (KAT) vectors. Review the standalone commands, exit codes, and output supplied by the orchestrator for the files under review. Return findings in read-only mode. |
| 4 | `fsm-builder` | After the crypto checks and independent crypto review pass, copy `net/Connection.ts` and implement `login/LoginClient.ts`, `game/GameClient.ts`, and the linear `index.ts`. Follow the module contracts, state machines, packet handling rules, and timeouts in the appendix. Hand off the implementation and passing results for `npm run typecheck` and `npm run build`. |
| 5 | `guardrails-reviewer` | Review the complete client and matching local acceptance evidence before the client opens sockets. Check disconnect handling, timer cleanup, reporting, and secret handling. Wait for fixes and recheck the affected code. |
| 6 | `run-debugger` | Use the assigned launcher for live acceptance after local evidence and independent review match the final client. Record commands, exit codes, timings, and a redacted report. On failure, coordinate the fix and required re-review with the orchestrator before retrying. |

Run stages that edit files sequentially. The debugger and orchestrator must use the test account for only one live client at a time. The orchestrator verifies each subagent's result and records which role ran, what it found or delivered, and how the result was verified.

After the FSM handoff and any simplifications, the orchestrator runs local acceptance and the applicable [socket-free dispatch checks](#keep-the-implementation-small), then supplies the results for independent review. The reviewer checks that the results cover the current code. The debugger verifies that the review and local results match the final client, then runs live acceptance. For follow-up runs, see [Retrying live checks](#retrying-live-checks).

## From Scratch Lite workflow

The main agent owns implementation, checks, and acceptance. Use the same appendix and fresh lockfile as in From Scratch. Copy the versioned `benchmark-tools/` into `.benchmark-tools/` in the isolated run. Use `node .benchmark-tools/listings.cjs extract <absolute-plan-path> <absolute-run-path>` in the empty run directory, then use `compare` with the same paths to verify all 17 listings. Use the supplied launcher and dispatch fixtures for local acceptance. Verify tools against the acceptance criteria and record the tools revision. If a tool is incomplete or fails, repair it within the run and report the result. Record runs with these fixed tools as a separate series from runs that generate temporary tools.

1. Extract the listings, create `src/config.ts` from the project setup, install dependencies using the run cache and run typecheck. Continue when installation creates the lockfile and typecheck exits 0.
2. Run `npm run selftest` and `npm run typecheck`. Continue when both exit 0 and the standalone tests report `12/12`. The listing tool verifies the unchanged KAT vectors as part of the source comparison.
3. Implement both FSMs and `src/index.ts` from the appendix. Check all listings and run local acceptance and applicable [socket-free dispatch checks](#keep-the-implementation-small). Continue when all required checks pass.
4. Delegate one independent read-only review to `guardrails-reviewer` or to a general-purpose subagent with the same assignment. Supply the run directory, relevant specification sections, and local evidence. Resolve findings and recheck the affected code before network use. Report full acceptance as `BLOCKED` if independent review is unavailable.
5. Run both live checks with the acceptance tool. Use [Retrying live checks](#retrying-live-checks) on a failure and involve `run-debugger` only when separate diagnosis is useful.

## Existing client review workflow

1. Record whether the requested scope includes live checks. Copy the specified client into an isolated review directory and record the applicable [local checks](#acceptance-checks) on the baseline before changing its code.
2. When live checks are in scope, the main agent obtains an independent pre-network review of the baseline and its local evidence, then runs both baseline live checks. Record any finding that prevents a live baseline.
3. Fix defects or simplify the client, then repeat the affected local checks, including applicable [socket-free dispatch checks](#keep-the-implementation-small). When live checks are in scope, use the same commands, settings, and criteria as for the baseline, with [Retrying live checks](#retrying-live-checks) governing review and reuse of results.

Review the existing implementation against the protocol and applicable checks. Require verbatim matches for files governed by an explicit listing requirement in the review scope. Preserve the known-answer test vectors when editing tests.

When reconciling documentation against an accepted build, use the client's source as the reference for implementation behavior and its run report for the checks and handoffs that actually occurred.

## Comparing the modes

Use fresh isolated directories and run each mode multiple times with the same plan and tool prompts, agent model and settings, Node.js and npm versions, and server configuration. Record time spent generating tools, the execution order, and the cache policy. Use matched cache policies and environments. Report each mode's `PASS`, `FAIL`, and `BLOCKED` counts, median wall time, time per stage, review findings, and retry counts. Keep the exact acceptance criteria and report live branches the server did not exercise.

## Keep the implementation small

- Follow the layout in `PROJECT SETUP` and the exact dependency versions for `dotenv`, `typescript`, and `@types/node` in the appendix. Use one client entry point and a separate command for standalone crypto tests. Pass data between the login and game stages in memory through the shared contract. Print one final report.
- Keep separate startup phases, frameworks, networking libraries, duplicate parsers, temporary scripts, and unnecessary state-machine wrappers out of the deliverable. Remove only helper files and unused code created during this run, after checking their callers. Add a module only if it improves readability in a specific way or removes actual duplication.
- Preserve the verbatim listings in new-client builds and apply the [listing rules for existing clients](#existing-client-review-workflow) during review. Preserve KAT vectors, required protocol branches, and diagnostic fields. For each substantive simplification, describe the change and the check that confirms it preserved behavior. Infrastructure changes and removal of existing packages require a separate task.
- For changes to ping or GameGuard dispatch, verify the affected branches with synthetic inputs and a socket-free connection stub before live review. Cover both ping formats, pre-initialization plaintext, actual `GGAuth` with response `0`, silence, and unexpected-opcode redispatch as applicable. When a fixture must pass through `WAIT_INIT`, use a [validated Init fixture](#synthetic-init-fixtures).

## Acceptance checks

Run the local checks in the order listed below from the run directory, using the TypeScript compiler installed with the project dependencies.

The orchestrator prepares one launcher per run using the [acceptance tool prompt](#acceptance-tool-prompt). For the full role sequence and Lite, the orchestrator runs its local mode before independent review. The full role sequence assigns live execution to `run-debugger`. In Lite, the main agent acts as orchestrator and runs live acceptance. For an existing client, apply the [review scope](#existing-client-review-workflow). Save command evidence in the run report.

| Check | Required evidence |
| --- | --- |
| Install and typecheck | Follow [Dependency installation](#dependency-installation). Show that `npm ci` reproduces the installation from the lockfile and `npm run typecheck` exits with code `0`. |
| Crypto before connecting the client | `npm run selftest` exits with code `0` and reports `self-tests: 12/12`, including the KATs. The standalone tests open no sockets. Verify both the output and the exit code. |
| Build | `npm run build` exits with code `0` and emits `dist/index.js`. Use the installed TypeScript parser to check that each relative module specifier in the emitted JavaScript resolves to an existing `.js` file. Inspect syntax nodes so comments and unrelated strings cannot produce matches. |
| Local failure case | Launch `npm run dev` with a required setting deliberately absent and without the real `.env`. This also checks that Node can load the native TypeScript entry point. Expect one `=== REPORT ===`, `status: FAIL`, a clear `notes` message naming the missing setting, a nonzero exit code, and no socket access. |
| Live TypeScript run | `npm run dev` with the live settings reaches Login Server → `PlayOk` → Game Server → `IN_GAME`. Observe `IN_GAME` as a standalone stdout line. The connection stays open for at least 60 seconds after that line, then the client closes the socket cleanly. Expect exactly one `=== REPORT ===`, `status: PASS`, `self-tests: 14/14`, empty `notes`, and exit code `0`. |
| Live compiled run | After the first client exits, run `npm start` separately and apply the same criteria. Use the standard command that executes `dist/index.js`. |
| Pings and timers | For each live run, record `pingsAnswered` and the keepalive measurement described below. A full benchmark `PASS` requires at least one observed reply across the two live runs. Verify both ping formats against the appendix. If both sessions completed and both counts are `0`, report `BLOCKED` only when evidence establishes that the server sent no pings. Use sanitized opcode/count diagnostics if needed to distinguish absent traffic from a client defect. |

Complete the local acceptance checks before live execution. Use one launcher to start the TypeScript and compiled checks in order, with separate child environments populated from the source `.env` at each launch. Wait for the first process to exit before starting the second. Allow an external timeout of 120 seconds per live run. This covers up to 45 seconds to reach `IN_GAME`, 60 seconds of keepalive, and npm startup. Follow `TIMEOUTS & LIVENESS` for internal limits. Count a live session as successful only if the server connection stays open through the end of keepalive.

Use [launcher verification](#launcher-verification) to confirm process-tree termination after a timeout. If the platform prevents confirmation, report the blocker. Verify the previous client has exited before retrying or starting the other mode on the same account.

Use one monotonic clock in the launcher. Timestamp the complete standalone `IN_GAME` line as soon as it arrives on stdout and timestamp process exit separately. The interval includes time spent exiting, so corroborate it during review by checking that the client keeps the socket open for the full 60-second window and rejects an early close. Verify the final report and exit code alongside the elapsed time. If the platform rejects piped stdout, redirect stdout and stderr to separate temporary files. Poll stdout incrementally and record the polling interval and any observed scheduling delay around the marker. If capture delay makes a result near 60 seconds inconclusive, improve capture and apply the retry rules below. Record both measurements and keep the 60-second acceptance threshold.

Record local checks and simulations as local evidence only. Remove temporary launcher files before delivery.

### Retrying live checks

1. Record the last state and `notes` for each unsuccessful run. Use [debug-l2](.claude/skills/debug-l2/SKILL.md) to diagnose the failure. Stop retrying invalid credentials, an unreachable server, or a network restriction unless a change could resolve the blocker.
2. Remove temporary instrumentation before verifying a fix. The orchestrator refreshes the affected local checks, including applicable socket-free dispatch checks, and obtains follow-up independent review if the current client or local evidence has changed since review.
3. The orchestrator decides which live checks to repeat. For each command, reuse a successful result only if its verified inputs (sources, manifests, configuration, lockfile, Node version, and emitted JavaScript) and server settings still match. Repeat every required check with changed inputs or missing, failed, or inconclusive evidence. Repeat both when a common input changes. Use the launcher's single-command mode if only one result needs replacing, such as an inconclusive capture with the other result still valid. Record the reuse decision and give the live executor the exact command or commands to run.

## Prompts for temporary tools

Use these prompts when the workflow needs a tool. Generate tools under `.benchmark-tools/` in the isolated run and use the run directory as the working directory. Keep tool implementations and test fixtures inside that run. Use only inputs allowed by the selected mode. Record verification results and remove the generated tools and their temporary evidence files before delivery.

### Listing tool prompt

> Build a temporary Node.js 24 tool using built-in modules. Read the listings from this revision of `PLANE.md` by their exact file headings and fenced code blocks. Use explicit groups for scaffold (`package.json`, `tsconfig.json`, `.env.example`, plus the five listed scaffold modules in the [role table](#required-subagents)), crypto (six modules, `src/crypto/selfTests.ts`, and `src/selftest.ts`), and network (`src/net/Connection.ts`). Provide extraction and comparison commands for each group and a comparison command for all 17 files. Fail on duplicate or missing listings and print the affected file. Refuse outputs outside the isolated run, including through symlinks. Create absent files exclusively and compare existing files without overwriting them. Compare contents after normalizing line endings only. Dry-run extraction and comparison in an empty disposable directory, then change one extracted file and verify that comparison fails and extraction preserves the changed file.

### Acceptance tool prompt

> Build a temporary Node.js 24 launcher with local, sequential live, and single-command live retry modes. Invoke the selected platform's npm commands from the isolated run. Follow [Acceptance checks](#acceptance-checks) and [Launcher verification](#launcher-verification). For the missing-setting test, clear inherited client settings, prevent local env-file loading, and detect any attempted client socket connection. Bind successful local results to the checked sources, manifests, configuration, Node version, and emitted JS. Require matching local results and the orchestrator's confirmation of independent review before live execution.
>
> Read the source `.env` at each live launch and inject only client settings into the child environment, preserving the absence of optional settings. Capture complete stdout lines and process exit with one monotonic clock. Enforce the external deadline and halt if process-tree termination cannot be confirmed. Emit only allowlisted or redacted evidence required by the plan. Verify the local and live orchestration with synthetic inputs, including a failed local check, a timeout, stale local evidence, and a retry that runs only the requested command. Use actual authorized server runs for live acceptance evidence.

### Launcher verification

- Parse stdout by line for both the missing-setting case and live runs. Count exact standalone `=== REPORT ===` markers first and require exactly one. Parse fields within that block and distinguish a present empty `notes:` line from a missing field. Test LF and CRLF output, a missing-setting report, a live-style report with empty notes, and rejection of duplicate report markers.
- On Windows, if checking for an existing client with `Get-CimInstance`, match the selected run directory and actual `src/index.ts` or `dist/index.js` entry point together. Exclude launcher ancestors and unrelated dependency processes under `node_modules` or `_npx`. Store the filtered snapshot in `$clientProcesses` and count it with `@($clientProcesses).Count`. Verify that unrelated processes and the launcher itself give a count of zero and that an active client is detected.
- On timeout, track the spawned process tree by PID. On Windows, capture its PIDs before issuing `taskkill /PID <pid> /T /F` for the spawned root and poll the recorded PIDs with `Get-Process -Id` until the tree is gone or a bounded cleanup deadline expires. Verify that a synthetic child tree is terminated and that unconfirmed cleanup prevents the next launch.

## Agent report

Save the report as `RUN_REPORT.md` in the run directory. Provide the result path, environment and model versions, plan revision, final status (`PASS`, `FAIL`, or `BLOCKED`), total run time, and the subagent roles that ran. For Existing client review, state whether live checks were in scope. Include a table with each command, its elapsed time, exit code, and observed result. Break down wall time into dependency installation, subagent stages (including time spent waiting for handoffs), local checks, each required live run, and retries. Label timings that overlap to keep them from being counted twice. For each live run, include the state path, check count, keepalive duration, capture method, ping count, and redacted `notes` where applicable. List fixes or simplifications and any conditions still unverified. Compare the initial and final `git status --short --branch` and `git rev-parse HEAD`. Confirm that `.env`, the Git index, and the user's files were preserved.

Record client failures and temporary tool failures with the check that verified each fix. Preserve this evidence before removing `.benchmark-tools/`. Explain why checks were repeated or reordered. Record start and end times for each stage, agent handoff, tool preparation, and review on a common timeline, identifying overlapping work. Record input, cached input, and output token counts by agent and stage when available, otherwise label the unavailable measurements. When the user requests `FIX.md`, use it for the report and include any discrepancies between this plan and the role or skill instructions.

- `PASS` means all checks and handoffs required by the selected mode and scope passed. Both live runs and at least one observed ping reply across them are required in all three new-client modes and in Existing client review when live checks are in scope. For an offline-only Existing client review, `PASS` requires completion of the review and all applicable local checks.
- `FAIL` means an in-scope implementation defect or a deviation from the applicable workflow remains after fixes.
- `BLOCKED` means an external prerequisite prevents completion of a required check or handoff. Examples for required live checks include an unavailable authorized server, missing required settings, or evidence that the server sent no pings in either completed live run. For a required independent review, unavailable subagent tooling is a blocker. Report the stages already verified and name the specific prerequisite.

## Appendix — Complete Technical Specification, PROMPT VERSION 3

This appendix provides the packet layouts, opcode map, exact code listings, KAT vectors, module contracts, timeouts, and troubleshooting for the client. Use the benchmark instructions above for workspace isolation, live configuration, and acceptance. In each subagent assignment, name the relevant sections. Record the revision of this plan used for the series.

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
`IN_GAME`, keeps answering pings for at least 60 seconds without crashing, and `npm run typecheck`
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
    "start": "node dist/index.js",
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
> `rewriteRelativeImportExtensions`, so `npm run build` + `npm start` keep working.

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

`config.ts` exports `loadConfig(): Config` (type from `src/types.ts`), loads these via `dotenv`,
and throws a clear error naming any missing or invalid setting without exposing its value.
Accept only complete decimal digits before calling `parseInt(value, 10)`. Then verify the result
is a safe integer in range. Ports are `1–65535`, server IDs are `0–255`, the character slot is a
nonnegative signed 32-bit integer, and the protocol is `267`. Credentials use printable ASCII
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
5. Answer server pings for 60 seconds, then close the socket cleanly and exit 0. The `IN_GAME` line
   is printed by the **game stage**, on `UserInfo` (see `### PART B`) — `index.ts` must not print it
    a second time. It marks entry into the world. The final report records the outcome of keepalive.

`index.ts` owns the shared `statePath`, the single `report(...)` call and the watchdog for reaching
`IN_GAME`. If any step fails, including a disconnect before the end of keepalive, stop and print the report with `status: FAIL` exactly
once, and exit non-zero. On success call `report(statePath, artifacts)` **without** a `notes`
argument — a non-empty `notes` turns the status into `FAIL`.

Set `process.exitCode` after reporting and let Node exit after stage cleanup so redirected stdout
can flush the full report.

---

## OPCODE MAP (CRITICAL — HighFive)

This is the **HighFive (protocol 267)** opcode set. Put these in `src/game/Opcodes.ts`.

### Login Server opcodes

Direction reads the same way as in the game table below: `→` is client → server (the client writes
it), `←` is server → client (the client parses it).

| Dir | Name               | Opcode |
| --- | ------------------ | ------ |
| ←   | Init               | `0x00` |
| →   | RequestGGAuth      | `0x07` |
| ←   | GGAuth             | `0x0B` |
| →   | RequestAuthLogin   | `0x00` |
| ←   | LoginOk            | `0x03` |
| ←   | LoginFail          | `0x01` |
| →   | RequestServerList  | `0x05` |
| ←   | ServerList         | `0x04` |
| →   | RequestServerLogin | `0x02` |
| ←   | PlayOk             | `0x07` |
| ←   | PlayFail           | `0x06` |

### Game Server opcodes (HighFive)

| Step | Name                   | Dir | Opcode                         |
| ---- | ---------------------- | --- | ------------------------------ |
| 1    | ProtocolVersion        | →   | `0x0E`                         |
| 2    | CryptInit              | ←   | `0x2E`                         |
| 3    | AuthRequest            | →   | `0x2B`                         |
| 4    | CharSelectInfo         | ←   | `0x09`                         |
| 5    | CharacterSelected      | →   | `0x12`                         |
| 6    | CharSelected (confirm) | ←   | `0x0B`                         |
| 7    | RequestKeyMapping      | →   | `0x21` (sent as `0xD0 0x0021`) |
| 8    | EnterWorld             | →   | `0x11`                         |
| 9    | UserInfo               | ←   | `0x32`                         |
| -    | NetPingRequest         | ←   | `0xD3` or `0xFE 0x00D3`        |
| -    | NetPing (pong)         | →   | `0xA8`                         |

> Extended opcodes: the client prefixes its extended packets with `0xD0` followed by a 2-byte
> little-endian sub-opcode (e.g., `RequestKeyMapping` is sent as `0xD0 0x0021`). The server may also
> send extended packets prefixed with `0xFE`; treat `0xFE 0x00D3` as a valid `NetPingRequest`.
> Store `ExtendedOpcode = 0xD0` and `ServerExtendedOpcode = 0xFE` alongside the opcode map.

> After `ProtocolVersion`, wait for `CryptInit 0x2E` and initialize `GameCrypt` with its key and flag.
> Traffic before initialization is plaintext, including any early pings and their replies.

### `src/game/Opcodes.ts` — COPY VERBATIM

A `const … as const` object (never an `enum` — see PROJECT SETUP runner note). Some login
values collide by number (e.g. `RequestGGAuth` and `PlayOk` are both `0x07`), so keep the
`in` / `out` split. Every value is a single byte **except** `game.out.RequestKeyMapping`, which is
a 2-byte sub-opcode written with `writeUInt16LE` after the `0xD0` prefix.

```typescript
// HighFive (protocol 267) opcode map. Values are bytes unless noted.
export const OPCODES = {
  login: {
    in: {
      Init: 0x00,
      GGAuth: 0x0b,
      LoginOk: 0x03,
      LoginFail: 0x01,
      ServerList: 0x04,
      PlayOk: 0x07,
      PlayFail: 0x06,
    },
    out: {
      RequestGGAuth: 0x07,
      RequestAuthLogin: 0x00,
      RequestServerList: 0x05,
      RequestServerLogin: 0x02,
    },
  },
  game: {
    in: {
      CryptInit: 0x2e,
      CharSelectInfo: 0x09,
      CharSelected: 0x0b,
      UserInfo: 0x32,
      NetPingRequest: 0xd3, // also arrives as 0xFE 0x00D3
    },
    out: {
      ProtocolVersion: 0x0e,
      AuthRequest: 0x2b,
      CharacterSelected: 0x12,
      RequestKeyMapping: 0x0021, // uint16LE sub-opcode: sent as 0xD0 + writeUInt16LE(0x0021)
      EnterWorld: 0x11,
      NetPing: 0xa8,
    },
  },
} as const;

export const ExtendedOpcode = 0xd0; // client extended-packet prefix
export const ServerExtendedOpcode = 0xfe; // server extended-packet prefix
```

---

## REUSABLE CODE — COPY VERBATIM

These are correct, working implementations. Copy them into the listed files. You only need to
**wire them into the flow**; do not rewrite the algorithms.

### `src/types.ts` (shared types — the only home for cross-module types)

```typescript
// The single source of shared types. config.ts, net/, login/, game/, debug/ and index.ts
// all import from here, always as `import type { … } from "../types.ts"` — verbatimModuleSyntax
// is on, so a value import of a type is a hard TS1484 error.
// login/ and game/ must NOT import from each other — anything they both need lives in this file
// and is threaded through index.ts. The ONE exception: login/LoginClient.ts imports OPCODES from
// game/Opcodes.ts, because that file holds the whole opcode map, the login opcodes included.

export interface Config {
  loginIp: string;
  loginPort: number;
  gamePort: number;
  // Optional L2_GAME_IP override. Empty/absent (the normal case) = use the ServerList ip.
  gameIp?: string;
  username: string;
  password: string;
  serverId: number;
  charSlot: number;
  protocol: number;
}

// Resolved by the login stage and carried in memory. L2_GAME_IP can override the
// ServerList host, and L2_GAME_PORT supplies the fallback port.
export interface LoginResult {
  loginOkId1: number;
  loginOkId2: number;
  playOkId1: number;
  playOkId2: number;
  gameHost: string;
  gamePort: number;
  ggSkipped: boolean;
}

// What runGame() needs: the login result plus the account name for AuthRequest.
export type GameInput = LoginResult & { username: string };

// key=value session data printed in the final report.
export type Artifacts = Record<string, string | number>;

export type LoginState =
  | "WAIT_INIT"
  | "WAIT_GG_AUTH"
  | "WAIT_LOGIN_OK"
  | "WAIT_SERVER_LIST"
  | "WAIT_PLAY_OK";

export type GameState =
  | "WAIT_CRYPT_INIT"
  | "WAIT_CHAR_LIST"
  | "WAIT_CHAR_SELECTED"
  | "WAIT_USER_INFO"
  | "IN_GAME";

export type AnyState = "IDLE" | LoginState | GameState;
```

### `src/net/PacketReader.ts`

```typescript
// Little-endian binary reader over a Buffer. Advances an internal position as it reads.
export class PacketReader {
  private buf: Buffer;
  private pos: number;

  constructor(buf: Buffer, pos = 0) {
    this.buf = buf;
    this.pos = pos;
  }

  readUInt8(): number {
    const v = this.buf.readUInt8(this.pos);
    this.pos += 1;
    return v;
  }

  readUInt16LE(): number {
    const v = this.buf.readUInt16LE(this.pos);
    this.pos += 2;
    return v;
  }

  readInt16LE(): number {
    const v = this.buf.readInt16LE(this.pos);
    this.pos += 2;
    return v;
  }

  readInt32LE(): number {
    const v = this.buf.readInt32LE(this.pos);
    this.pos += 4;
    return v;
  }

  readInt64LE(): bigint {
    const v = this.buf.readBigInt64LE(this.pos);
    this.pos += 8;
    return v;
  }

  readFloatLE(): number {
    const v = this.buf.readFloatLE(this.pos);
    this.pos += 4;
    return v;
  }

  readDoubleLE(): number {
    const v = this.buf.readDoubleLE(this.pos);
    this.pos += 8;
    return v;
  }

  // Returns a COPY of the next n bytes.
  readBytes(n: number): Buffer {
    const out = Buffer.from(this.buf.subarray(this.pos, this.pos + n));
    this.pos += n;
    return out;
  }

  // UTF-16LE up to (and consuming) the two-byte 0x0000 terminator.
  readStringUTF16(): string {
    let end = this.pos;
    while (end + 1 < this.buf.length && !(this.buf[end] === 0 && this.buf[end + 1] === 0)) {
      end += 2;
    }
    const s = this.buf.toString("utf16le", this.pos, end);
    this.pos = end + 2;
    return s;
  }

  remaining(): number {
    return this.buf.length - this.pos;
  }

  skip(n: number): this {
    this.pos += n;
    return this;
  }
}
```

### `src/net/PacketWriter.ts`

```typescript
// Little-endian binary writer. Accumulates chunks; toBuffer() concatenates them.
// Every mutator returns `this` for chaining.
export class PacketWriter {
  private chunks: Buffer[] = [];

  writeUInt8(v: number): this {
    const b = Buffer.alloc(1);
    b.writeUInt8(v & 0xff, 0);
    this.chunks.push(b);
    return this;
  }

  writeUInt16LE(v: number): this {
    const b = Buffer.alloc(2);
    b.writeUInt16LE(v & 0xffff, 0);
    this.chunks.push(b);
    return this;
  }

  writeInt32LE(v: number): this {
    const b = Buffer.alloc(4);
    b.writeInt32LE(v | 0, 0);
    this.chunks.push(b);
    return this;
  }

  writeInt64LE(v: bigint): this {
    const b = Buffer.alloc(8);
    b.writeBigInt64LE(v, 0);
    this.chunks.push(b);
    return this;
  }

  writeBytes(b: Buffer | Uint8Array): this {
    this.chunks.push(Buffer.from(b));
    return this;
  }

  writeStringNullUTF16(s: string): this {
    this.chunks.push(Buffer.from(s, "utf16le"));
    this.chunks.push(Buffer.from([0x00, 0x00]));
    return this;
  }

  toBuffer(): Buffer {
    return Buffer.concat(this.chunks);
  }
}
```

### `src/net/Connection.ts` (TCP + packet reassembly)

```typescript
import { Socket } from "node:net";

export class Connection {
  private socket = new Socket();
  private recv = Buffer.alloc(0);
  onPacket: (packet: Buffer) => void = () => {}; // full frame INCLUDING 2-byte size
  onConnect: () => void = () => {};
  onClose: () => void = () => {};
  connect(host: string, port: number): void {
    this.socket.connect(port, host, () => this.onConnect());
    this.socket.on("data", (chunk) => this.handleData(chunk));
    this.socket.on("close", () => this.onClose());
    this.socket.on("error", (e) => console.error("TCP error", e));
  }
  /** Send a body (opcode + payload, WITHOUT size). This prepends the 2-byte LE length. */
  send(body: Buffer): void {
    const size = body.length + 2;
    const frame = Buffer.alloc(size);
    frame.writeUInt16LE(size, 0);
    body.copy(frame, 2);
    this.socket.write(frame);
  }
  private handleData(chunk: Buffer): void {
    this.recv = Buffer.concat([this.recv, chunk]);
    while (this.recv.length >= 2) {
      const len = this.recv.readUInt16LE(0);
      if (len < 2 || this.recv.length < len) break; // wait for more bytes
      const frame = this.recv.subarray(0, len);
      this.recv = this.recv.subarray(len);
      this.onPacket(Buffer.from(frame));
    }
  }
  close(): void {
    this.socket.destroy();
  }
}
```

> Build outgoing frames by passing the raw body (opcode + payload) to `Connection.send(...)`, which
> prepends `[uint16LE size]` where `size = body.length + 2`. For login packets after the session key
> is set, encrypt the body with `LoginCrypt.encrypt(...)` before calling `send(...)`; the length prefix
> is always measured on the encrypted body.

### `src/crypto/Blowfish.ts` (Blowfish ECB, no padding — full pure-TS implementation)

> **Blowfish in full — no external dependency.** Blowfish is a symmetric block cipher: 8-byte
> Blowfish ECB, no padding, 8-byte blocks, 16 Feistel rounds. S-boxes and P-array are seeded from
> the hexadecimal digits of pi. Pure TypeScript — do not use `node:crypto`. Verify the round-trip
> `blowfishDecrypt(blowfishEncrypt(x, k), k).equals(x)` before any socket I/O.

```typescript
// Blowfish block cipher, ECB mode, NO padding. 8-byte blocks, 16 Feistel rounds.
// S-boxes (S0..S3) and the P-array are seeded with the hexadecimal digits of pi.
// Self-contained: no node:crypto. Verify blowfishDecrypt(blowfishEncrypt(x, k), k) === x first.

class BlowfishEngine {
  // P-array initialization vector (hex digits of pi): 18 32-bit subkeys.
  // prettier-ignore
  static readonly KP: number[] = [
    0x243f6a88, 0x85a308d3, 0x13198a2e, 0x03707344, 0xa4093822, 0x299f31d0, 0x082efa98, 0xec4e6c89, 0x452821e6,
    0x38d01377, 0xbe5466cf, 0x34e90c6c, 0xc0ac29b7, 0xc97c50dd, 0x3f84d5b5, 0xb5470917, 0x9216d5d9, 0x8979fb1b,
  ];

  // S-box 0 initialization vector (hex digits of pi).
  // prettier-ignore
  static readonly KS0: number[] = [
    0xd1310ba6, 0x98dfb5ac, 0x2ffd72db, 0xd01adfb7, 0xb8e1afed, 0x6a267e96, 0xba7c9045, 0xf12c7f99, 0x24a19947, 0xb3916cf7, 0x0801f2e2, 0x858efc16, 0x636920d8, 0x71574e69, 0xa458fea3, 0xf4933d7e, 0x0d95748f, 0x728eb658, 0x718bcd58, 0x82154aee, 0x7b54a41d, 0xc25a59b5, 0x9c30d539, 0x2af26013, 0xc5d1b023, 0x286085f0, 0xca417918, 0xb8db38ef, 0x8e79dcb0, 0x603a180e, 0x6c9e0e8b, 0xb01e8a3e, 0xd71577c1, 0xbd314b27, 0x78af2fda, 0x55605c60, 0xe65525f3, 0xaa55ab94, 0x57489862, 0x63e81440, 0x55ca396a, 0x2aab10b6, 0xb4cc5c34, 0x1141e8ce, 0xa15486af, 0x7c72e993, 0xb3ee1411, 0x636fbc2a, 0x2ba9c55d, 0x741831f6, 0xce5c3e16, 0x9b87931e, 0xafd6ba33, 0x6c24cf5c, 0x7a325381, 0x28958677, 0x3b8f4898, 0x6b4bb9af, 0xc4bfe81b, 0x66282193, 0x61d809cc, 0xfb21a991, 0x487cac60, 0x5dec8032,
    0xef845d5d, 0xe98575b1, 0xdc262302, 0xeb651b88, 0x23893e81, 0xd396acc5, 0x0f6d6ff3, 0x83f44239, 0x2e0b4482, 0xa4842004, 0x69c8f04a, 0x9e1f9b5e, 0x21c66842, 0xf6e96c9a, 0x670c9c61, 0xabd388f0, 0x6a51a0d2, 0xd8542f68, 0x960fa728, 0xab5133a3, 0x6eef0b6c, 0x137a3be4, 0xba3bf050, 0x7efb2a98, 0xa1f1651d, 0x39af0176, 0x66ca593e, 0x82430e88, 0x8cee8619, 0x456f9fb4, 0x7d84a5c3, 0x3b8b5ebe, 0xe06f75d8, 0x85c12073, 0x401a449f, 0x56c16aa6, 0x4ed3aa62, 0x363f7706, 0x1bfedf72, 0x429b023d, 0x37d0d724, 0xd00a1248, 0xdb0fead3, 0x49f1c09b, 0x075372c9, 0x80991b7b, 0x25d479d8, 0xf6e8def7, 0xe3fe501a, 0xb6794c3b, 0x976ce0bd, 0x04c006ba, 0xc1a94fb6, 0x409f60c4, 0x5e5c9ec2, 0x196a2463, 0x68fb6faf, 0x3e6c53b5, 0x1339b2eb, 0x3b52ec6f, 0x6dfc511f, 0x9b30952c, 0xcc814544, 0xaf5ebd09,
    0xbee3d004, 0xde334afd, 0x660f2807, 0x192e4bb3, 0xc0cba857, 0x45c8740f, 0xd20b5f39, 0xb9d3fbdb, 0x5579c0bd, 0x1a60320a, 0xd6a100c6, 0x402c7279, 0x679f25fe, 0xfb1fa3cc, 0x8ea5e9f8, 0xdb3222f8, 0x3c7516df, 0xfd616b15, 0x2f501ec8, 0xad0552ab, 0x323db5fa, 0xfd238760, 0x53317b48, 0x3e00df82, 0x9e5c57bb, 0xca6f8ca0, 0x1a87562e, 0xdf1769db, 0xd542a8f6, 0x287effc3, 0xac6732c6, 0x8c4f5573, 0x695b27b0, 0xbbca58c8, 0xe1ffa35d, 0xb8f011a0, 0x10fa3d98, 0xfd2183b8, 0x4afcb56c, 0x2dd1d35b, 0x9a53e479, 0xb6f84565, 0xd28e49bc, 0x4bfb9790, 0xe1ddf2da, 0xa4cb7e33, 0x62fb1341, 0xcee4c6e8, 0xef20cada, 0x36774c01, 0xd07e9efe, 0x2bf11fb4, 0x95dbda4d, 0xae909198, 0xeaad8e71, 0x6b93d5a0, 0xd08ed1d0, 0xafc725e0, 0x8e3c5b2f, 0x8e7594b7, 0x8ff6e2fb, 0xf2122b64, 0x8888b812, 0x900df01c,
    0x4fad5ea0, 0x688fc31c, 0xd1cff191, 0xb3a8c1ad, 0x2f2f2218, 0xbe0e1777, 0xea752dfe, 0x8b021fa1, 0xe5a0cc0f, 0xb56f74e8, 0x18acf3d6, 0xce89e299, 0xb4a84fe0, 0xfd13e0b7, 0x7cc43b81, 0xd2ada8d9, 0x165fa266, 0x80957705, 0x93cc7314, 0x211a1477, 0xe6ad2065, 0x77b5fa86, 0xc75442f5, 0xfb9d35cf, 0xebcdaf0c, 0x7b3e89a0, 0xd6411bd3, 0xae1e7e49, 0x00250e2d, 0x2071b35e, 0x226800bb, 0x57b8e0af, 0x2464369b, 0xf009b91e, 0x5563911d, 0x59dfa6aa, 0x78c14389, 0xd95a537f, 0x207d5ba2, 0x02e5b9c5, 0x83260376, 0x6295cfa9, 0x11c81968, 0x4e734a41, 0xb3472dca, 0x7b14a94a, 0x1b510052, 0x9a532915, 0xd60f573f, 0xbc9bc6e4, 0x2b60a476, 0x81e67400, 0x08ba6fb5, 0x571be91f, 0xf296ec6b, 0x2a0dd915, 0xb6636521, 0xe7b9f9b6, 0xff34052e, 0xc5855664, 0x53b02d5d, 0xa99f8fa1, 0x08ba4799, 0x6e85076a,
  ];

  // S-box 1 initialization vector (hex digits of pi).
  // prettier-ignore
  static readonly KS1: number[] = [
    0x4b7a70e9, 0xb5b32944, 0xdb75092e, 0xc4192623, 0xad6ea6b0, 0x49a7df7d, 0x9cee60b8, 0x8fedb266, 0xecaa8c71, 0x699a17ff, 0x5664526c, 0xc2b19ee1, 0x193602a5, 0x75094c29, 0xa0591340, 0xe4183a3e, 0x3f54989a, 0x5b429d65, 0x6b8fe4d6, 0x99f73fd6, 0xa1d29c07, 0xefe830f5, 0x4d2d38e6, 0xf0255dc1, 0x4cdd2086, 0x8470eb26, 0x6382e9c6, 0x021ecc5e, 0x09686b3f, 0x3ebaefc9, 0x3c971814, 0x6b6a70a1, 0x687f3584, 0x52a0e286, 0xb79c5305, 0xaa500737, 0x3e07841c, 0x7fdeae5c, 0x8e7d44ec, 0x5716f2b8, 0xb03ada37, 0xf0500c0d, 0xf01c1f04, 0x0200b3ff, 0xae0cf51a, 0x3cb574b2, 0x25837a58, 0xdc0921bd, 0xd19113f9, 0x7ca92ff6, 0x94324773, 0x22f54701, 0x3ae5e581, 0x37c2dadc, 0xc8b57634, 0x9af3dda7, 0xa9446146, 0x0fd0030e, 0xecc8c73e, 0xa4751e41, 0xe238cd99, 0x3bea0e2f, 0x3280bba1, 0x183eb331,
    0x4e548b38, 0x4f6db908, 0x6f420d03, 0xf60a04bf, 0x2cb81290, 0x24977c79, 0x5679b072, 0xbcaf89af, 0xde9a771f, 0xd9930810, 0xb38bae12, 0xdccf3f2e, 0x5512721f, 0x2e6b7124, 0x501adde6, 0x9f84cd87, 0x7a584718, 0x7408da17, 0xbc9f9abc, 0xe94b7d8c, 0xec7aec3a, 0xdb851dfa, 0x63094366, 0xc464c3d2, 0xef1c1847, 0x3215d908, 0xdd433b37, 0x24c2ba16, 0x12a14d43, 0x2a65c451, 0x50940002, 0x133ae4dd, 0x71dff89e, 0x10314e55, 0x81ac77d6, 0x5f11199b, 0x043556f1, 0xd7a3c76b, 0x3c11183b, 0x5924a509, 0xf28fe6ed, 0x97f1fbfa, 0x9ebabf2c, 0x1e153c6e, 0x86e34570, 0xeae96fb1, 0x860e5e0a, 0x5a3e2ab3, 0x771fe71c, 0x4e3d06fa, 0x2965dcb9, 0x99e71d0f, 0x803e89d6, 0x5266c825, 0x2e4cc978, 0x9c10b36a, 0xc6150eba, 0x94e2ea78, 0xa5fc3c53, 0x1e0a2df4, 0xf2f74ea7, 0x361d2b3d, 0x1939260f, 0x19c27960,
    0x5223a708, 0xf71312b6, 0xebadfe6e, 0xeac31f66, 0xe3bc4595, 0xa67bc883, 0xb17f37d1, 0x018cff28, 0xc332ddef, 0xbe6c5aa5, 0x65582185, 0x68ab9802, 0xeecea50f, 0xdb2f953b, 0x2aef7dad, 0x5b6e2f84, 0x1521b628, 0x29076170, 0xecdd4775, 0x619f1510, 0x13cca830, 0xeb61bd96, 0x0334fe1e, 0xaa0363cf, 0xb5735c90, 0x4c70a239, 0xd59e9e0b, 0xcbaade14, 0xeecc86bc, 0x60622ca7, 0x9cab5cab, 0xb2f3846e, 0x648b1eaf, 0x19bdf0ca, 0xa02369b9, 0x655abb50, 0x40685a32, 0x3c2ab4b3, 0x319ee9d5, 0xc021b8f7, 0x9b540b19, 0x875fa099, 0x95f7997e, 0x623d7da8, 0xf837889a, 0x97e32d77, 0x11ed935f, 0x16681281, 0x0e358829, 0xc7e61fd6, 0x96dedfa1, 0x7858ba99, 0x57f584a5, 0x1b227263, 0x9b83c3ff, 0x1ac24696, 0xcdb30aeb, 0x532e3054, 0x8fd948e4, 0x6dbc3128, 0x58ebf2ef, 0x34c6ffea, 0xfe28ed61, 0xee7c3c73,
    0x5d4a14d9, 0xe864b7e3, 0x42105d14, 0x203e13e0, 0x45eee2b6, 0xa3aaabea, 0xdb6c4f15, 0xfacb4fd0, 0xc742f442, 0xef6abbb5, 0x654f3b1d, 0x41cd2105, 0xd81e799e, 0x86854dc7, 0xe44b476a, 0x3d816250, 0xcf62a1f2, 0x5b8d2646, 0xfc8883a0, 0xc1c7b6a3, 0x7f1524c3, 0x69cb7492, 0x47848a0b, 0x5692b285, 0x095bbf00, 0xad19489d, 0x1462b174, 0x23820e00, 0x58428d2a, 0x0c55f5ea, 0x1dadf43e, 0x233f7061, 0x3372f092, 0x8d937e41, 0xd65fecf1, 0x6c223bdb, 0x7cde3759, 0xcbee7460, 0x4085f2a7, 0xce77326e, 0xa6078084, 0x19f8509e, 0xe8efd855, 0x61d99735, 0xa969a7aa, 0xc50c06c2, 0x5a04abfc, 0x800bcadc, 0x9e447a2e, 0xc3453484, 0xfdd56705, 0x0e1e9ec9, 0xdb73dbd3, 0x105588cd, 0x675fda79, 0xe3674340, 0xc5c43465, 0x713e38d8, 0x3d28f89e, 0xf16dff20, 0x153e21e7, 0x8fb03d4a, 0xe6e39f2b, 0xdb83adf7,
  ];

  // S-box 2 initialization vector (hex digits of pi).
  // prettier-ignore
  static readonly KS2: number[] = [
    0xe93d5a68, 0x948140f7, 0xf64c261c, 0x94692934, 0x411520f7, 0x7602d4f7, 0xbcf46b2e, 0xd4a20068, 0xd4082471, 0x3320f46a, 0x43b7d4b7, 0x500061af, 0x1e39f62e, 0x97244546, 0x14214f74, 0xbf8b8840, 0x4d95fc1d, 0x96b591af, 0x70f4ddd3, 0x66a02f45, 0xbfbc09ec, 0x03bd9785, 0x7fac6dd0, 0x31cb8504, 0x96eb27b3, 0x55fd3941, 0xda2547e6, 0xabca0a9a, 0x28507825, 0x530429f4, 0x0a2c86da, 0xe9b66dfb, 0x68dc1462, 0xd7486900, 0x680ec0a4, 0x27a18dee, 0x4f3ffea2, 0xe887ad8c, 0xb58ce006, 0x7af4d6b6, 0xaace1e7c, 0xd3375fec, 0xce78a399, 0x406b2a42, 0x20fe9e35, 0xd9f385b9, 0xee39d7ab, 0x3b124e8b, 0x1dc9faf7, 0x4b6d1856, 0x26a36631, 0xeae397b2, 0x3a6efa74, 0xdd5b4332, 0x6841e7f7, 0xca7820fb, 0xfb0af54e, 0xd8feb397, 0x454056ac, 0xba489527, 0x55533a3a, 0x20838d87, 0xfe6ba9b7, 0xd096954b,
    0x55a867bc, 0xa1159a58, 0xcca92963, 0x99e1db33, 0xa62a4a56, 0x3f3125f9, 0x5ef47e1c, 0x9029317c, 0xfdf8e802, 0x04272f70, 0x80bb155c, 0x05282ce3, 0x95c11548, 0xe4c66d22, 0x48c1133f, 0xc70f86dc, 0x07f9c9ee, 0x41041f0f, 0x404779a4, 0x5d886e17, 0x325f51eb, 0xd59bc0d1, 0xf2bcc18f, 0x41113564, 0x257b7834, 0x602a9c60, 0xdff8e8a3, 0x1f636c1b, 0x0e12b4c2, 0x02e1329e, 0xaf664fd1, 0xcad18115, 0x6b2395e0, 0x333e92e1, 0x3b240b62, 0xeebeb922, 0x85b2a20e, 0xe6ba0d99, 0xde720c8c, 0x2da2f728, 0xd0127845, 0x95b794fd, 0x647d0862, 0xe7ccf5f0, 0x5449a36f, 0x877d48fa, 0xc39dfd27, 0xf33e8d1e, 0x0a476341, 0x992eff74, 0x3a6f6eab, 0xf4f8fd37, 0xa812dc60, 0xa1ebddf8, 0x991be14c, 0xdb6e6b0d, 0xc67b5510, 0x6d672c37, 0x2765d43b, 0xdcd0e804, 0xf1290dc7, 0xcc00ffa3, 0xb5390f92, 0x690fed0b,
    0x667b9ffb, 0xcedb7d9c, 0xa091cf0b, 0xd9155ea3, 0xbb132f88, 0x515bad24, 0x7b9479bf, 0x763bd6eb, 0x37392eb3, 0xcc115979, 0x8026e297, 0xf42e312d, 0x6842ada7, 0xc66a2b3b, 0x12754ccc, 0x782ef11c, 0x6a124237, 0xb79251e7, 0x06a1bbe6, 0x4bfb6350, 0x1a6b1018, 0x11caedfa, 0x3d25bdd8, 0xe2e1c3c9, 0x44421659, 0x0a121386, 0xd90cec6e, 0xd5abea2a, 0x64af674e, 0xda86a85f, 0xbebfe988, 0x64e4c3fe, 0x9dbc8057, 0xf0f7c086, 0x60787bf8, 0x6003604d, 0xd1fd8346, 0xf6381fb0, 0x7745ae04, 0xd736fccc, 0x83426b33, 0xf01eab71, 0xb0804187, 0x3c005e5f, 0x77a057be, 0xbde8ae24, 0x55464299, 0xbf582e61, 0x4e58f48f, 0xf2ddfda2, 0xf474ef38, 0x8789bdc2, 0x5366f9c3, 0xc8b38e74, 0xb475f255, 0x46fcd9b9, 0x7aeb2661, 0x8b1ddf84, 0x846a0e79, 0x915f95e2, 0x466e598e, 0x20b45770, 0x8cd55591, 0xc902de4c,
    0xb90bace1, 0xbb8205d0, 0x11a86248, 0x7574a99e, 0xb77f19b6, 0xe0a9dc09, 0x662d09a1, 0xc4324633, 0xe85a1f02, 0x09f0be8c, 0x4a99a025, 0x1d6efe10, 0x1ab93d1d, 0x0ba5a4df, 0xa186f20f, 0x2868f169, 0xdcb7da83, 0x573906fe, 0xa1e2ce9b, 0x4fcd7f52, 0x50115e01, 0xa70683fa, 0xa002b5c4, 0x0de6d027, 0x9af88c27, 0x773f8641, 0xc3604c06, 0x61a806b5, 0xf0177a28, 0xc0f586e0, 0x006058aa, 0x30dc7d62, 0x11e69ed7, 0x2338ea63, 0x53c2dd94, 0xc2c21634, 0xbbcbee56, 0x90bcb6de, 0xebfc7da1, 0xce591d76, 0x6f05e409, 0x4b7c0188, 0x39720a3d, 0x7c927c24, 0x86e3725f, 0x724d9db9, 0x1ac15bb4, 0xd39eb8fc, 0xed545578, 0x08fca5b5, 0xd83d7cd3, 0x4dad0fc4, 0x1e50ef5e, 0xb161e6f8, 0xa28514d9, 0x6c51133c, 0x6fd5c7e7, 0x56e14ec4, 0x362abfce, 0xddc6c837, 0xd79a3234, 0x92638212, 0x670efa8e, 0x406000e0,
  ];

  // S-box 3 initialization vector (hex digits of pi).
  // prettier-ignore
  static readonly KS3: number[] = [
    0x3a39ce37, 0xd3faf5cf, 0xabc27737, 0x5ac52d1b, 0x5cb0679e, 0x4fa33742, 0xd3822740, 0x99bc9bbe, 0xd5118e9d, 0xbf0f7315, 0xd62d1c7e, 0xc700c47b, 0xb78c1b6b, 0x21a19045, 0xb26eb1be, 0x6a366eb4, 0x5748ab2f, 0xbc946e79, 0xc6a376d2, 0x6549c2c8, 0x530ff8ee, 0x468dde7d, 0xd5730a1d, 0x4cd04dc6, 0x2939bbdb, 0xa9ba4650, 0xac9526e8, 0xbe5ee304, 0xa1fad5f0, 0x6a2d519a, 0x63ef8ce2, 0x9a86ee22, 0xc089c2b8, 0x43242ef6, 0xa51e03aa, 0x9cf2d0a4, 0x83c061ba, 0x9be96a4d, 0x8fe51550, 0xba645bd6, 0x2826a2f9, 0xa73a3ae1, 0x4ba99586, 0xef5562e9, 0xc72fefd3, 0xf752f7da, 0x3f046f69, 0x77fa0a59, 0x80e4a915, 0x87b08601, 0x9b09e6ad, 0x3b3ee593, 0xe990fd5a, 0x9e34d797, 0x2cf0b7d9, 0x022b8b51, 0x96d5ac3a, 0x017da67d, 0xd1cf3ed6, 0x7c7d2d28, 0x1f9f25cf, 0xadf2b89b, 0x5ad6b472, 0x5a88f54c,
    0xe029ac71, 0xe019a5e6, 0x47b0acfd, 0xed93fa9b, 0xe8d3c48d, 0x283b57cc, 0xf8d56629, 0x79132e28, 0x785f0191, 0xed756055, 0xf7960e44, 0xe3d35e8c, 0x15056dd4, 0x88f46dba, 0x03a16125, 0x0564f0bd, 0xc3eb9e15, 0x3c9057a2, 0x97271aec, 0xa93a072a, 0x1b3f6d9b, 0x1e6321f5, 0xf59c66fb, 0x26dcf319, 0x7533d928, 0xb155fdf5, 0x03563482, 0x8aba3cbb, 0x28517711, 0xc20ad9f8, 0xabcc5167, 0xccad925f, 0x4de81751, 0x3830dc8e, 0x379d5862, 0x9320f991, 0xea7a90c2, 0xfb3e7bce, 0x5121ce64, 0x774fbe32, 0xa8b6e37e, 0xc3293d46, 0x48de5369, 0x6413e680, 0xa2ae0810, 0xdd6db224, 0x69852dfd, 0x09072166, 0xb39a460a, 0x6445c0dd, 0x586cdecf, 0x1c20c8ae, 0x5bbef7dd, 0x1b588d40, 0xccd2017f, 0x6bb4e3bb, 0xdda26a7e, 0x3a59ff45, 0x3e350a44, 0xbcb4cdd5, 0x72eacea8, 0xfa6484bb, 0x8d6612ae, 0xbf3c6f47,
    0xd29be463, 0x542f5d9e, 0xaec2771b, 0xf64e6370, 0x740e0d8d, 0xe75b1357, 0xf8721671, 0xaf537d5d, 0x4040cb08, 0x4eb4e2cc, 0x34d2466a, 0x0115af84, 0xe1b00428, 0x95983a1d, 0x06b89fb4, 0xce6ea048, 0x6f3f3b82, 0x3520ab82, 0x011a1d4b, 0x277227f8, 0x611560b1, 0xe7933fdc, 0xbb3a792b, 0x344525bd, 0xa08839e1, 0x51ce794b, 0x2f32c9b7, 0xa01fbac9, 0xe01cc87e, 0xbcc7d1f6, 0xcf0111c3, 0xa1e8aac7, 0x1a908749, 0xd44fbd9a, 0xd0dadecb, 0xd50ada38, 0x0339c32a, 0xc6913667, 0x8df9317c, 0xe0b12b4f, 0xf79e59b7, 0x43f5bb3a, 0xf2d519ff, 0x27d9459c, 0xbf97222c, 0x15e6fc2a, 0x0f91fc71, 0x9b941525, 0xfae59361, 0xceb69ceb, 0xc2a86459, 0x12baa8d1, 0xb6c1075e, 0xe3056a0c, 0x10d25065, 0xcb03a442, 0xe0ec6e0e, 0x1698db3b, 0x4c98a0be, 0x3278e964, 0x9f1f9532, 0xe0d392df, 0xd3a0342b, 0x8971f21e,
    0x1b0a7441, 0x4ba3348c, 0xc5be7120, 0xc37632d8, 0xdf359f8d, 0x9b992f2e, 0xe60b6f47, 0x0fe3f11d, 0xe54cda54, 0x1edad891, 0xce6279cf, 0xcd3e7e6f, 0x1618b166, 0xfd2c1d05, 0x848fd2c5, 0xf6fb2299, 0xf523f357, 0xa6327623, 0x93a83531, 0x56cccd02, 0xacf08162, 0x5a75ebb5, 0x6e163697, 0x88d273cc, 0xde966292, 0x81b949d0, 0x4c50901b, 0x71c65614, 0xe6c6c7bd, 0x327a140a, 0x45e1d006, 0xc3f27b9a, 0xc9aa53fd, 0x62a80f00, 0xbb25bfe2, 0x35bdd2f6, 0x71126905, 0xb2040222, 0xb6cbcf7c, 0xcd769c2b, 0x53113ec0, 0x1640e3d3, 0x38abbd60, 0x2547adf0, 0xba38209c, 0xf746ce76, 0x77afa1c5, 0x20756060, 0x85cbfe4e, 0x8ae88dd8, 0x7aaaf9b0, 0x4cf9aa7e, 0x1948c25c, 0x02fb8a8c, 0x01c36ae4, 0xd6ebe1f9, 0x90d4f869, 0xa65cdea0, 0x3f09252d, 0xc208e69f, 0xb74e6132, 0xce77e25b, 0x578fdfe3, 0x3ac372e6,
  ];

  static readonly ROUNDS = 16; // number of Feistel rounds
  static readonly BLOCK_SIZE = 8; // 64-bit block
  static readonly SBOX_SK = 256; // entries per S-box
  static readonly P_SZ = BlowfishEngine.ROUNDS + 2; // 18 P-array entries

  S0: number[];
  S1: number[];
  S2: number[];
  S3: number[];
  P: number[];

  constructor() {
    this.S0 = new Array<number>(BlowfishEngine.SBOX_SK);
    this.S1 = new Array<number>(BlowfishEngine.SBOX_SK);
    this.S2 = new Array<number>(BlowfishEngine.SBOX_SK);
    this.S3 = new Array<number>(BlowfishEngine.SBOX_SK);
    this.P = new Array<number>(BlowfishEngine.P_SZ);
  }

  // Initialize the engine with a key, then run the key schedule.
  init(key: Uint8Array): void {
    this.setKey(key);
  }

  // Key schedule: seed S-boxes/P-array from pi, XOR the P-array with key material,
  // then iteratively encrypt to derive the final subkeys and S-boxes.
  setKey(key: Uint8Array): void {
    for (let i = 0; i < BlowfishEngine.SBOX_SK; i++) {
      this.S0[i] = BlowfishEngine.KS0[i]!;
      this.S1[i] = BlowfishEngine.KS1[i]!;
      this.S2[i] = BlowfishEngine.KS2[i]!;
      this.S3[i] = BlowfishEngine.KS3[i]!;
    }
    for (let i = 0; i < BlowfishEngine.P_SZ; i++) {
      this.P[i] = BlowfishEngine.KP[i]!;
    }

    const keyLength = key.byteLength;
    let keyIndex = 0;
    for (let i = 0; i < BlowfishEngine.P_SZ; i++) {
      let data = 0x00000000;
      for (let j = 0; j < 4; j++) {
        data = (data << 8) | (key[keyIndex++]! & 0xff);
        if (keyIndex >= keyLength) keyIndex = 0;
      }
      this.P[i]! ^= data;
    }

    this.processTable(0, 0, this.P);
    this.processTable(
      this.P[BlowfishEngine.P_SZ - 2]!,
      this.P[BlowfishEngine.P_SZ - 1]!,
      this.S0,
    );
    this.processTable(
      this.S0[BlowfishEngine.SBOX_SK - 2]!,
      this.S0[BlowfishEngine.SBOX_SK - 1]!,
      this.S1,
    );
    this.processTable(
      this.S1[BlowfishEngine.SBOX_SK - 2]!,
      this.S1[BlowfishEngine.SBOX_SK - 1]!,
      this.S2,
    );
    this.processTable(
      this.S2[BlowfishEngine.SBOX_SK - 2]!,
      this.S2[BlowfishEngine.SBOX_SK - 1]!,
      this.S3,
    );
  }

  // Fill a table (P-array or an S-box) by repeatedly encrypting the running (xl, xr) pair.
  processTable(xl: number, xr: number, table: number[]): void {
    const size = table.length;
    for (let s = 0; s < size; s += 2) {
      xl = this.xor(xl, this.P[0]!);
      for (let i = 1; i < BlowfishEngine.ROUNDS; i += 2) {
        xr = this.xor(xr, this.xor(this.F(xl), this.P[i]!));
        xl = this.xor(xl, this.xor(this.F(xr), this.P[i + 1]!));
      }
      xr = this.xor(xr, this.P[BlowfishEngine.ROUNDS + 1]!);
      table[s] = xr;
      table[s + 1] = xl;
      xr = xl;
      xl = table[s]!;
    }
  }

  // Feistel function: F(x) = ((S0[a] + S1[b]) XOR S2[c]) + S3[d], a..d are the 4 bytes of x.
  F(x: number): number {
    return (
      ((this.S0[x >>> 24]! + this.S1[(x >>> 16) & 0xff]!) ^
        this.S2[(x >>> 8) & 0xff]!) +
      this.S3[x & 0xff]!
    );
  }

  getBlockSize(): number {
    return BlowfishEngine.BLOCK_SIZE;
  }

  // Encrypt one 8-byte block from src[srcIndex..] into dst[dstIndex..].
  encryptBlock(
    src: Uint8Array,
    srcIndex: number,
    dst: Uint8Array,
    dstIndex: number,
  ): void {
    let xl = this.bytesTo32Bits(src, srcIndex);
    let xr = this.bytesTo32Bits(src, srcIndex + 4);
    xl ^= this.P[0]!;
    for (let i = 1; i < BlowfishEngine.ROUNDS; i += 2) {
      xr ^= this.F(xl) ^ this.P[i]!;
      xl ^= this.F(xr) ^ this.P[i + 1]!;
    }
    xr ^= this.P[BlowfishEngine.ROUNDS + 1]!;
    this.bits32ToBytes(xr, dst, dstIndex);
    this.bits32ToBytes(xl, dst, dstIndex + 4);
  }

  // Decrypt one 8-byte block from src[srcIndex..] into dst[dstIndex..].
  decryptBlock(
    src: Uint8Array,
    srcIndex: number,
    dst: Uint8Array,
    dstIndex: number,
  ): void {
    let xl = this.bytesTo32Bits(src, srcIndex);
    let xr = this.bytesTo32Bits(src, srcIndex + 4);
    xl ^= this.P[BlowfishEngine.ROUNDS + 1]!;
    for (let i = BlowfishEngine.ROUNDS; i > 0; i -= 2) {
      xr ^= this.F(xl) ^ this.P[i]!;
      xl ^= this.F(xr) ^ this.P[i - 1]!;
    }
    xr ^= this.P[0]!;
    this.bits32ToBytes(xr, dst, dstIndex);
    this.bits32ToBytes(xl, dst, dstIndex + 4);
  }

  signedToUnsigned(signed: number): number {
    return signed >>> 0;
  }

  xor(a: number, b: number): number {
    return this.signedToUnsigned(a ^ b);
  }

  // Read 4 bytes as a little-endian 32-bit unsigned integer.
  bytesTo32Bits(b: Uint8Array, i: number): number {
    return this.signedToUnsigned(
      ((b[i + 3]! & 0xff) << 24) |
        ((b[i + 2]! & 0xff) << 16) |
        ((b[i + 1]! & 0xff) << 8) |
        (b[i]! & 0xff),
    );
  }

  // Write a 32-bit integer as 4 little-endian bytes.
  bits32ToBytes(inb: number, b: Uint8Array, offset: number): void {
    b[offset] = inb;
    b[offset + 1] = inb >> 8;
    b[offset + 2] = inb >> 16;
    b[offset + 3] = inb >> 24;
  }
}

// ECB wrappers — the only Blowfish entry points used by the rest of the project.
// Data length MUST be a multiple of 8 (no padding). Each 8-byte block is processed independently.
export function blowfishEncrypt(data: Buffer, key: Buffer): Buffer {
  if (data.length % BlowfishEngine.BLOCK_SIZE !== 0)
    throw new Error("Blowfish ECB: data length must be a multiple of 8");
  const engine = new BlowfishEngine();
  engine.init(key);
  const out = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += BlowfishEngine.BLOCK_SIZE) {
    engine.encryptBlock(data, i, out, i);
  }
  return out;
}
export function blowfishDecrypt(data: Buffer, key: Buffer): Buffer {
  if (data.length % BlowfishEngine.BLOCK_SIZE !== 0)
    throw new Error("Blowfish ECB: data length must be a multiple of 8");
  const engine = new BlowfishEngine();
  engine.init(key);
  const out = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += BlowfishEngine.BLOCK_SIZE) {
    engine.decryptBlock(data, i, out, i);
  }
  return out;
}
```

### `src/crypto/NewCrypt.ts` (checksum + rolling XOR)

```typescript
export const NewCrypt = {
  // XOR of every 4-byte LE word, written into the LAST 4 bytes of the buffer: for every body size
  // this client produces the loop ends exactly at size-4. Copy this verbatim — the checksum word is
  // the final word, not a word "before the pad".
  appendChecksum(raw: Uint8Array): void {
    const size = raw.length;
    let chk = 0,
      i = 0;
    for (i = 0; i < size - 4; i += 4) {
      const w =
        raw[i] | (raw[i + 1] << 8) | (raw[i + 2] << 16) | (raw[i + 3] << 24);
      chk ^= w;
    }
    raw[i] = chk & 0xff;
    raw[i + 1] = (chk >>> 8) & 0xff;
    raw[i + 2] = (chk >>> 16) & 0xff;
    raw[i + 3] = (chk >>> 24) & 0xff;
  },

  // Reverse rolling-XOR pass used only when decrypting the Init packet.
  decXORPass(raw: Uint8Array, key: number): void {
    const size = raw.length;
    let pos = size - 12;
    let ecx = key;
    while (4 <= pos) {
      let edx =
        raw[pos] |
        (raw[pos + 1] << 8) |
        (raw[pos + 2] << 16) |
        (raw[pos + 3] << 24);
      edx ^= ecx;
      ecx -= edx;
      ecx = ecx & 0xffffffff;
      raw[pos] = edx & 0xff;
      raw[pos + 1] = (edx >>> 8) & 0xff;
      raw[pos + 2] = (edx >>> 16) & 0xff;
      raw[pos + 3] = (edx >>> 24) & 0xff;
      pos -= 4;
    }
  },
};
```

### `src/crypto/ScrambledRsaKey.ts` (unscramble the 128-byte modulus)

```typescript
// The server scrambles the modulus; unscramble in this exact order before using it for RSA.
export function unscrambleModulus(scrambled: Buffer): Buffer {
  if (scrambled.length !== 128)
    throw new Error(`RSA modulus must be 128 bytes, got ${scrambled.length}`);
  const n = Buffer.from(scrambled);
  for (let i = 0; i < 0x40; i++) n[0x40 + i] ^= n[i]; // C^-1
  for (let i = 0; i < 4; i++) n[0x0d + i] ^= n[0x34 + i]; // B^-1
  for (let i = 0; i < 0x40; i++) n[i] ^= n[0x40 + i]; // A^-1
  for (let i = 0; i < 4; i++) {
    const t = n[i];
    n[i] = n[0x4d + i];
    n[0x4d + i] = t;
  } // D^-1 swap
  return n;
}
```

### `src/crypto/RsaCrypt.ts` (encrypt credentials, RSA-1024, NO_PADDING)

```typescript
import { createPublicKey, publicEncrypt, constants } from "node:crypto";

// Plaintext is exactly 128 bytes: login at offset 0x5E (14 bytes), password at 0x6E (16 bytes).
function buildPlaintext(login: string, password: string): Buffer {
  const p = Buffer.alloc(128, 0);
  Buffer.from(login.slice(0, 14), "ascii").copy(p, 0x5e);
  Buffer.from(password.slice(0, 16), "ascii").copy(p, 0x6e);
  return p;
}

function derLen(len: number): number[] {
  if (len < 128) return [len];
  if (len < 256) return [0x81, len];
  return [0x82, (len >> 8) & 0xff, len & 0xff];
}

// Build a PKCS#1 DER public key from a raw modulus + exponent 65537.
function buildDer(modulus: Buffer): Buffer {
  const e = Buffer.from([0x01, 0x00, 0x01]); // 65537
  const m =
    modulus[0] & 0x80 ? Buffer.concat([Buffer.from([0]), modulus]) : modulus;
  const mInt = Buffer.concat([Buffer.from([0x02, ...derLen(m.length)]), m]);
  const eInt = Buffer.concat([Buffer.from([0x02, ...derLen(e.length)]), e]);
  const inner = Buffer.concat([mInt, eInt]);
  return Buffer.concat([Buffer.from([0x30, ...derLen(inner.length)]), inner]);
}

export function encryptCredentials(
  login: string,
  password: string,
  modulus: Buffer,
): Buffer {
  const der = buildDer(modulus);
  const key = createPublicKey({ key: der, format: "der", type: "pkcs1" });
  return Buffer.from(
    publicEncrypt(
      { key, padding: constants.RSA_NO_PADDING },
      buildPlaintext(login, password),
    ),
  );
}
```

### `src/crypto/LoginCrypt.ts` (login packet enc/dec)

```typescript
import { blowfishEncrypt, blowfishDecrypt } from "./Blowfish.ts";
import { NewCrypt } from "./NewCrypt.ts";

const STATIC_KEY = Buffer.from([
  0x6b, 0x60, 0xcb, 0x5b, 0x82, 0xce, 0x90, 0xb1, 0xcc, 0x2b, 0x6c, 0x55, 0x6c,
  0x6c, 0x6c, 0x6c,
]);

export class LoginCrypt {
  private key: Buffer = STATIC_KEY;
  private hasSession = false;
  setSessionKey(blowfishKey: Buffer): void {
    this.key = blowfishKey;
    this.hasSession = true;
  }
  // Init packet: static-key Blowfish decrypt → reverse rolling XOR → drop trailing 8 bytes.
  decryptInit(body: Buffer): Buffer {
    const raw = new Uint8Array(blowfishDecrypt(body, STATIC_KEY));
    const size = raw.length;
    const xor =
      raw[size - 8] |
      (raw[size - 7] << 8) |
      (raw[size - 6] << 16) |
      (raw[size - 5] << 24);
    NewCrypt.decXORPass(raw, xor);
    return Buffer.from(raw).subarray(0, size - 8);
  }
  // All packets after Init.
  decrypt(body: Buffer): Buffer {
    if (!this.hasSession) return body;
    return blowfishDecrypt(body, this.key);
  }
  // Outgoing after session key set: pad to 4, add 8 zero bytes, pad to 8, checksum, encrypt.
  encrypt(body: Buffer): Buffer {
    if (!this.hasSession) return body;
    let buf = Buffer.from(body);
    if (buf.length % 4 !== 0)
      buf = Buffer.concat([buf, Buffer.alloc(4 - (buf.length % 4))]);
    buf = Buffer.concat([buf, Buffer.alloc(8)]);
    if (buf.length % 8 !== 0)
      buf = Buffer.concat([buf, Buffer.alloc(8 - (buf.length % 8))]);
    const raw = new Uint8Array(buf);
    NewCrypt.appendChecksum(raw);
    return blowfishEncrypt(Buffer.from(raw), this.key);
  }
}
```

> The simplest correct approach: after decoding Init, call `setSessionKey(blowfishKeyFromInit)` and
> use `encrypt()` for **all** outgoing login packets (including RequestGGAuth). The session key from
> Init is what the server expects for every client→server login packet.

### `src/crypto/GameCrypt.ts` (game-server 16-byte shifting XOR — HighFive)

```typescript
// HighFive game-server 16-byte shifting XOR cipher. Key = 8-byte XOR key from CryptInit +
// fixed static tail. Enabled only when the CryptInit flag is non-zero; see HARD CONSTRAINTS #7.
const STATIC_TAIL = Buffer.from([
  0xc8, 0x27, 0x93, 0x01, 0xa1, 0x6c, 0x31, 0x97,
]);

export class GameCrypt {
  private keyIn = Buffer.alloc(16); // server -> client
  private keyOut = Buffer.alloc(16); // client -> server
  private enabled = false;
  init(xorKey: Buffer, enable: boolean): void {
    const full = Buffer.alloc(16);
    xorKey.subarray(0, 8).copy(full, 0);
    STATIC_TAIL.copy(full, 8);
    this.keyIn = Buffer.from(full);
    this.keyOut = Buffer.from(full);
    this.enabled = enable;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  decrypt(data: Buffer): Buffer {
    if (!this.enabled) return data;
    const out = Buffer.from(data);
    const size = out.length;
    let xor = 0;
    for (let i = 0; i < size; i++) {
      const enc = out[i] & 0xff;
      out[i] = (enc ^ this.keyIn[i & 15] ^ xor) & 0xff;
      xor = enc;
    }
    this.shift(this.keyIn, size);
    return out;
  }

  encrypt(data: Buffer): Buffer {
    if (!this.enabled) return data;
    const out = Buffer.from(data);
    const size = out.length;
    let enc = 0;
    for (let i = 0; i < size; i++) {
      enc = ((out[i] & 0xff) ^ this.keyOut[i & 15] ^ enc) & 0xff;
      out[i] = enc;
    }
    this.shift(this.keyOut, size);
    return out;
  }

  // Advance bytes 8..11 of the key (little-endian uint32) by the packet size.
  private shift(key: Buffer, size: number): void {
    let v = key[8] | (key[9] << 8) | (key[10] << 16) | (key[11] << 24);
    v = (v + size) >>> 0;
    key[8] = v & 0xff;
    key[9] = (v >>> 8) & 0xff;
    key[10] = (v >>> 16) & 0xff;
    key[11] = (v >>> 24) & 0xff;
  }
}
```

> **Wiring:** after CryptInit call `gameCrypt.init(xorKey, flag !== 0)` and apply it as described in
> HARD CONSTRAINTS #7. ProtocolVersion is sent raw before CryptInit.

### `src/debug/DebugTools.ts` (self-debug toolkit) — COPY VERBATIM

Copy this module as-is into the specified layout.
It depends on **nothing but `src/types.ts`**, so create it together with the scaffold, before the
crypto modules exist. The `modulus is 128 bytes` and `charCount >= 1` checks are `check(...)` calls
made from the FSM code during the socket phase — they feed the same counters and that is expected.

```typescript
import type { Artifacts } from "../types.ts";

let passed = 0;
let failed = 0;

// Truthy cond -> "[ok] name" and passed++. Falsy -> "[FAIL] name" and failed++.
export function check(name: string, cond: unknown): boolean {
  if (cond) {
    console.log(`[ok] ${name}`);
    passed += 1;
    return true;
  }
  console.log(`[FAIL] ${name}`);
  failed += 1;
  return false;
}

export function selfTestCounts(): { passed: number; failed: number } {
  return { passed, failed };
}

export function logState(from: string, to: string): void {
  console.log(`[STATE] ${from} -> ${to}`);
}

export function assertState<T>(actual: T, expected: T, ctx: string): void {
  if (actual !== expected) {
    throw new Error(`bad state in ${ctx}: expected ${String(expected)}, got ${String(actual)}`);
  }
}

// The single final report. status is PASS only when nothing failed and no error was passed in.
export function report(statePath: string[], artifacts: Artifacts, notes?: string): void {
  const total = passed + failed;
  const status = failed === 0 && !notes ? "PASS" : "FAIL";
  const arts = Object.entries(artifacts)
    .map(([k, v]) => `${k}=${v}`)
    .join(" ");
  console.log("=== REPORT ===");
  console.log(`status: ${status}`);
  console.log(`self-tests: ${passed}/${total}`);
  console.log(`state-path: ${statePath.join(" -> ")}`);
  console.log(`artifacts: ${arts}`);
  console.log(`notes: ${notes ?? ""}`);
}

export const DebugTools = { check, selfTestCounts, logState, assertState, report };
```

> **`notes` is the failure channel, not a log line.** `report()` prints `status: PASS` only when
> `failed === 0` **and** `notes` is empty — passing an informational string ("kept alive 60s")
> silently turns a successful run into `FAIL`. On success call `report(statePath, artifacts)` with
> no third argument; put only the first failing assertion or error message in `notes`.

> **`assertState` guards transitions, never incoming packets.** Use it to assert the state a
> handler runs in on the happy path. Do **not** use it to reject an unexpected opcode: out-of-order
> and unknown packets are legitimate here and are handled by the tolerance rule in `### PART B`.
> An `assertState` used as a packet filter turns every documented edge case (skipped `GGAuth`,
> skipped `CharSelected`) into a crash.

### `src/crypto/selfTests.ts` (crypto self-tests) — COPY VERBATIM

Run **both** functions once at startup, **before any socket I/O**. They live next to the crypto they
exercise and report through `check(...)`, so they feed the same counters the final report prints.

The suites contain 12 checks across Blowfish, LoginCrypt, and GameCrypt. A **round-trip** (`decrypt(encrypt(x)) === x`) verifies that the two
directions agree — it stays green under any *symmetric* transcription error, which is exactly how a
broken Blowfish reaches a live socket. A **KAT** (known-answer vector) compares against the hex the
reference implementation produces for a specific input. On a KAT failure, compare the code and
inputs with the listings, then diagnose the discrepancy if the copy matches. Keep the expected hex intact.

```typescript
import { blowfishEncrypt, blowfishDecrypt } from "./Blowfish.ts";
import { LoginCrypt } from "./LoginCrypt.ts";
import { GameCrypt } from "./GameCrypt.ts";
import { check } from "../debug/DebugTools.ts";

// Two kinds of assertion live here:
//   * round-trip  — decrypt(encrypt(x)) === x. Stays GREEN under any symmetric mistake.
//   * KAT         — a known-answer vector produced by the reference implementation.
// On a red KAT, compare the implementation and test inputs with the prompt.
// Keep the expected hex intact.

export function runLoginCryptoSelfTests(): void {
  const key = Buffer.from("0123456789abcdef", "ascii"); // 16 bytes
  const block = Buffer.from("deadbeefdeadbeef", "ascii"); // 16 bytes = two ECB blocks
  const bf = blowfishEncrypt(block, key);
  check("blowfish round-trip", blowfishDecrypt(bf, key).equals(block));
  check("blowfish KAT", bf.toString("hex") === "c098ec6e4364c276c098ec6e4364c276");

  const lc = new LoginCrypt();
  lc.setSessionKey(key);
  const body = Buffer.from([0x07, 0x01, 0x02, 0x03, 0x04, 0x05]);
  const enc = lc.encrypt(body);
  const restored = lc.decrypt(enc);
  check("logincrypt round-trip", restored.subarray(0, body.length).equals(body));
  check("logincrypt KAT", enc.toString("hex") === "98aaaa188a3f0106b6f859365480d8bd");

  // decryptInit over a deterministic body: raw[i] = (i * 7 + 3) & 0xff, 184 bytes.
  // Not a real Init packet — it pins static-key Blowfish + decXORPass + the 8-byte drop.
  const initBody = Buffer.alloc(184);
  for (let i = 0; i < initBody.length; i++) initBody[i] = (i * 7 + 3) & 0xff;
  const init = new LoginCrypt().decryptInit(initBody);
  check(
    "decryptinit KAT",
    init.length === 176 &&
      init.subarray(0, 16).toString("hex") === "937c56202ef327c88bd224462069e0d9",
  );
}

export function runGameCryptoSelfTests(): void {
  const xorKey = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]); // 8-byte key from CryptInit

  const a = new GameCrypt();
  const b = new GameCrypt();
  a.init(xorKey, true);
  b.init(xorKey, true);
  const m1 = Buffer.from([0x2b, 0x10, 0x20, 0x30, 0x40, 0x50]);
  const c1 = a.encrypt(Buffer.from(m1));
  check("game-xor KAT", c1.toString("hex") === "2a381b2f6a3c");
  check("game-xor round-trip", b.decrypt(c1).equals(m1));
  const m2 = Buffer.from([0x11, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07]);
  const c2 = a.encrypt(Buffer.from(m2));
  // The key shifts by the size of every processed packet: the 2nd vector differs from the 1st.
  check("game-xor KAT (2nd packet)", c2.toString("hex") === "1013121514171619");
  check("game-xor round-trip (2nd packet)", b.decrypt(c2).equals(m2));

  // A 20-byte packet is the only vector that exercises all 16 key bytes, the static tail
  // included: for a body shorter than 9 bytes, key[8..15] is never reached.
  const d = new GameCrypt();
  const e = new GameCrypt();
  d.init(xorKey, true);
  e.init(xorKey, true);
  const m3 = Buffer.alloc(20);
  for (let i = 0; i < m3.length; i++) m3[i] = (i * 3 + 1) & 0xff;
  const c3 = d.encrypt(Buffer.from(m3));
  check(
    "game-xor KAT (static tail)",
    c3.toString("hex") === "0006020c04120618c9f27e5dd99d873e0e380c32",
  );
  check("game-xor round-trip (static tail)", e.decrypt(c3).equals(m3));

  const c = new GameCrypt();
  c.init(xorKey, false);
  const plain = Buffer.from([0xaa, 0xbb, 0xcc]);
  check("game-xor disabled passthrough", c.encrypt(Buffer.from(plain)).equals(plain));
}
```

### `src/selftest.ts` — COPY VERBATIM

The crypto gate on its own. `npm run selftest` runs every round-trip and every KAT and opens no
socket, so "crypto green before any socket I/O" can be verified **before `index.ts` exists** —
which is the order `## REUSABLE CODE` demands. `index.ts` keeps its own self-test call; this file
does not replace it.

```typescript
import {
  runLoginCryptoSelfTests,
  runGameCryptoSelfTests,
} from "./crypto/selfTests.ts";
import { selfTestCounts } from "./debug/DebugTools.ts";

runLoginCryptoSelfTests();
runGameCryptoSelfTests();
const { passed, failed } = selfTestCounts();
console.log(`self-tests: ${passed}/${passed + failed}`);
if (failed !== 0) process.exit(1);
```

A green gate prints `self-tests: 12/12` here — the 12 crypto checks and nothing else. The two
socket-phase `check(...)` calls described below fire only during a real run, which is how
`npm run dev` reaches `14/14`.

Final report format printed by `report(...)`:

```
=== REPORT ===
status: PASS | FAIL
self-tests: <passed>/<total>
state-path: IDLE -> ... -> <final>
artifacts: <key=value diagnostic fields>
notes: <first failing assertion / error, if any>
```

`artifacts` has a **fixed minimum set of keys on PASS**. Print these as space-separated
`key=value` pairs in this order: `gameHost`,
`gamePort`, `serverId`, `charCount`, `ggSkipped` (`true`/`false`), `encryptionFlag`,
`pingsAnswered`. Use `String(input.ggSkipped)` to store the flag in `Artifacts`. Extra keys may
follow. On FAIL, collected fields are optional. A failure before collecting
any artifacts prints an empty `artifacts:` line. Keep credentials and session data that can
authenticate requests out of every report.

`statePath` is initialized by `index.ts` as `["IDLE"]`. Append each state on entry. For example,
an early `UserInfo` produces `WAIT_CHAR_SELECTED -> IN_GAME` without `WAIT_USER_INFO`. Run
`runLoginCryptoSelfTests()` + `runGameCryptoSelfTests()` (imported from `crypto/selfTests`) once at
startup, **before any socket I/O**. **If any of them fails — round-trip or KAT — stop and print the
report**; do not open sockets over red crypto.

Exactly two more `check(...)` calls fire later, during the socket phase, and they feed the same
`self-tests: X/Y` counter: `check('modulus is 128 bytes', unscrambledModulus.length === 128)` once
the modulus is unscrambled (`unscrambleModulus` already throws on a wrong length, so this one only
records the fact) and `check('charCount >= 1', charCount >= 1)` after `CharSelectInfo`. Those two
are the whole list — do not invent further runtime checks, and do not move the crypto ones into the
socket phase. A full green run therefore prints `self-tests: 14/14`.

---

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

## PACKET PIPELINE

Framing, crypto and parsing meet in exactly one place. Get this wrong and every field reads two
bytes off — which looks exactly like broken crypto and sends you to the wrong part of
`## TROUBLESHOOTING`.

**Receive.** `Connection.onPacket(frame)` hands you the **whole frame, length prefix included**:

```typescript
// frame = [uint16LE size][body], where body is encrypted-or-plain per the table below
const body = frame.subarray(2);     // 1. the size field is never encrypted - drop it
const plain = decryptBody(body);    // 2. stage-specific, see the table
const r = new PacketReader(plain);  // 3. parse from the START of the body
const opcode = r.readUInt8();       // 4. "Off 0" in PROTOCOL REFERENCE is THIS byte
```

| Stage | Which packet            | `decryptBody` is                                          |
| ----- | ----------------------- | --------------------------------------------------------- |
| Login | while waiting for `Init` | `loginCrypt.decryptInit(body)`                            |
| Login | after accepting `Init`  | `loginCrypt.decrypt(body)` with the installed session key |
| Game  | before initialization, including `CryptInit` | plaintext, bypass `GameCrypt` |
| Game  | after initialization    | `gameCrypt.decrypt(body)` (identity when the flag is 0) |

**Send.** Build the body with `PacketWriter` — opcode + payload, **no length** — encrypt it, then
hand it to `send()`, which prepends the length itself:

```typescript
const body = new PacketWriter().writeUInt8(OPCODES.game.out.AuthRequest)/* … */.toBuffer();
conn.send(gameCrypt.encrypt(body)); // send() writes [uint16LE body.length + 2][body]
```

Invariants, in the order they are usually broken:

- The 2-byte length is **never** encrypted, in either direction, in either stage. It is measured on
  the encrypted body.
- Every offset in `## PROTOCOL REFERENCE` is counted from the opcode byte = 0, i.e. from the
  **decrypted body** — never from the frame.
- `Connection.send()` prepends the length. Doing it yourself gives a double prefix, and the server
  drops you without a word.
- Blowfish is ECB without padding: any body handed to it must be a multiple of 8. A login body that
  is not (`body.length % 8 !== 0`) is a framing bug — fail with that length in `notes` rather than
  letting `blowfishDecrypt` throw.
- A client extended packet carries its `uint16LE` sub-opcode **inside** the body:
  `[0xD0][uint16LE sub][payload]`. A server extended packet arrives as `[0xFE][uint16LE sub][…]`.
- **Decrypt every encrypted body exactly once in arrival order, including ignored packets.**
  `GameCrypt` advances its receive key for each decrypted body and its send key for each encrypted
  body. Dispatch or drop only after the receive step. Redispatch an already-decoded packet directly.

---

## TIMEOUTS & LIVENESS

Every wait in this client is bounded, so a mistake surfaces as a named failure in seconds instead
of a silent 60-second hang. These numbers are part of the spec — use them as written.

| Wait                                        | Budget | On expiry                                      |
| ------------------------------------------- | ------ | ---------------------------------------------- |
| TCP connect (each of the two connections)   | 10 s   | FAIL, `notes = connect timeout <host>:<port>`  |
| `WAIT_*` states other than `WAIT_GG_AUTH`    | 15 s   | FAIL, `notes = timeout in <state>`             |
| `WAIT_GG_AUTH` specifically                 | 3 s    | **not** a failure — see below                  |
| reaching `IN_GAME`                         | 45 s   | FAIL, `notes = watchdog: <last state>`         |
| keepalive after `IN_GAME`                   | 60 s   | success: close the socket, report PASS, exit 0 |

- **`WAIT_GG_AUTH` has its own exit rule.** After `RequestGGAuth`, wait up to 3 s for
  `GGAuth 0x0B`. Route a real response, silence, and an unexpected opcode through one transition
  that enters `WAIT_LOGIN_OK` and sends `RequestAuthLogin`. Pass the received response when present,
  including `0`, and set `ggSkipped = false`. For silence or an unexpected opcode, set
  `ggSkipped = true` and send response `0`. After sending, redispatch any unexpected packet once
  in `WAIT_LOGIN_OK` using its already-decoded body. This overrides the unknown-packet rule in
  `WAIT_GG_AUTH` and lets a triggering `LoginFail` reach the normal failure handler.
- **The per-state 15 s budget is a no-progress timer, not a deadline.** Restart it on every frame
  the client successfully parses in that state — an unknown packet it drops and a ping it answers
  included. Only 15 s of total silence is a timeout. A loaded server can take well over 15 s to get
  from `EnterWorld` to `UserInfo` while sending traffic the whole time; that is a healthy
  connection, not a failure.
- **The 45 s watchdog bounds entry into the world.** Start it at the beginning of `main()` and
  pass its abort signal to both stages. On expiry, abort the active stage with the named watchdog
  error. When the game stage prints `IN_GAME`, call `onInGame` synchronously so `index.ts` can clear
  the watchdog before keepalive.
- The 60 s keepalive starts when `IN_GAME` is printed. A disconnect before the window completes
  is a FAIL, including after the 45 s watchdog has been cleared.
- Settle each stage promise exactly once. Reject on abort, timeout, an explicit server failure, or
  `onClose` before the stage succeeds. `Connection` logs socket errors and signals the FSM
  through `onClose`. Mark the stage terminal before closing its socket so the resulting close
  event cannot replace the outcome. Clear stage timers and remove the abort listener on every exit.
  Clear the watchdog in `index.ts` on every final exit.

---

## PROTOCOL REFERENCE (field-by-field)

Field types: `C`=uint8 (1), `H`=uint16LE (2), `D`=int32LE (4), `Q`=int64LE (8), `S`=UTF-16LE
null-terminated string, `b[n]`=`n` raw bytes.

### PART A — LOGIN SERVER

Flow: `Init → RequestGGAuth → GGAuth → RequestAuthLogin → LoginOk → RequestServerList →
ServerList → RequestServerLogin → PlayOk`.

`LoginClient` FSM states: `WAIT_INIT → WAIT_GG_AUTH → WAIT_LOGIN_OK → WAIT_SERVER_LIST →
WAIT_PLAY_OK`. Log every transition via `logState`; `assertState` guards the transition, never the
incoming opcode (see the note under `### src/debug/DebugTools.ts`). Decode every frame through
`## PACKET PIPELINE` and bound every wait per `## TIMEOUTS & LIVENESS`. Tolerate up to 10 unknown
packets per entry into a state here too — the counter resets on every transition: log the opcode and
drop it; the 11th within one entry is a FAIL with the opcode and the state in `notes`. The one place
this rule yields is `WAIT_GG_AUTH`, where the 3 s rule of `## TIMEOUTS & LIVENESS` takes
precedence: a non-`0x0B` packet there is not an unknown packet to drop, it is the signal that GG was
skipped.

**Init (← `0x00`)** starts the login handshake and uses `LoginCrypt.decryptInit`. After decrypting, read:

| Off | Type   | Field                                                 |
| --- | ------ | ----------------------------------------------------- |
| 0   | C      | opcode `0x00`                                         |
| 1   | D      | sessionId                                             |
| 5   | D      | protocol revision                                     |
| 9   | b[128] | scrambled RSA modulus → run `unscrambleModulus`       |
| 137 | b[16]  | unknown (skip)                                        |
| 153 | b[16]  | **Blowfish session key** → `LoginCrypt.setSessionKey` |

Call `setSessionKey` **while still handling `Init`**, before anything is sent. Every client→server
login packet from `RequestGGAuth` onwards is Blowfish-encrypted with that key; a key installed one
packet too late means the first outgoing packet leaves in clear text and the server drops you.

**RequestGGAuth (→ `0x07`)**: `C 0x07` + `D sessionId` + `b[16]` GG constants
(`0x00000123, 0x00004567, 0x000089AB, 0x0000CDEF` as four `D`, i.e. the bytes
`23 01 00 00 67 45 00 00 ab 89 00 00 ef cd 00 00`) + `b[19]` zeros — a 40-byte body before
encryption. Many servers skip GGAuth entirely and answer with **silence**: the 3-second rule in
`## TIMEOUTS & LIVENESS` is how you leave `WAIT_GG_AUTH`.

**GGAuth (← `0x0B`)**: `C 0x0B` + `D response` (keep `response`).

**RequestAuthLogin (→ `0x00`)**: `C 0x00` + `b[128]` = `encryptCredentials(username, password,
unscrambledModulus)` + `D ggResponse` + the fixed 43-byte GG block:

```
23 01 00 00 67 45 00 00 ab 89 00 00 ef cd 00 00 08 00 00 00
00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00
```

**LoginOk (← `0x03`)**: `C 0x03` + `D loginOkId1` + `D loginOkId2`. (`LoginFail 0x01` + `C reason`
means stop.)

**RequestServerList (→ `0x05`)**: `C 0x05` + `D loginOkId1` + `D loginOkId2` + `D 0x04000000`.
The last field is the `int32LE` **value** `0x04000000`, which puts the bytes `00 00 00 04` on the
wire — write the value, not the dump. Example body before encryption, with
`loginOkId1 = 0x11111111` and `loginOkId2 = 0x22222222`: `05 11111111 22222222 00000004`
(13 bytes). `RequestServerLogin` with `serverId = 2` is `02 11111111 22222222 02` (10 bytes). The
2-byte length prefix is added by `send()` **after** `LoginCrypt.encrypt` has padded the body, so it
is larger than these numbers.

**ServerList (← `0x04`)**: `C 0x04` + `C serverCount` + `C 0x00`, then `serverCount` records:
`C id` + `b[4] ip` + `D port` + `C ageLimit` + `C pvp` + `H online` + `H maxPlayers` +
`C status` + `D 0` + `C 0`. **Each record is exactly 21 bytes** — if the reader sits anywhere else
after one record, the whole rest of the list is garbage. Pick the record where
`id == L2_SERVER_ID`; if nothing matches, that is a FAIL listing the ids you did find in `notes` —
never silently fall back to the first record.

`b[4] ip` are the four octets in order, so
`gameHost = ip[0] + "." + ip[1] + "." + ip[2] + "." + ip[3]`. The little-endian rule of HARD
CONSTRAINTS #2 covers integers, **not** these four bytes: read them with `readBytes(4)`, never as a
`D`, or the address comes out reversed.

`gamePort` is the record's `D port` when it is in the TCP port range 1–65535. Otherwise use
`L2_GAME_PORT`. A truncated record fails parsing.

`L2_GAME_IP` is an **optional** escape hatch for `gameHost`: when it is set and non-empty, use it
instead of the record's ip and log that you overrode it. Test and private servers often advertise
`127.0.0.1` or an internal address in their server list, which is unreachable from wherever this
client actually runs, and without an override such a run has no way to finish. When `L2_GAME_IP` is
unset — the normal case — the record's ip wins and there is still no other fallback.

**RequestServerLogin (→ `0x02`)**: `C 0x02` + `D loginOkId1` + `D loginOkId2` + `C serverId`.

**PlayOk (← `0x07`)**: `C 0x07` + `D playOkId1` + `D playOkId2`. (`PlayFail 0x06` means stop.)

The four session ids are read with `readInt32LE` and written back with `writeInt32LE` —
`PacketReader`/`PacketWriter` have no unsigned 32-bit helpers, on purpose. The bits round-trip
exactly, which is all the server cares about, so an id may legitimately appear as a **negative**
number in memory. Keep the session ids out of logs and artifacts. Do not use a hand-rolled unsigned
read, which is how a correct value becomes a wrong one.

**Carry forward to the game stage:** `loginOkId1`, `loginOkId2`, `playOkId1`, `playOkId2`,
the resolved `gameHost`/`gamePort`, and `ggSkipped` (false when `GGAuth` was received).
Close the login connection. `index.ts` adds the configured username to form `GameInput` and
passes it in memory.

### PART B — GAME SERVER (flag-driven 16-byte shifting XOR)

> Connect to the game host/port. ProtocolVersion is sent raw; after CryptInit apply game encryption
> per HARD CONSTRAINTS #7.

Flow: `→ ProtocolVersion | CryptInit ← | → AuthRequest | CharSelectInfo ← | → CharacterSelected |
CharSelected ← | → RequestKeyMapping + EnterWorld | UserInfo ← ⇒ IN_GAME | (loop) ping/pong`.

`GameClient` FSM states: `WAIT_CRYPT_INIT → WAIT_CHAR_LIST → WAIT_CHAR_SELECTED →
WAIT_USER_INFO → IN_GAME`. Log every transition via `logState`; `assertState` guards the transition,
never the incoming opcode. Decode every frame through `## PACKET PIPELINE` and bound every wait per
`## TIMEOUTS & LIVENESS`.

**Unknown packets.** The server sends plenty of packets this client has no use for, and it sends
them in **every** state — not only around character selection. Decrypt the body, log the opcode,
drop it. The budget is **10 unknown packets per entry into a state**: the counter resets on every
transition, so a state entered twice gets a fresh 10. The 11th within one entry is a FAIL carrying
that opcode and the state in `notes`.

Two states are **exempt from the counter entirely**: `WAIT_USER_INFO` and `IN_GAME`. Between
`EnterWorld` and `UserInfo` a HighFive server routinely sends dozens of packets this client
ignores (quest list, SSQ info, macro list, skill list, `0xFE` sub-packets), so a budget of 10 there
would fail a correct client against a correct server. In those two states drop every unexpected
packet silently and do not count it.

A ping is **never** an unknown packet: answer it per the keepalive rule below, in any state from
`WAIT_CRYPT_INIT` onwards, and do not count it.

Dropping a body **before** decrypting it desynchronizes `GameCrypt` for the rest of the session —
see the last invariant in `## PACKET PIPELINE`.

**ProtocolVersion (→ `0x0E`)**: `C 0x0E` + `D L2_PROTOCOL`. Sent immediately on connect, **raw**
(no game encryption yet). Complete frame for protocol 267: `07 00 0e 0b 01 00 00`.

**CryptInit (← `0x2E`)** initializes encryption. Read the key at the specified offset to keep the
cipher synchronized. Handle any earlier pings as plaintext.
Offsets in the **body** (after `frame.subarray(2)`; this body is **not** encrypted):

| Off | Type   | Field                                                           |
| --- | ------ | --------------------------------------------------------------- |
| 0   | C      | opcode `0x2E`                                                   |
| 1   | C      | status (zero rejects the protocol)                              |
| 2   | b[8]   | `xorKey` → `gameCrypt.init(xorKey, …)`                          |
| 10  | D      | `encryptionFlag` (non-zero ⇒ enable the cipher)                  |
| 14  | …      | rest, ignore                                                    |

Complete frame for `status = 1`, `xorKey = 01..08` and flag `1` — a 14-byte body in a 16-byte
frame: `1000 2e 01 0102030405060708 01000000`. Call
`gameCrypt.init(xorKey, encryptionFlag !== 0)` and apply encryption per HARD CONSTRAINTS #7.

Parse this plaintext body and fail if the status is zero before calling `init`. When encryption is
enabled, the first encrypted body sent by the client is `AuthRequest`.

**AuthRequest (→ `0x2B`)** — encrypted only when the CryptInit flag was non-zero (see HARD CONSTRAINTS
#7): `C 0x2B` + `S username` + `D playOkId2` + `D playOkId1` + `D loginOkId1` + `D loginOkId2`.
HighFive has no trailing language field. Example frame for username `qwerty`,
`loginOkId1/2 = 0x11111111/0x22222222`, `playOkId1/2 = 0x33333333/0x44444444` and encryption flag
`0`: `2100 2b 710077006500720074007900 0000 44444444 33333333 11111111 22222222` — a 31-byte body
in a 33-byte frame. With the flag non-zero the same body is XOR-encrypted and only the length
prefix stays readable.

**CharSelectInfo (← `0x09`)**: `C 0x09` + `D charCount` + per-character data. You only need to
confirm `charCount >= 1` (through `check`) and log the count — do not parse the per-character
block. `L2_CHAR_SLOT` is sent as configured; this client does not validate it against `charCount`.

**CharacterSelected (→ `0x12`)**: `C 0x12` + `D L2_CHAR_SLOT` + `b[14]` zeros.
(The 14 zero bytes are required.) Complete frame for slot 0 with encryption flag `0`:
`1500 12 00000000 0000000000000000000000000000` — a 19-byte body in a 21-byte frame.

**CharSelected confirm (← `0x0B`)**: just the opcode (and char details you can ignore). Some servers
skip this and jump straight to UserInfo — handle both:

- **`0x0B` arrives:** send the enter-world sequence below, move to `WAIT_USER_INFO`, wait for `0x32`.
- **`0x32` arrives instead**, while still in `WAIT_CHAR_SELECTED`: send the enter-world sequence,
  then treat **this same packet** as the `UserInfo` you were going to wait for — print `IN_GAME`
  and go straight to `IN_GAME`. Do **not** afterwards wait for another `0x32`: there will not be
  one, and the 15 s budget of `WAIT_USER_INFO` would expire on a perfectly healthy connection.

Either way the enter-world sequence is sent **at most once per run** — guard it with a flag.

**EnterWorld sequence (→):** send `RequestKeyMapping` as the extended packet `0xD0 0x0021`, then
`EnterWorld 0x11` + `b[104]` zeros (the 104 zero bytes are mandatory). Each of the two is sent **at
most once per run**. Complete frames with encryption flag `0`: `RequestKeyMapping` = `0500 d0 2100`
(3-byte body, 5-byte frame — the sub-opcode is a `uint16LE`, hence `2100` and not `21`);
`EnterWorld` = `6b00 11` followed by 104 zero bytes (105-byte body, 107-byte frame).

**UserInfo (← `0x32`)**: the character is now in the world. **Print `IN_GAME`.** You don't need to
parse its fields for this task.

**Keepalive — NetPingRequest (← `0xD3` or `0xFE 0x00D3`) / NetPing pong (→ `0xA8`):** in
**every** state from `WAIT_CRYPT_INIT` onwards, route the plain opcode (`C 0xD3` + `D pingId`) and the
server-extended form (`C 0xFE` + `H 0x00D3` + `D pingId`) to one reply handler before unknown-packet
accounting. Consume the extended sub-opcode before reading the ID. Use the shared send path to keep
replies plaintext before `CryptInit` and honor the flag afterward. Increment `pingsAnswered` once
per reply. The NetPing body is
`C 0xA8` + `D pingId` + `D 0x00000000` + `D 0x00080000` — a **13-byte body, 15 bytes on the wire**
once `send()` has prepended the length. Complete frame for `pingId = 1` with encryption flag `0`:
`0f00 a8 01000000 00000000 00000800` (the trailing field is the `int32LE` value `0x00080000`, i.e.
the byte sequence `00 00 08 00`). Keep the process alive for the 60 s of
`## TIMEOUTS & LIVENESS`, then close and exit 0.

---

## TROUBLESHOOTING (common failure modes)

- **`npm run dev` dies before printing anything.** Module format. `SyntaxError: Cannot use import
  statement outside a module` calls for checking `"type": "module"` in `package.json`.
  For `ERR_MODULE_NOT_FOUND` on an existing file, check explicit `.ts` specifiers in the source.
  If the failure occurs only in `dist/`, check both import-extension compiler options and parse
  the emitted imports as described in [Acceptance checks](#acceptance-checks).
- **Native type-stripping rejects source syntax.** Check for enums, namespaces, or constructor
  parameter properties. Use the forms under [Project setup](#project-setup).
- **`tsc` fails with TS1484 "is a type and must be imported using a type-only import".**
  `verbatimModuleSyntax` is on and `src/types.ts` exports only types. Write
  `import type { Config } from "../types.ts";` — the `type` keyword is mandatory in every module
  that touches a shared type. See the note under `### tsconfig.json`.
- **A KAT is red but its round-trip is green.** Compare the implementation and test inputs with
  `## REUSABLE CODE`. Preserve the expected hex and require all 12 checks before socket access.
- **Blowfish decodes as garbage / round-trip fails.** Verify
  `blowfishDecrypt(blowfishEncrypt(x, k), k).equals(x)` before any socket I/O. Use pure TypeScript
  (no `node:crypto`), 8-byte blocks, ECB, no padding.
- **Init won't decode.** Static-key Blowfish decrypt → `decXORPass` → drop the last 8 bytes. No
  checksum on Init.
- **LoginFail right after AuthLogin.** RSA: unscramble modulus, use `RSA_NO_PADDING`, 128-byte
  plaintext with login at `0x5E` and password at `0x6E` (ASCII).
- **Checksum mismatch / server drops you on login.** Outgoing login packets: pad to 4 bytes, append
  8 zero bytes, pad to 8, write the XOR checksum into the **last 4 bytes** of the padded body, then
  Blowfish-encrypt. Length prefix is measured on the encrypted body.
- **Wrong opcodes / nothing happens on the game server.** You used the textbook L2 opcodes. Use the
  HighFive OPCODE MAP exactly (ProtocolVersion `0x0E`, CryptInit `0x2E`, AuthRequest `0x2B`, …).
- **AuthRequest rejected.** Key order is `playOkId2, playOkId1, loginOkId1, loginOkId2`. No trailing
  language field.
- **CharacterSelected ignored.** You must append exactly 14 zero bytes after the slot index.
- **No UserInfo after EnterWorld / silent disconnect.** You forgot the 104 bytes of padding, or you
  skipped RequestKeyMapping. HighFive enter-world = RequestKeyMapping (`0xD0 0x0021`) then EnterWorld
  `0x11` + `b[104]` zeros.
- **Game packets look scrambled.** Verify `gameCrypt.init(xorKey, flag !== 0)` and
  `decrypt(encrypt(x)).equals(x)`. Static key tail: `c8 27 93 01 a1 6c 31 97`. See HARD CONSTRAINTS
  #7 for flag behavior.
- **Connection closes near the end of keepalive.** Measure from `IN_GAME` and check the final report.
  After 60 s of successful keepalive, the client closes the socket and reports `PASS`. If the server
  closes it before the deadline, check whether each received `0xD3` or `0xFE 0x00D3` got the expected
  `0xA8` pong (13-byte body, 15-byte frame).
- **`send()` writes garbage / server rejects frames.** `Connection.send(body)` expects the body
  WITHOUT the 2-byte length prefix and prepends it internally. Do not prepend the length yourself.
- **The opcode is wrong and every field is shifted by two bytes.** You parsed the frame instead of
  the body. `onPacket` delivers the length prefix too: `frame.subarray(2)` first, decrypt, then read
  from offset 0. See `## PACKET PIPELINE`.
- **The game stream decodes for a few packets and then turns to noise.** Check that each encrypted
  incoming body advances the receive key exactly once, including bodies ignored by the current state.
- **The run hangs with no further output.** Check the inactivity timers, the special
  `WAIT_GG_AUTH` rule, the watchdog before `IN_GAME`, and stage cleanup. A server close
  before the active stage succeeds must reject that stage.
- **The process never exits after the keepalive.** A timer is still armed. Clear the per-state
  timeout, the watchdog and the keepalive timer before resolving.
- **The game host is unreachable / looks reversed.** The `b[4] ip` of a `ServerList` record is four
  octets in order, not an `int32LE`. Read it with `readBytes(4)`.
- **Everything worked but the report says `FAIL`.** `report()` returns `FAIL` whenever `notes` is
  non-empty. Pass `notes` only for an actual failure.
- **Duplicate EnterWorld warning.** If `UserInfo` arrives before `CharSelected`, guard the enter-world
  sequence so it runs at most once.
- **`timeout in WAIT_USER_INFO` although the character clearly entered the world.** Either `0x32`
  arrived while you were still in `WAIT_CHAR_SELECTED` and you went on to wait for a *second* one —
  that packet **was** the `UserInfo` (see `### PART B`) — or your per-state timer is a deadline
  instead of a no-progress timer: it must restart on every frame parsed in the state, dropped and
  ping frames included.
- **`unknown packet budget exhausted in WAIT_USER_INFO`.** That state is exempt from the counter;
  a HighFive server sends dozens of ignorable packets between `EnterWorld` and `UserInfo`.
- **The game stream is noise from the very first packet after `CryptInit`.** Check that the key
  starts after the status byte and that the cipher is initialized only after parsing the plaintext
  `CryptInit`.
- **Connection closes before the active stage succeeds.** Reject the stage promise and let
  `index.ts` report `FAIL`. This includes a game disconnect before keepalive completes.

### Synthetic Init fixtures

Use a protocol-valid Init body for socket-free login dispatch tests that enter through `WAIT_INIT`.
The unchanged Init KAT in `src/crypto/selfTests.ts` exercises decryption and decodes to opcode
`0x93`. Feeding it to the login FSM produces an unexpected-opcode drop and can end in
`timeout in WAIT_INIT`.

Build the fixture with opcode `0x00` and a synthetic modulus in the [Init field layout](#part-a--login-server).
When constructing the encrypted fixture, invert `decryptInit` using the rolling XOR and static-key
Blowfish encryption. When writing the XOR words in decryption order from the stored accumulator,
update it by subtracting the plaintext word with 32-bit wraparound. Validate the scrambled modulus
by unscrambling it back to the synthetic modulus. Assert that `decryptInit` reproduces the full
expected plaintext before sending the framed fixture through the stub.

---

## FINAL DELIVERABLE

A complete, compiling client. `npm run typecheck` is clean. Running `npm run dev` with live settings
passes every crypto self-test and KAT before opening sockets, connects
end-to-end, prints `IN_GAME`, answers pings for 60 s, prints exactly one `=== REPORT ===` with
`status: PASS`, and exits 0. A failure of any kind ends the same way within the budgets of
`## TIMEOUTS & LIVENESS`: one report, `status: FAIL`, non-zero exit — never a hang. No extra
features.

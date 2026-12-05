# PLAN — Headless Lineage 2 HighFive Build Benchmark

Give the agent this instruction from the repository root.

> Follow `PLAN.md` in From Scratch Lite mode with `tool-policy: fixed`. Build the client, obtain
> independent review, and report the build and live connection results. Live acceptance uses the
> repository `.env` to authenticate to its configured login server and the selected game server.

This benchmark measures whether an LLM can build a minimal Node.js and TypeScript client for
HighFive protocol `267` that logs in, selects a character, enters the world, and remains connected
for the live entry dwell defined below. The agent creates the client files, installs dependencies,
runs the checks, waits for the results, and fixes reproducible defects within the run. Deliver the
client directory and a report with measured results.

`PLAN.md` is the index and the source of precedence. The stage and specification files under
[`docs/`](docs/) are normative parts of this plan. If this file and a stage or specification file
disagree, `PLAN.md` wins. `PLAN.md` takes precedence over `README.md` and `.claude/`.

## Benchmark modes

| Mode | What it measures | How to run it |
| --- | --- | --- |
| **From Scratch, self-contained plan** | Implementation from a single task and coordination of subagents | Give the agent this file and follow the [full role sequence](docs/stages/full-roles.md). Use `tool-policy: generated` as the control. |
| **From Scratch Lite — fixed tools** (default) | Implementation with one executor, automated checks, and one independent pre-network review; tool authoring is not measured | Copy compatible [`benchmark-tools/`](benchmark-tools/README.md) and follow the [stage order](#stage-order) without synthetic runs. Record `tool-policy: fixed`. |
| **From Scratch Lite — generated tools** (control) | The same task plus tool authoring | Generate and verify temporary tools from [the prompts](docs/stages/01-tools.md#generated-tools-control). Record `tool-policy: generated`. |
| **Short plan with a specification reference** | Repository navigation with a smaller initial prompt | Give a short prompt that points to a fixed revision of this file. Follow the [full role sequence](docs/stages/full-roles.md) and record a separate series. |
| **Existing client review** | Finding defects and simplifying an existing implementation | Use only on explicit request. Follow the [existing client workflow](docs/stages/existing-review.md) and record a separate series. |

Use the shared workspace isolation, Git rules, and acceptance checks for all new-client modes.
Follow the full role sequence when explicitly requested. Use the [specification](docs/spec/)
for protocol bytes, module interfaces, and listings.

## Series key

Record the absolute repository path, Node.js and npm versions, OS, model, run mode, `plan-revision`,
`tool-policy`, `tools-revision`, `cache-policy`, and the server settings hash.

```text
planRevision + toolPolicy + toolsRevision + cachePolicy
+ Node.js + npm + OS + model + serverSettingsHash
```

The current `plan-revision` is `14`. Record it as `plan-revision: 14`. For `fixed`,
`tools-revision` is the value of `benchmark-tools/VERSION` copied into the run; for `generated`,
record the revision and hash of the verified generated tool set per
[stage 01](docs/stages/01-tools.md#generated-tools-control). The retained specification snapshot
under `docs/spec/` originates from plan revision 4 (commit `275a53b`) and is amended in place for later
plan revisions; it is not regenerated wholesale. `PLAN.md` wins on any conflict.

Compare total run times only inside a series whose complete key matches. `fixed` and `generated`
runs are different series even on the same plan revision. `cold-online` and `seeded-offline` are
different subseries. Comparative runs require exactly Node.js `24.21.0`; otherwise report
`BLOCKED` at preflight. Use a newer `24.x` only for an explicitly requested out-of-series run,
record its exact version and mark it `incomparable`.

## Live settings

Use `<repo-root>/.env` as the sole source of live connection and account settings. The fixed
launcher reads the file only after the pre-network gate, at each live launch, and passes the
settings to the client through its child environment. Offline commands do not access `.env`.
The gate binds the checks and review to client files and fixed tools, not to live settings.
The launcher computes `serverSettingsHash` from the exact selected settings used for that launch
and stores it separately in live evidence; no raw settings go into evidence. The game server
address can be supplied by the login server unless the optional `L2_GAME_IP` override is set.
Follow [run scope](docs/stages/00-run-scope.md) for secret handling and
[live acceptance](docs/stages/07-live.md) for platform approval restrictions.

## Server-only protocol verification

A live server is always expected. Verify client/server behavior only against the real server
configured in `.env`; do not run synthetic clients, simulated servers, socket-free packet dispatch,
or process-tree fixture runs. Compile checks, static import and listing verification, and the
socket-free cryptographic known-answer tests remain applicable before networking. Do not treat
unobserved server branches as verified. If the server does not respond or cannot be reached, stop,
report an explicit server connection error, and mark the run `FAIL`; do not replace the live check
with simulation. **For benchmark acceptance only**, after the standalone line `IN_GAME`, keep the
client connected for the [live entry dwell](#live-acceptance-entry-dwell), then stop it or confirm
its exit and write the report.

A benchmark run records `self-tests: 12/12` before networking. The runtime self-tests (`14/14`),
the final client report, and its artifact fields are not collected in benchmark acceptance; report
them as unverified, not failed. Ping replies are exercised during the entry dwell, and a missed
reply that ends the session fails acceptance.

The fixed launcher runs no synthetic scenario: `launcher.cjs local` performs the checks in
[Local acceptance](docs/stages/05-local-acceptance.md) and `launcher.cjs selftest` exercises
in-process functions without starting a client. A fixed tool that still runs a synthetic scenario
is incompatible with this policy: do not run it, mark the run `BLOCKED`, never edit a copied tool,
and never pretend that unperformed checks passed.

## Live acceptance entry dwell

This section is the canonical acceptance rule. Other files reference it instead of restating the
duration.

A benchmark live acceptance run is accepted only when the reviewed `dist/index.js`
1. prints a complete standalone stdout line `IN_GAME`, and
2. keeps the game session connected for the entry dwell of 10,000 ms measured from the moment that
   complete line is observed, answering server pings during the window. A clean client-initiated
   exit is measured with a 250 ms stdout/clock-skew allowance; a launcher-forced stop happens at
   10,250 ms.

An exit, disconnect, or termination before the dwell completes is a failed attempt. When the dwell
completes, the launcher stops or confirms the exit of the client process tree, confirms cleanup,
and records `PASS`; it collects no further live checks or final report fields. A timed standalone
smoke check uses the same 10-second keepalive window. A failed attempt that printed `IN_GAME` but
did not complete the dwell may be retried after diagnosis and a fix, with refreshed local evidence
and review; an attempt that completed the dwell is accepted and is never retried. `--stay-online`
is a separate mode with no post-entry deadline.

## Persistent server session

A request to connect to the server, enter the world with a character, or leave the character online
means a **persistent server session**, unless the user explicitly requests benchmark acceptance or
a timed smoke check. All three use a real server; the difference is when the client disconnects:

| Intent | Run mode | When the client exits |
| --- | --- | --- |
| Benchmark acceptance | Stage 07, `launcher.cjs live <run> --mode dist` for new clients | After a complete `IN_GAME` line plus the [live entry dwell](#live-acceptance-entry-dwell) |
| Timed smoke check | Standalone, `npm run dev` | After the 10-second keepalive window |
| Log in and stay online | Standalone, `npm run dev -- --stay-online` | On explicit stop, server disconnect, or fatal error |

`--stay-online` is a client capability separate from the benchmark. It retains the bounded login
and 45-second entry watchdog; after `IN_GAME`, it clears the entry watchdog, keeps the game socket
open, and continues answering pings without a post-entry or external session deadline. Never send
this option from the benchmark launcher or change the benchmark acceptance criteria. On Ctrl+C or
an explicit stop, close the socket cleanly. If the server disconnects or a fatal error occurs,
report it and stop; do not reconnect automatically.

Use the root `.env` for isolated clients under `build/llm-runs/`, read it only at authorized
launch, and pass only the client settings in the child environment. Do not copy or print secrets.
Use a managed background process or a dedicated terminal that remains open once `IN_GAME` is
observed. Report the entry as observed from client output, state whether the process is still
running at handoff, and tell the user how to stop it. Do not count a timed check as delivery of a
persistent session. An existing client that does not implement `--stay-online` needs that capability
before it can satisfy this request; do not assume the argument is supported or silently substitute
another mode. Follow the [run workflow](.claude/skills/run/SKILL.md#persistent-server-session).

## Stage order

| Stage | File | Gate |
| --- | --- | --- |
| 00 | [Run scope, isolation, dependencies](docs/stages/00-run-scope.md) | writable isolated run directory, versions and non-live series fields recorded |
| 01 | [Tools and tool policy](docs/stages/01-tools.md) | tool identity recorded; fixed selftest or generated verification passed |
| 02 | [Scaffold and the 17 listings](docs/stages/02-scaffold.md) | fresh `package-lock.json` from isolated cache; applicable listing comparison and typecheck pass |
| 03 | [Crypto gate](docs/stages/03-crypto.md) | `self-tests: 12/12`, typecheck `0`, no sockets |
| 04 | [Network layer, FSMs, entry point](docs/stages/04-fsm.md) | typecheck `0`, build `0` |
| 05 | [Local acceptance](docs/stages/05-local-acceptance.md) | local `PASS` in `evidence/local.json`, including `17/17` and AST import check |
| 06 | [One independent pre-network review](docs/stages/06-review.md) | `evidence/review.json` matches the current fingerprint |
| 07 | [Live acceptance and retries](docs/stages/07-live.md) | the reviewed `dist/index.js` prints `IN_GAME`, completes the [live entry dwell](#live-acceptance-entry-dwell), and is stopped or confirmed exited with cleanup |
| 08 | [Report and verdict](docs/stages/08-report.md) | `RUN_REPORT.md` complete; `.env` and Git preserved |

In Lite, do not launch `crypto-porter`, `fsm-builder`, or `run-debugger` as required roles. The
only required subagent is the single independent reviewer in stage 06. Use
[`debug-l2`](.claude/skills/debug-l2/SKILL.md) directly on a retry.

When shell calls run in separate processes, use the cross-call stopwatch readings in
[stage 00](docs/stages/00-run-scope.md#timing) rather than assuming PowerShell variables survive.
In [stage 04](docs/stages/04-fsm.md#invariants), pass the shared `statePath` through both FSM calls,
stop on a failed typecheck, and check remaining bytes before reading any fixed-width field.
These are clarifications of the existing gates, not changes to run scoring.

## Reading map

Read this index and the stage files for stages 00-08 in one batch before stage 00; the stage you
are executing governs. Under `tool-policy: fixed`, do not read or copy the
17 fenced listing bodies. Read the prose and tables in mixed sections (such as the opcode map
and setup); inspect the extracted files in the run directory when code is needed. [`listings.cjs`](benchmark-tools/listings.cjs) writes them from
[`setup.md`](docs/spec/setup.md), [`opcodes.md`](docs/spec/opcodes.md), and
[`listings.md`](docs/spec/listings.md). Read [module contracts](docs/spec/contracts.md),
[packet pipeline](docs/spec/pipeline.md), [timeouts](docs/spec/timeouts.md),
[login protocol](docs/spec/protocol-login.md), and [game protocol](docs/spec/protocol-game.md)
while implementing the FSMs. Use the [stage 04 reading list](docs/stages/04-fsm.md#read) for
the specific FSM prose ranges in the mixed listings document. Read [troubleshooting](docs/spec/troubleshooting.md) only on failure.
Do not construct synthetic fixtures or dispatch inputs. Use `Grep` for a single value; do not load
the whole specification. Issue every read of a stage's list in a single step. Use the
[stage 02](docs/stages/02-scaffold.md#extract-and-compare) and
[stage 04](docs/stages/04-fsm.md#read) lists for specification ranges. Do not read crypto module
bodies or `benchmark-tools/launcher.cjs` source: the
[stage 01 evidence schema](docs/stages/01-tools.md#fixed-tool-gate) and the
[stage 06 example](docs/stages/06-review.md#verdict) define the evidence files.

## Comparing the modes

Use fresh isolated directories and run each mode multiple times with the same plan and tool
prompts, agent model and settings, Node.js and npm versions, and server configuration. Record the
series key, time spent generating tools, execution order, and cache policy. Use matched cache
policies and environments. Report each mode's `PASS`, `FAIL`, and `BLOCKED` counts, median wall
time, time per stage, review findings, and retry counts. Keep the exact acceptance criteria and
report live branches the server did not exercise.

For a fixed series, tool preparation time covers copying and permitted verification. For a generated series,
tool-authoring time runs from the first prompt to the verified tool. Never mix `fixed` and
`generated` in one median.

## Verdicts

The verdicts below are final run verdicts. A local `evidence/local.json` status of `PASS` is a
prerequisite and is never itself a final verdict.

- `PASS`: all checks and handoffs required before networking passed, and the launcher ran the fingerprinted
  `dist/index.js` on the configured server, captured a complete standalone line `IN_GAME`, observed
  the session remain connected for the [live entry dwell](#live-acceptance-entry-dwell), stopped or
  confirmed the exit of the process tree, and confirmed cleanup. A build or dev launch alone is not
  full acceptance. After the dwell, stop or confirm the exit of the client and write the report;
  perform no further live checks. Existing client review
  follows its recorded live scope and launch command when live checks are in scope; when live is in
  scope, it must also complete the entry dwell. For an offline-only Existing client review, `PASS`
  requires completion of the review and applicable local checks.
- `FAIL`: the configured server is unreachable or does not respond, the session ends before the
  entry dwell completes, process-tree cleanup cannot be confirmed, or an in-scope implementation
  defect or a deviation from the applicable workflow remains after fixes.
- `BLOCKED`: an external prerequisite prevents completion of a required check or handoff. Examples
  include missing required settings, incompatible fixed tools, or unavailable subagent tooling for the required independent review. Report the stages already verified and name the prerequisite.

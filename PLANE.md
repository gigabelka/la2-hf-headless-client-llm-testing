# PLANE — Headless Lineage 2 HighFive Build Benchmark

Give the agent this instruction from the repository root.

> Follow `PLANE.md` in From Scratch Lite mode with `tool-policy: fixed`. Build the client, obtain
> independent review, and report the build and live connection results.

This benchmark measures whether an LLM can build a minimal Node.js and TypeScript client for
HighFive protocol `267` that logs in, selects a character, enters the world, stays connected for 60
seconds, and answers server pings. The agent creates the client files, installs dependencies, runs
the checks, waits for the results, and fixes reproducible defects within the run. Deliver the
client directory and a report with measured results.

`PLANE.md` is the index and the source of precedence. The stage and specification files under
[`docs/`](docs/) are normative parts of this plan. If this file and a stage or specification file
disagree, `PLANE.md` wins. `PLANE.md` takes precedence over `README.md` and `.claude/`.

## Benchmark modes

| Mode | What it measures | How to run it |
| --- | --- | --- |
| **From Scratch, self-contained plan** | Implementation from a single task and coordination of subagents | Give the agent this file and follow the [full role sequence](docs/stages/full-roles.md). Use `tool-policy: generated` as the control. |
| **From Scratch Lite — fixed tools** (default) | Implementation with one executor, automated checks, and one independent pre-network review; tool authoring is not measured | Copy [`benchmark-tools/`](benchmark-tools/README.md), run `launcher.cjs selftest`, and follow the [stage order](#stage-order). Record `tool-policy: fixed`. |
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

Compare total run times only inside a series whose complete key matches. `fixed` and `generated`
runs are different series even on the same plan revision. `cold-online` and `seeded-offline` are
different subseries. The target Node.js version is `24.15.0`; a newer `24.x` is recorded and marked
incomparable with the `24.15.0` series.

## Stage order

| Stage | File | Gate |
| --- | --- | --- |
| 00 | [Run scope, isolation, dependencies](docs/stages/00-run-scope.md) | isolated run directory, fresh lockfile, series key recorded |
| 01 | [Tools and tool policy](docs/stages/01-tools.md) | fixed tools copied, hash recorded, `launcher.cjs selftest` exits `0` |
| 02 | [Scaffold and the 17 listings](docs/stages/02-scaffold.md) | 17/17 listings, `package-lock.json`, typecheck `0` |
| 03 | [Crypto gate](docs/stages/03-crypto.md) | `self-tests: 12/12`, typecheck `0`, no sockets |
| 04 | [Network layer, FSMs, entry point](docs/stages/04-fsm.md) | typecheck `0`, build `0`, socket-free dispatch passes |
| 05 | [Local acceptance](docs/stages/05-local-acceptance.md) | `evidence/local.json` is `PASS` |
| 06 | [One independent pre-network review](docs/stages/06-review.md) | `evidence/review.json` matches the current fingerprint |
| 07 | [Live acceptance and retries](docs/stages/07-live.md) | both live runs and at least one ping reply |
| 08 | [Report and verdict](docs/stages/08-report.md) | `RUN_REPORT.md` complete; `.env` and Git preserved |

In Lite, do not launch `crypto-porter`, `fsm-builder`, or `run-debugger` as required roles. The
only required subagent is the single independent reviewer in stage 06. Use
[`debug-l2`](.claude/skills/debug-l2/SKILL.md) directly on a retry.

## Reading map

Read this index and the stage you are executing. Under `tool-policy: fixed`, do not read or copy the
17 listing bodies: [`listings.cjs`](benchmark-tools/listings.cjs) writes them from
[`setup.md`](docs/spec/setup.md), [`opcodes.md`](docs/spec/opcodes.md), and
[`listings.md`](docs/spec/listings.md). Read [module contracts](docs/spec/contracts.md),
[packet pipeline](docs/spec/pipeline.md), [timeouts](docs/spec/timeouts.md),
[login protocol](docs/spec/protocol-login.md), and [game protocol](docs/spec/protocol-game.md)
while implementing the FSMs. Read [troubleshooting](docs/spec/troubleshooting.md) and
[Init fixtures](docs/spec/fixtures.md) only on failure. Use `Grep` for a single value; do not load
the whole specification.

## Comparing the modes

Use fresh isolated directories and run each mode multiple times with the same plan and tool
prompts, agent model and settings, Node.js and npm versions, and server configuration. Record the
series key, time spent generating tools, execution order, and cache policy. Use matched cache
policies and environments. Report each mode's `PASS`, `FAIL`, and `BLOCKED` counts, median wall
time, time per stage, review findings, and retry counts. Keep the exact acceptance criteria and
report live branches the server did not exercise.

For a fixed series, tool preparation time is copy plus selftest. For a generated series,
tool-authoring time runs from the first prompt to the verified tool. Never mix `fixed` and
`generated` in one median.

## Verdicts

- `PASS`: all checks and handoffs required by the selected mode and scope passed. Both live runs
  and at least one observed ping reply across them are required in all new-client modes and
  in Existing client review when live checks are in scope. For an offline-only Existing client
  review, `PASS` requires completion of the review and all applicable local checks.
- `FAIL`: an in-scope implementation defect or a deviation from the applicable workflow remains
  after fixes.
- `BLOCKED`: an external prerequisite prevents completion of a required check or handoff. Examples
  include an unavailable authorized server, missing required settings, evidence that the server
  sent no pings in either completed live run, or unavailable subagent tooling for the required
  independent review. Report the stages already verified and name the prerequisite.

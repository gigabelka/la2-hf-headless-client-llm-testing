# CLAUDE.md

Respond in English. This repository benchmarks LLMs building a headless Lineage 2 HighFive client (protocol 267) on Node.js 24.15.0 and TypeScript. An empty or absent `src/` on `main` is expected.

[PLANE.md](PLANE.md) governs benchmark modes, workspace isolation, subagent handoffs, acceptance, and the protocol. Follow it when project instructions disagree.

## Benchmark runs

- Choose the requested [mode](PLANE.md#benchmark-modes). For new-client benchmarks, use the shared [run scope](docs/stages/00-run-scope.md) and follow the [full role sequence](docs/stages/full-roles.md) or the [Lite stage order](PLANE.md#stage-order). For an existing client, follow the [review workflow](docs/stages/existing-review.md). Preserve the source working tree, Git index, refs, and history.
- For Lite, default to `tool-policy: fixed`: copy [`benchmark-tools/`](benchmark-tools/README.md), record `tools-revision`, and run `launcher.cjs selftest`. Use `tool-policy: generated` only for a control series. Do not launch `crypto-porter`, `fsm-builder`, or `run-debugger` in Lite unless a retry needs separate diagnosis.
- Treat the source `.env` as read-only. Read credentials only at live launch, follow the endpoint-only approval exception in [run scope](docs/stages/00-run-scope.md), and pass settings through the child process environment. Keep credentials, session IDs, and crypto keys out of command arguments, logs, reports, and subagent assignments. Use `.env.example` as the run directory's configuration template.
- For benchmark acceptance, follow [Local acceptance](docs/stages/05-local-acceptance.md) and [Live acceptance and retries](docs/stages/07-live.md) from the run directory. Apply the [report criteria](docs/stages/08-report.md) for the selected mode and scope. The live stage is not complete at the first `IN_GAME` line: the reviewed `dist/index.js` must also complete the [entry dwell](PLANE.md#live-acceptance-entry-dwell), after which the launcher stops it and confirms cleanup.

## Client work

- **Scaffolding or building a client locally.** Use the [local build workflow](.claude/skills/build-l2/SKILL.md#local-scaffold-or-build). Keep native TypeScript execution, explicit `.ts` extensions on relative source imports, and `import type` for shared types.
- **Editing or reviewing protocol code.** Read the [module contracts](docs/spec/contracts.md), [packet pipeline](docs/spec/pipeline.md), and [timeouts](docs/spec/timeouts.md). Consult the [opcode map](docs/spec/opcodes.md) and [protocol reference](docs/spec/protocol-login.md) for packet layouts and state transitions. Use [l2-guardrails](.claude/skills/l2-guardrails/SKILL.md) and follow the plan's listing requirements for the selected workflow.
- **Reviewing an existing client.** Follow the [Existing client review workflow](docs/stages/existing-review.md). Use [guardrails-reviewer](.claude/agents/guardrails-reviewer.md) for pre-network review, including before a live baseline.
- **Running or diagnosing a client.** Choose the standalone or benchmark branch in [run](.claude/skills/run/SKILL.md). Use [debug-l2](.claude/skills/debug-l2/SKILL.md) after a failure. Delegate to [run-debugger](.claude/agents/run-debugger.md) when the full workflow calls for a subagent.

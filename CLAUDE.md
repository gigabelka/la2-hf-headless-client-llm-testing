# CLAUDE.md

Respond in Russian. This repository benchmarks LLMs building a headless Lineage 2 HighFive client (protocol 267) on Node.js 24.15.0 and TypeScript. An empty or absent `src/` on `main` is expected.

[PLANE.md](PLANE.md) governs benchmark modes, workspace isolation, subagent handoffs, acceptance, and the protocol. Follow it when project instructions disagree.

## Benchmark runs

- Before starting a benchmark, choose the requested [mode](PLANE.md#benchmark-modes). Use the shared [run scope](PLANE.md#run-scope-and-inputs) and follow the [full role sequence](PLANE.md#required-subagents) or the [Lite workflow](PLANE.md#from-scratch-lite-workflow). Preserve the source working tree, Git index, refs, and history.
- Treat the source `.env` as read-only. Read it only at live launch and pass its settings through the child process environment. Keep credentials, session IDs, and crypto keys out of command arguments, logs, reports, and subagent assignments. Use `.env.example` as the run directory's configuration template.
- For benchmark acceptance, follow [Acceptance checks](PLANE.md#acceptance-checks) from the run directory. Confirm `npm run selftest` exits with `12/12` before opening sockets. Run the TypeScript and compiled live checks sequentially, with a 120-second limit per run. Apply the [report criteria](PLANE.md#agent-report) to the observed results.

## Client work

- **Scaffolding a client.** Use the [project setup](PLANE.md#project-setup) and the [build-l2](.claude/skills/build-l2/SKILL.md) build order. Keep native TypeScript execution, explicit `.ts` extensions on relative source imports, and `import type` for shared types.
- **Editing or reviewing protocol code.** Read the [module contracts](PLANE.md#module-contracts), [packet pipeline](PLANE.md#packet-pipeline), and [timeouts](PLANE.md#timeouts--liveness). Consult the [opcode map](PLANE.md#opcode-map-critical--highfive) and [protocol reference](PLANE.md#protocol-reference-field-by-field) for packet layouts and state transitions. Copy the [supplied listings](PLANE.md#reusable-code--copy-verbatim) verbatim, including the known-answer vectors. Use [l2-guardrails](.claude/skills/l2-guardrails/SKILL.md) as a checklist and verify its rules against the plan.
- **Reviewing an existing client.** Follow the [Existing client review workflow](PLANE.md#existing-client-review-workflow). Use [guardrails-reviewer](.claude/agents/guardrails-reviewer.md) for pre-network review, including before a live baseline. Locate specification sections by heading or keyword. Use [plane-navigator](.claude/agents/plane-navigator.md) for targeted specification questions on request.
- **Running or diagnosing a client.** Choose the standalone or benchmark branch in [run](.claude/skills/run/SKILL.md). Use [debug-l2](.claude/skills/debug-l2/SKILL.md) after a failure. Delegate to [run-debugger](.claude/agents/run-debugger.md) when the workflow calls for a subagent.

[writing-great-skills](.claude/skills/writing-great-skills/SKILL.md) is a reference available by explicit user invocation.

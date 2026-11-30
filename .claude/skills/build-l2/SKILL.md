---
name: build-l2
description: Scaffold or build a HighFive client locally, or run a new-client benchmark under PLANE.md.
---

## Local scaffold or build

- To scaffold a new client, use [project setup](../../../PLANE.md#project-setup) and the [supplied listings](../../../PLANE.md#reusable-code--copy-verbatim). Use the requested destination or a fresh directory under `build/llm-runs/`. Follow [dependency installation](../../../PLANE.md#dependency-installation) for the isolated cache and offline fallback, then verify the scaffold with `npm run typecheck`.
- To build a new client end to end, complete the scaffold, port the crypto listings, and confirm `npm run selftest` exits 0 with `12/12`. Then implement the FSMs and entry point according to the [module contracts](../../../PLANE.md#module-contracts), [packet pipeline](../../../PLANE.md#packet-pipeline), and [timeouts](../../../PLANE.md#timeouts--liveness).
- For a complete client, run `npm run typecheck`, `npm run selftest`, and `npm run build` in that order from its directory. Require exit 0 for all three, self-test `12/12`, and the [emitted JavaScript checks](../../../PLANE.md#acceptance-checks). Include the [socket-free checks](../../../PLANE.md#keep-the-implementation-small) for changes to ping or GameGuard dispatch.

## New-client benchmark

1. Pick the requested new-client [benchmark mode](../../../PLANE.md#benchmark-modes), defaulting to Lite, and prepare the [isolated directory](../../../PLANE.md#run-scope-and-inputs). Use the versioned tools as directed by the chosen mode.
2. Prepare the scaffold and crypto using [project setup](../../../PLANE.md#project-setup) and one shared [listing tool](../../../PLANE.md#listing-tool-prompt). Require typecheck and standalone `12/12`. In the [full role sequence](../../../PLANE.md#required-subagents), complete the independent crypto review before handing off to `fsm-builder`. In [Lite](../../../PLANE.md#from-scratch-lite-workflow), proceed after the listing comparison and offline checks pass.
3. Implement the FSMs and entry point in the selected workflow against the [module contracts](../../../PLANE.md#module-contracts), [packet pipeline](../../../PLANE.md#packet-pipeline), and [timeouts](../../../PLANE.md#timeouts--liveness). Use [l2-guardrails](../l2-guardrails/SKILL.md) for pre-network review.
4. Run [local acceptance](../../../PLANE.md#acceptance-checks) before independent review and reuse matching evidence for live acceptance. Record the [required evidence](../../../PLANE.md#agent-report).

---
name: build-l2
description: Scaffold or build a new HighFive client from PLANE.md, including either From Scratch benchmark mode.
---

1. Pick the [benchmark mode](../../../PLANE.md#benchmark-modes) and prepare the [isolated directory](../../../PLANE.md#run-scope-and-inputs).
2. Follow the [From Scratch role sequence](../../../PLANE.md#required-subagents) or the [Lite workflow](../../../PLANE.md#from-scratch-lite-workflow). Share one [listing tool](../../../PLANE.md#listing-tool-prompt) across roles. Use [project setup](../../../PLANE.md#project-setup) for the scaffold and config validation. Require typecheck and standalone `12/12` before implementing the FSMs.
3. Implement the FSMs and entry point against the [module contracts](../../../PLANE.md#module-contracts), [packet pipeline](../../../PLANE.md#packet-pipeline), and [timeouts](../../../PLANE.md#timeouts--liveness). Use [l2-guardrails](../l2-guardrails/SKILL.md) for review.
4. Run [local acceptance](../../../PLANE.md#acceptance-checks) before independent review and reuse matching evidence for live acceptance. Record the [required evidence](../../../PLANE.md#agent-report).

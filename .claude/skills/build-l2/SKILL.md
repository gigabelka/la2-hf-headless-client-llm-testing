---
name: build-l2
description: Scaffold or build a new HighFive client from PLANE.md, including either From Scratch benchmark mode.
---

1. Pick the [benchmark mode](../../../PLANE.md#benchmark-modes) and prepare the [isolated directory](../../../PLANE.md#run-scope-and-inputs).
2. Prepare the scaffold and crypto using [project setup](../../../PLANE.md#project-setup) and one shared [listing tool](../../../PLANE.md#listing-tool-prompt). Require typecheck and standalone `12/12`. In the [full role sequence](../../../PLANE.md#required-subagents), complete the independent crypto review before handing off to `fsm-builder`. In [Lite](../../../PLANE.md#from-scratch-lite-workflow), proceed after the listing comparison and offline checks pass.
3. Implement the FSMs and entry point in the selected workflow against the [module contracts](../../../PLANE.md#module-contracts), [packet pipeline](../../../PLANE.md#packet-pipeline), and [timeouts](../../../PLANE.md#timeouts--liveness). Use [l2-guardrails](../l2-guardrails/SKILL.md) for pre-network review.
4. Run [local acceptance](../../../PLANE.md#acceptance-checks) before independent review and reuse matching evidence for live acceptance. Record the [required evidence](../../../PLANE.md#agent-report).

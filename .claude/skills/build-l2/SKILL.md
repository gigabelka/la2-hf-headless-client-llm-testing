---
name: build-l2
description: Scaffold or build a HighFive client locally, or run a new-client benchmark under PLANE.md.
---

## Local scaffold or build

- To scaffold a new client, use [project setup](../../../docs/spec/setup.md) and the
  [supplied listings](../../../docs/spec/listings.md). Use the requested destination or a fresh
  directory under `build/llm-runs/`. Follow
  [dependency installation](../../../docs/stages/00-run-scope.md#dependency-installation) for the
  isolated cache and offline fallback, then verify the scaffold with `npm run typecheck`.
- To build a new client end to end, complete the scaffold, port the crypto listings, and confirm
  `npm run selftest` exits 0 with `12/12`. Then implement the FSMs and entry point according to the
  [module contracts](../../../docs/spec/contracts.md),
  [packet pipeline](../../../docs/spec/pipeline.md), and
  [timeouts](../../../docs/spec/timeouts.md).
- For a complete client, run `npm run typecheck`, `npm run selftest`, and `npm run build` in that
  order from its directory. Require exit 0 for all three, self-test `12/12`, and the
  [emitted JavaScript checks](../../../docs/stages/05-local-acceptance.md). A complete new-client
  benchmark also needs `IN_GAME` plus the
  [entry dwell](../../../PLANE.md#live-acceptance-entry-dwell). Verify protocol behavior only on a
  live server; do not run socket-free or synthetic dispatch checks. Mark unobserved branches
  unverified.

## New-client benchmark

Follow the [stage order](../../../PLANE.md#stage-order). Do not duplicate it here. For Lite, start
with [tools](../../../docs/stages/01-tools.md), then
[scaffold](../../../docs/stages/02-scaffold.md), [crypto](../../../docs/stages/03-crypto.md),
[FSM](../../../docs/stages/04-fsm.md), [local acceptance](../../../docs/stages/05-local-acceptance.md),
[review](../../../docs/stages/06-review.md), [live](../../../docs/stages/07-live.md), and
[report](../../../docs/stages/08-report.md). For the full role sequence, use
[full-roles](../../../docs/stages/full-roles.md).

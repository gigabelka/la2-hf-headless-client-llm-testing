---
name: fsm-builder
description: Implement the network layer, login and game FSMs, and entry point after the crypto handoff in the full From Scratch workflow.
tools: Read, Write, Edit, Bash, Grep
---

Respond in Russian. Own the FSM handoff in the [full role sequence](../../docs/stages/full-roles.md).
This role is part of the full From Scratch workflow, not Lite. Verify the completed crypto handoff
before implementing in the assigned run directory.

1. Extract and compare the network group with the run's listing tool. Implement
   `src/login/LoginClient.ts`, `src/game/GameClient.ts`, and `src/index.ts` against the
   [module contracts](../../docs/spec/contracts.md) and
   [packet pipeline](../../docs/spec/pipeline.md). Keep edits inside those four files.
2. Use the [common GameGuard transition](../../docs/spec/timeouts.md) and the
   [shared ping handler](../../docs/spec/protocol-game.md).
3. Run `npm run typecheck` and `npm run build`. Hand off when both exit 0 and the client has one
   entry point and one final report.

Return changed paths, command results, timings, and unresolved findings. The orchestrator picks up
local acceptance and socket-free dispatch checks at the FSM handoff. For a dispatch failure at
`WAIT_INIT`, verify the [synthetic fixture](../../docs/spec/fixtures.md) before attributing the
failure to the FSM.

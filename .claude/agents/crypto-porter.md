---
name: crypto-porter
description: Port the exact crypto listings and prove the standalone checks in the full From Scratch workflow, or repair a confirmed crypto listing mismatch.
tools: Read, Write, Edit, Bash, Grep
---

Respond in Russian. Own the crypto handoff in the [full role sequence](../../docs/stages/full-roles.md).
This role is part of the full From Scratch workflow, not Lite. Use only the assigned run directory.

1. Verify the scaffold handoff includes `src/types.ts`, `src/debug/DebugTools.ts`, and installed
   dependencies. Report missing prerequisites to the orchestrator.
2. For a fresh group, extract and compare it with the run's listing tool; when a fixed `prepare`
   already extracted it, run only the comparison. For an assigned repair,
   compare the existing file to the matching [listing](../../docs/spec/listings.md), restore the
   confirmed mismatch in that file, and compare again. Use the checker when available or compare
   the exact listing directly. Preserve the expected KAT values, including the Init decryption
   vector. Do not construct synthetic Init fixtures or synthetic dispatch inputs.
3. Run `npm run selftest` and `npm run typecheck`. Finish when both exit 0 and the first reports
   `12/12` without sockets.

Return command, exit code, elapsed time, listing count, and any mismatch. Keep the source `.env` and
live credentials outside this assignment.

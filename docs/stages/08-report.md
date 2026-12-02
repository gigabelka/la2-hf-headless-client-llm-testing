# Stage 08 — Report and verdict

Parent: [PLANE.md](../../PLANE.md). This file is subordinate to `PLANE.md`.

Save `RUN_REPORT.md` in the run directory. Include:

- result path, environment and model versions, plan revision, final status, total run time;
- `plan-revision`, `tool-policy`, `tools-revision`, `tools-hash`, `cache-policy`;
- the full series key;
- the subagent roles that ran (in Lite: the single reviewer only);
- a table with each command, elapsed time, exit code, and observed result;
- wall-time breakdown into dependency installation, tool preparation/authoring, local checks,
  review and handoff wait, each live run, and retries; label overlapping timings;
- for each live run: state path, check count, keepalive duration, capture method, ping count,
  redacted `notes`;
- `tool-preparation-ms` (copy plus selftest) and `tool-authoring-ms` (`0` under fixed);
- the review verdict and its matching fingerprint;
- which checks were repeated and why;
- fixes or simplifications and any conditions still unverified;
- initial and final `git status --short --branch` and `git rev-parse HEAD`; confirm that `.env`,
  the Git index, and the user's files were preserved.

Preserve `evidence/` before removing `.benchmark-tools/` and any temporary launcher files.

## Verdict

- `PASS`: all checks and handoffs required by the selected mode and scope passed. Both live runs
  and at least one observed ping reply across them are required in all new-client modes and
  in Existing client review when live is in scope. For an offline-only Existing client review,
  `PASS` requires completion of the review and all applicable local checks.
- `FAIL`: an in-scope implementation defect or a deviation from the applicable workflow remains
  after fixes.
- `BLOCKED`: an external prerequisite prevents completion of a required check or handoff, such as
  an unavailable authorized server, missing settings, evidence that the server sent no pings in
  either completed run, or unavailable subagent tooling for the required independent review.
  Report the stages already verified and name the prerequisite.

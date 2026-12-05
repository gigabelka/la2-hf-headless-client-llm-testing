# Stage 08 — Report and verdict

Parent: [PLAN.md](../../PLAN.md). This file is subordinate to `PLAN.md`.

Use [orchestrator timing](00-run-scope.md#timing) for stage and total wall time. Use
`evidence/prepare.json` and `evidence/local.json` for the command elapsed times they contain;
these launcher measurements use the wall clock, not the orchestrator stopwatch. Mark unavailable
measurements with a reason rather than estimating them or summing overlapping intervals.

Save `RUN_REPORT.md` in the run directory. Include:

- result path, environment and model versions, plan revision, final verdict, total run time;
- `plan-revision`, `tool-policy`, `tools-revision`, `tools-hash`, `cache-policy`;
- the full series key, including the settings hash from live evidence; if not launched, mark
  the hash unavailable and do not compare with live series;
- the subagent roles that ran (in Lite the reviewer is the only required role; list any diagnostic
  delegation during a retry separately, with its reason);
- a table with each command, elapsed time, exit code, and observed result;
- wall-time breakdown into dependency installation, tool preparation/authoring, local checks,
  review and handoff wait, each live run, and retries; label overlapping timings;
- for each attempted live run: actual launch command and accepted fingerprint (including `dist`),
  state path, entry observation and capture method, `connectedMs`, `stayedConnected`, the dwell
  duration from [PLAN.md](../../PLAN.md#live-acceptance-entry-dwell), confirmed cleanup, and any
  redacted notes available before entry; record `12/12` as local evidence and do not claim `14/14`
  or final report artifacts unless a standalone run observed them — label them unverified in a
  benchmark run;
- `tool-preparation-ms` (copy plus permitted verification) and `tool-authoring-ms` (`0` under fixed);
- the review verdict and its matching fingerprint, the number and duration of review rounds,
  and reviewer input/output token counts; mark each missing duration or count `unavailable`
  with its reason;
- which checks were repeated and why; count one-shot environment repeats separately from
  client/live retries, and report approval wait separately from command duration if measured;
- fixes or simplifications and any conditions still unverified;
- initial and final `git status --short --branch` and `git rev-parse HEAD`; confirm that `.env`,
  the Git index, and the user's files were preserved.

Keep `RUN_REPORT.md` to the items above. Cite each evidence file and its key values; do not
restate command output or evidence contents already stored in `evidence/`.

Complete and preserve `evidence/` and `RUN_REPORT.md` before cleanup. State whether `.benchmark-tools/`
was removed for clean delivery or retained unchanged for offline inspection, per [stage 01](01-tools.md).

Treat npm notices on stderr as informational unless a check actually failed. An unknown packet
within the applicable budget is not itself a failure. No final client report is expected after the
intentional stop that follows a completed
[entry dwell](../../PLAN.md#live-acceptance-entry-dwell). If not observed, mark early `UserInfo`,
the reason for leaving `WAIT_GG_AUTH`, and each missing
[final report field](07-live.md#live-acceptance) unverified. Report unavailable measurements as
unavailable, not zero.

## Verdict

- `PASS` (final verdict): the required pre-network checks and review passed, and the reviewed
  `dist/index.js` printed `IN_GAME`, completed the
  [entry dwell](../../PLAN.md#live-acceptance-entry-dwell), and was stopped or confirmed exited
  with cleanup for a new client. For existing clients with live checks, apply the recorded review
  scope and launch target; a live scope includes the entry dwell. After the dwell, stop or confirm
  the exit of the client and write the report without further live checks. For an offline-only
  Existing client review, `PASS` requires completion of the review and all applicable local checks.
- `FAIL`: the configured server is unreachable or does not respond, or an in-scope implementation
  defect or a deviation from the applicable workflow remains after fixes.
- `BLOCKED`: an external prerequisite prevents completion of a required check or handoff, such as
  missing settings, incompatible fixed tools, or
  unavailable subagent tooling for the required independent review.
  Report the stages already verified and name the prerequisite.

# Stage 07 — Live acceptance and retries

Parent: [PLANE.md](../../PLANE.md). This file is subordinate to `PLANE.md`.

## Gate

```sh
node .benchmark-tools/launcher.cjs gate <run>
node .benchmark-tools/launcher.cjs live <run> --mode both
```

`gate` refuses when local evidence is not `PASS`, the review is missing, the review fingerprint
does not match, the fixed tools changed, or another client is active.

## Live checks

Use one launcher to start the TypeScript and compiled checks in order, with separate child
environments populated from the source `.env` at each launch. Wait for the first process to exit
before starting the second. Allow an external timeout of 120 seconds per live run. This covers up
to 45 seconds to reach `IN_GAME`, 60 seconds of keepalive, and npm startup.

For each run:

- `npm run dev` with live settings reaches Login Server → `PlayOk` → Game Server → `IN_GAME`;
- `IN_GAME` is a standalone stdout line;
- the connection stays open for at least 60 seconds after that line, then closes cleanly;
- exactly one `=== REPORT ===`, `status: PASS`, `self-tests: 14/14`, empty `notes`, exit `0`;
- `npm start` runs `dist/index.js` separately with the same criteria;
- record `pingsAnswered` and the keepalive measurement; a full `PASS` requires at least one
  observed ping reply across the two runs;
- verify both ping formats;
- if both sessions completed and both counts are `0`, report `BLOCKED` only when evidence
  establishes that the server sent no pings.

Local checks and simulations are local evidence only. Use one monotonic clock: timestamp the
complete standalone `IN_GAME` line when it arrives and process exit separately. The interval
includes time spent exiting. Keep the 60-second acceptance threshold.

## Launcher verification

- Parse stdout by line for the missing-setting case and live runs. Count exact standalone
  `=== REPORT ===` markers first and require exactly one. Distinguish a present empty `notes:` line
  from a missing field. Test LF and CRLF output, a missing-setting report, a live-style report with
  empty notes, and rejection of duplicate markers.
- On Windows, match the selected run directory and actual `src/index.ts` or `dist/index.js` entry
  point together; exclude launcher ancestors and unrelated dependency processes. Verify that
  unrelated processes and the launcher give a count of zero and that an active client is detected.
- On timeout, track the spawned process tree by PID. Capture PIDs before `taskkill /PID <pid> /T /F`
  and poll with `Get-Process -Id` until the tree is gone or a bounded cleanup deadline expires.
  Verify that a synthetic child tree is terminated and that unconfirmed cleanup prevents the next
  launch.

## Retrying live checks

1. Record the last state and `notes` for each unsuccessful run. Use
   [`debug-l2`](../../.claude/skills/debug-l2/SKILL.md) to diagnose the failure. Stop retrying
   invalid credentials, an unreachable server, or a network restriction unless a change could
   resolve the blocker.
2. Remove temporary instrumentation before verifying a fix. Refresh the affected local checks,
   including socket-free dispatch, and obtain follow-up independent review if the client or local
   evidence changed since review.
3. Reuse a successful result only if its verified inputs (sources, manifests, configuration,
   lockfile, Node version, emitted JavaScript) and server settings still match. Repeat every
   required check with changed inputs or missing, failed, or inconclusive evidence. Repeat both
   when a common input changes. Use single-command mode if only one result needs replacing:

```sh
node .benchmark-tools/launcher.cjs live <run> --mode one --command dev
node .benchmark-tools/launcher.cjs live <run> --mode one --command start
```

Record the reuse decision and the two fingerprints in `evidence/retry.json`. Continue to
[report](08-report.md).

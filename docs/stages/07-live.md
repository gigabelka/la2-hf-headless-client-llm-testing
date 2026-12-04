# Stage 07 — Live acceptance and retries

Parent: [PLANE.md](../../PLANE.md). This file is subordinate to `PLANE.md`.

This stage is for benchmark acceptance only. A request to log in and stay online follows the
[persistent server session](../../PLANE.md#persistent-server-session) workflow instead.

## Gate

For `tool-policy: fixed`:

```sh
node .benchmark-tools/launcher.cjs gate <run>
node .benchmark-tools/launcher.cjs live <run> --mode dist
```

For `generated`, use the verified generated launcher and its matching
[tool and client evidence](01-tools.md#generated-tools-control); do not invoke the fixed commands.

New-client acceptance (Full, Lite, and short plan) must execute the reviewed `dist/index.js`
directly from the run directory with the current Node executable. Do not rebuild after review
or use `npm run dev` as a fallback. Existing-client review with live checks may use its recorded
launch target.

The fixed `gate` refuses when local evidence is not `PASS`, the review is missing, the review fingerprint
or tools identity does not match, the fixed tools changed, the tools revision changed, or another
client is active. The gate never opens `.env`. After the gate succeeds, `live` reads `.env` once,
uses that snapshot for the child environment, and records its separate `serverSettingsHash` in live
evidence. A retry in the same directory must match the prior live settings hash. The launcher
retains the attempted runs in `evidence/live.json` and writes each
`evidence/live-dist-<attempt>.json` separately for compiled launches (`live-dev-<attempt>.json`
for explicit dev launches). A run directory cannot mix targets across attempts. The launcher refuses
to retry after an attempt that completed the [entry dwell](../../PLANE.md#live-acceptance-entry-dwell),
or when process-tree cleanup was not confirmed. It allows a retry when a prior attempt ended before
the dwell — including one that printed `IN_GAME` but did not complete the dwell — provided cleanup
was confirmed, the settings hash and launch target match, and the current client evidence passes the
gate again.

## Launcher verification

`launcher.cjs selftest` exercises in-process functions only: report parsing, standalone entry-line
detection, entry-dwell scoring (survived, sub-dwell close, timeout during the dwell), retry-history
rules, redaction, live mode selection, the settings-hash composition, and the gate's fingerprint
and tools-revision refusal. It also checks in-process that the offline evidence paths do not access
`.env`. It starts no child process. Process-tree cleanup is confirmed by the real live run before
its entry and dwell evidence is accepted, and active-client refusal is covered by `gate`. The
benchmark runs no synthetic process tree and no synthetic dispatch; record anything not observed as
unverified.

## Authorization and platform restrictions

A request to run live acceptance authorizes the client to authenticate with the account in the
repository `.env` to its configured login server and then to the selected game server. The game
server address can come from the login response or the optional configured override. Credentials
and authentication material are transmitted as part of the protocol. Keep their values out of
commands, logs, reports, and approval requests.

Use the platform's normal approval flow when required. If it needs a concrete destination, inspect
only the non-secret endpoint settings as described in [run scope](00-run-scope.md); explain that the
selected game server can be supplied by the login server. If automatic approval rejects the action,
do not bypass the rejection: complete independent work, record `BLOCKED`, identify the rejected
action and stated reason, and request any specific confirmation required by the platform. A user
confirmation does not itself guarantee that the platform will approve a subsequent execution.
On Windows, classify confirmed `spawn EPERM` or process-inspection denial under sandbox as an
environment restriction. Follow the [one-shot approval rule](00-run-scope.md#execution-environment);
never skip the active-client check or retry when the prior process state is unknown. Gate
approval does not authorize `live`; request any required live approval only after the gate passes.

## Live acceptance

After the gate, start one live client with settings from the source `.env` and capture stdout by
complete lines. A complete standalone stdout line `IN_GAME` confirms entry and starts the
[entry dwell](../../PLANE.md#live-acceptance-entry-dwell). Keep the client running and answering
pings for the whole dwell. If the process exits, disconnects, or is otherwise terminated before the
dwell completes, record the attempt as `FAIL`; do not accept entry evidence. If the dwell
completes, stop the client and its process tree or confirm its exit, confirm cleanup, preserve the
entry and dwell evidence with the matching fingerprint, and write the report. A final client report
or a zero child exit code is not required after the intentional stop. Do not start a second live
run after an accepted dwell, and do not extend the run to collect final report fields. Record
anything not observed as unverified, not failed. The 45-second entry watchdog remains in force. The
launcher measures the dwell on a monotonic clock from the observed line and allows 250 ms of
stdout/clock skew when the client exits cleanly on its own; a forced stop happens at 10,250 ms.

The fixed launcher captures the entry line and dwell outcome, stops the client process tree, and
records the matching fingerprint and evidence. The entry dwell does not verify final report fields
(`gameHost`, `gamePort`, `serverId`, `charCount`, `ggSkipped`, `encryptionFlag`, `pingsAnswered`).
Mark each field without separately captured evidence as `unverified`; a configured value is not
proof of the negotiated result.

## Server failures

If the configured login or game server is unreachable, does not respond within the applicable
timeout, or drops the session before the entry dwell completes, stop and report `FAIL` with an
explicit server connection error and the last state. Do not substitute a simulated server or a
synthetic run. Keep credentials and session data out of notes.

## Retrying live acceptance

If a live attempt fails before `IN_GAME`, or prints `IN_GAME` but the session ends before the
[entry dwell](../../PLANE.md#live-acceptance-entry-dwell) completes, record the last state and
sanitized notes, then diagnose with [`debug-l2`](../../.claude/skills/debug-l2/SKILL.md). If a fix
changes the client, refresh the applicable local evidence and obtain a fresh
[review verdict](06-review.md#repeat-review). Under `tool-policy: fixed`, budget a full
`launcher local` plus that review round. Avoid rerunning the same local commands separately unless
needed to diagnose a specific failure. The round can use the same reviewer; it is not another
required Lite role.

Rerun the pre-network gate for the current evidence. `live` computes the settings hash again at
the authorized launch and compares it with the previous attempt. Preserve the prior live-attempt
evidence; use a new run directory if the settings hash changes. A matching settings hash does
not verify account identity.

Do not retry after unconfirmed process cleanup. Stop retrying invalid credentials, an unreachable
server, or a network restriction unless a change can resolve the blocker. Once an attempt completes
the entry dwell, it is accepted: no retry or additional live check follows.

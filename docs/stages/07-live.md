# Stage 07 — Live acceptance and retries

Parent: [PLANE.md](../../PLANE.md). This file is subordinate to `PLANE.md`.

This stage is for benchmark acceptance only. A request to log in and stay online follows the
[persistent server session](../../PLANE.md#persistent-server-session) workflow instead.

## Gate

```sh
node .benchmark-tools/launcher.cjs gate <run>
node .benchmark-tools/launcher.cjs live <run> --mode dist
```

New-client acceptance (Full, Lite, and short plan) must execute the reviewed `dist/index.js`
directly from the run directory with the current Node executable. Do not rebuild after review
or use `npm run dev` as a fallback. Existing-client review with live checks may use its recorded
launch target.

`gate` refuses when local evidence is not `PASS`, the review is missing, the review fingerprint
or tools identity does not match, the fixed tools changed, the tools revision changed, or another
client is active. The gate never opens `.env`. After the gate succeeds, `live` reads `.env` once,
uses that snapshot for the child environment, and records its separate `serverSettingsHash` in live
evidence. A retry in the same directory must match the prior live settings hash. The launcher
retains the attempted runs in `evidence/live.json` and writes each
`evidence/live-dist-<attempt>.json` separately for compiled launches (`live-dev-<attempt>.json`
for explicit dev launches). A run directory cannot mix targets across attempts. It refuses to retry once entry was observed or
process-tree cleanup was not confirmed.

## Launcher verification

`launcher.cjs selftest` exercises in-process functions only: report parsing, standalone entry-line
detection, redaction, live mode selection, the settings-hash composition, and the gate's
fingerprint and tools-revision refusal. It also checks in-process that the offline evidence paths
do not access `.env`. It starts no child process. Process-tree cleanup is
confirmed by the real live run before its entry evidence is accepted, and active-client refusal is
covered by `gate`. The benchmark runs no synthetic process tree and no synthetic dispatch; record
anything not observed as unverified.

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
complete lines. A complete standalone stdout line `IN_GAME` confirms entry. Immediately stop the client and its
process tree, preserve the entry evidence and existing local/review evidence, and write the report.
The launcher must confirm cleanup before accepting the entry evidence. A final client report or
a zero child exit code is not required after an intentional stop on entry. Do not start a
second live run, wait for a keepalive interval or ping, or run further checks after entry. Record
anything not observed as unverified, not failed. The 45-second entry watchdog remains in force.

The fixed launcher captures the entry line, stops the client process tree, and records the matching
fingerprint and entry evidence. The client specification's keepalive behavior remains implemented,
but it is not checked after entry in this benchmark. The entry marker does not verify final
report fields (`gameHost`, `gamePort`, `serverId`, `charCount`, `ggSkipped`, `encryptionFlag`,
`pingsAnswered`). Mark each field without separately captured evidence as `unverified`; a
configured value is not proof of the negotiated result. Do not extend the run to collect them.

## Server failures

If the configured login or game server is unreachable or does not respond within the applicable
timeout, stop and report `FAIL` with an explicit server connection error and the last state. Do not
substitute a simulated server or a synthetic run. Keep credentials and session data out of notes.

## Retrying before entry

If a live attempt fails before `IN_GAME`, record the last state and sanitized notes, then diagnose
with [`debug-l2`](../../.claude/skills/debug-l2/SKILL.md). If a fix changes the client, refresh the
applicable local evidence and obtain a fresh [review verdict](06-review.md#repeat-review). Under
`tool-policy: fixed`, budget a full `launcher local` plus that review round. Avoid rerunning the
same local commands separately unless needed to diagnose a specific failure. The round can use the
same reviewer; it is not another required Lite role.

Rerun the pre-network gate for the current evidence. `live` computes the settings hash again at
the authorized launch and compares it with the previous attempt. Preserve the prior live-attempt
evidence; use a new run directory if the settings hash changes. A matching settings hash does
not verify account identity.

Do not retry after unconfirmed process cleanup. Stop retrying invalid credentials, an unreachable
server, or a network restriction unless a change can resolve the blocker. Once `IN_GAME` is
observed, stop and report immediately; no retry or additional check follows.

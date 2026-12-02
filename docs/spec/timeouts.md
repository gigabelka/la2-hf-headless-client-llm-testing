<!-- Retained specification snapshot derived from plan revision 4 (commit 275a53b); amended in plan revision 12. PLANE.md is authoritative on conflicts. -->

## TIMEOUTS & LIVENESS

> Benchmark note: PLANE.md stage 07 requires the live entry dwell after `IN_GAME`; the final
> post-entry report is not collected in benchmark acceptance.

Every wait in this client is bounded, so a mistake surfaces as a named failure in seconds instead
of a silent hang. These numbers are part of the spec — use them as written.

| Wait                                        | Budget | On expiry                                      |
| ------------------------------------------- | ------ | ---------------------------------------------- |
| TCP connect (each of the two connections)   | 10 s   | FAIL, `notes = connect timeout <host>:<port>`  |
| `WAIT_*` states other than `WAIT_GG_AUTH`    | 15 s   | FAIL, `notes = timeout in <state>`             |
| `WAIT_GG_AUTH` specifically                 | 3 s    | **not** a failure — see below                  |
| reaching `IN_GAME`                         | 45 s   | FAIL, `notes = watchdog: <last state>`         |
| keepalive after `IN_GAME`                   | 10 s   | success: close the socket, report PASS, exit 0 |

- **`WAIT_GG_AUTH` has its own exit rule.** After `RequestGGAuth`, wait up to 3 s for
  `GGAuth 0x0B`. Route a real response, silence, and an unexpected opcode through one transition
  that enters `WAIT_LOGIN_OK` and sends `RequestAuthLogin`. Pass the received response when present,
  including `0`, and set `ggSkipped = false`. For silence or an unexpected opcode, set
  `ggSkipped = true` and send response `0`. After sending, redispatch any unexpected packet once
  in `WAIT_LOGIN_OK` using its already-decoded body. This overrides the unknown-packet rule in
  `WAIT_GG_AUTH` and lets a triggering `LoginFail` reach the normal failure handler.
- **The per-state 15 s budget is a no-progress timer, not a deadline.** Arm it only in `WAIT_*`
  states other than `WAIT_GG_AUTH`. Restart it on every successfully parsed frame while in an
  eligible state, including ignored packets and pings. A loaded server can take well over 15 s to get
  from `EnterWorld` to `UserInfo` while sending traffic the whole time; that is a healthy
  connection, not a failure. Clear this timer on entry to `IN_GAME`; no post-entry frame,
  including a ping or ignored packet, may rearm it.
- **The 45 s watchdog bounds entry into the world.** Start it at the beginning of `main()` and
  pass its abort signal to both stages. On expiry, abort the active stage with the named watchdog
  error. When the game stage prints `IN_GAME`, call `onInGame` synchronously so `index.ts` can clear
  the watchdog before keepalive.
- For a timed standalone run, the 10 s keepalive window starts when the complete `IN_GAME` line is
  written; a disconnect before it completes is a FAIL. Benchmark acceptance requires the
  [same entry dwell](../../PLANE.md#live-acceptance-entry-dwell), then stops the client. Persistent
  `--stay-online` mode has no fixed session deadline after entry.
- Settle each stage promise exactly once. Reject on abort, timeout, an explicit server failure, or
  `onClose` before the stage succeeds. `Connection` logs socket errors and signals the FSM
  through `onClose`. Mark the stage terminal before closing its socket so the resulting close
  event cannot replace the outcome. Clear stage timers and remove the abort listener on every exit.
  Clear the watchdog in `index.ts` on every final exit.

---


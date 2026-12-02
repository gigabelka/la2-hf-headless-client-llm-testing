<!-- Retained specification snapshot (plan revision 4, commit 275a53b). PLANE.md is authoritative on conflicts. -->

## TIMEOUTS & LIVENESS

> Benchmark note: PLANE.md stage 07 stops at `IN_GAME`; the 60 s keepalive and ping replies are
> unverified in benchmark acceptance and verified only by a standalone run.

Every wait in this client is bounded, so a mistake surfaces as a named failure in seconds instead
of a silent 60-second hang. These numbers are part of the spec — use them as written.

| Wait                                        | Budget | On expiry                                      |
| ------------------------------------------- | ------ | ---------------------------------------------- |
| TCP connect (each of the two connections)   | 10 s   | FAIL, `notes = connect timeout <host>:<port>`  |
| `WAIT_*` states other than `WAIT_GG_AUTH`    | 15 s   | FAIL, `notes = timeout in <state>`             |
| `WAIT_GG_AUTH` specifically                 | 3 s    | **not** a failure — see below                  |
| reaching `IN_GAME`                         | 45 s   | FAIL, `notes = watchdog: <last state>`         |
| keepalive after `IN_GAME`                   | 60 s   | success: close the socket, report PASS, exit 0 |

- **`WAIT_GG_AUTH` has its own exit rule.** After `RequestGGAuth`, wait up to 3 s for
  `GGAuth 0x0B`. Route a real response, silence, and an unexpected opcode through one transition
  that enters `WAIT_LOGIN_OK` and sends `RequestAuthLogin`. Pass the received response when present,
  including `0`, and set `ggSkipped = false`. For silence or an unexpected opcode, set
  `ggSkipped = true` and send response `0`. After sending, redispatch any unexpected packet once
  in `WAIT_LOGIN_OK` using its already-decoded body. This overrides the unknown-packet rule in
  `WAIT_GG_AUTH` and lets a triggering `LoginFail` reach the normal failure handler.
- **The per-state 15 s budget is a no-progress timer, not a deadline.** Restart it on every frame
  the client successfully parses in that state — an unknown packet it drops and a ping it answers
  included. Only 15 s of total silence is a timeout. A loaded server can take well over 15 s to get
  from `EnterWorld` to `UserInfo` while sending traffic the whole time; that is a healthy
  connection, not a failure.
- **The 45 s watchdog bounds entry into the world.** Start it at the beginning of `main()` and
  pass its abort signal to both stages. On expiry, abort the active stage with the named watchdog
  error. When the game stage prints `IN_GAME`, call `onInGame` synchronously so `index.ts` can clear
  the watchdog before keepalive.
- The 60 s keepalive starts when `IN_GAME` is printed. A disconnect before the window completes
  is a FAIL, including after the 45 s watchdog has been cleared.
- Settle each stage promise exactly once. Reject on abort, timeout, an explicit server failure, or
  `onClose` before the stage succeeds. `Connection` logs socket errors and signals the FSM
  through `onClose`. Mark the stage terminal before closing its socket so the resulting close
  event cannot replace the outcome. Clear stage timers and remove the abort listener on every exit.
  Clear the watchdog in `index.ts` on every final exit.

---


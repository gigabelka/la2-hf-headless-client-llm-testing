<!-- Retained specification snapshot derived from plan revision 4 (commit 275a53b); amended in plan revision 12. PLANE.md is authoritative on conflicts. -->

## FINAL DELIVERABLE

> Benchmark note: PLANE.md stage 07 requires the live entry dwell after `IN_GAME`; the ping reply
> count and final post-entry report are not collected in benchmark acceptance.

A complete, compiling client. `npm run typecheck` is clean. Running `npm run dev` with live settings
passes every crypto self-test and KAT before opening sockets, connects
end-to-end, prints `IN_GAME`, answers pings for 10 s, prints exactly one `=== REPORT ===` with
`status: PASS`, and exits 0. A failure of any kind ends the same way within the budgets of
`## TIMEOUTS & LIVENESS`: one report, `status: FAIL`, non-zero exit — never a hang. No extra
features.

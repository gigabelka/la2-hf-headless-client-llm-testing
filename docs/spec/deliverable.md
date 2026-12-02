<!-- Source: PLANE.md appendix, lines 1865-1872. PLANE.md is authoritative. -->

## FINAL DELIVERABLE

A complete, compiling client. `npm run typecheck` is clean. Running `npm run dev` with live settings
passes every crypto self-test and KAT before opening sockets, connects
end-to-end, prints `IN_GAME`, answers pings for 60 s, prints exactly one `=== REPORT ===` with
`status: PASS`, and exits 0. A failure of any kind ends the same way within the budgets of
`## TIMEOUTS & LIVENESS`: one report, `status: FAIL`, non-zero exit — never a hang. No extra
features.

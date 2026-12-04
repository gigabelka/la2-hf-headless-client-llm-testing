# Stage 03 — Crypto gate

Parent: [PLANE.md](../../PLANE.md). This file is subordinate to `PLANE.md`.

The six crypto modules, `src/crypto/selfTests.ts`, and `src/selftest.ts` are extracted verbatim by
the listing tool from [the listings](../spec/listings.md). Do not rewrite, simplify, or retype the
algorithms. The expected KAT hex and the Init decryption vector are part of the specification.

## Checks

```sh
npm run selftest
npm run typecheck
```

Continue when both exit `0` and the standalone tests report `self-tests: 12/12`. The standalone
tests open no sockets. The listing comparison also verifies the unchanged KAT vectors as part of
the source comparison.

The two later runtime checks (`modulus is 128 bytes` and `charCount >= 1`) are added by the FSM
stage and bring a successful **standalone** run to `self-tests: 14/14`. Benchmark acceptance does
not require `14/14`: it requires the [entry dwell](../../PLANE.md#live-acceptance-entry-dwell), so
`14/14` is unverified there and must not be synthesized. Do not move the crypto checks into the
socket phase.

## Failure

Do not open sockets over red crypto. If a KAT or round-trip fails, compare the file with the
listing again and preserve the expected vectors. In fixed runs, `listings.cjs verify` checks the
source listings against the manifest; `compare` checks the extracted files against the source.
If `verify` passes but `compare` reports a missing or changed run file, restore that file from
the exact listing and rerun the affected checks. Do not patch the copied tools. If the source
verification or fixed-tool selftest fails, or tool incompatibility is otherwise confirmed, record
`FIX_TOOLS.md`, mark the fixed series `BLOCKED`, and fix the repository rather than the run copy.

Continue to [FSM](04-fsm.md).

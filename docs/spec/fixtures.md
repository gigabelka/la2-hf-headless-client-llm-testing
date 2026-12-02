<!-- Source: PLANE.md appendix, lines 1849-1864. PLANE.md is authoritative. -->

### Synthetic Init fixtures

Use a protocol-valid Init body for socket-free login dispatch tests that enter through `WAIT_INIT`.
The unchanged Init KAT in `src/crypto/selfTests.ts` exercises decryption and decodes to opcode
`0x93`. Feeding it to the login FSM produces an unexpected-opcode drop and can end in
`timeout in WAIT_INIT`.

Build the fixture with opcode `0x00` and a synthetic modulus in the [Init field layout](#part-a--login-server).
When constructing the encrypted fixture, invert `decryptInit` using the rolling XOR and static-key
Blowfish encryption. When writing the XOR words in decryption order from the stored accumulator,
update it by subtracting the plaintext word with 32-bit wraparound. Validate the scrambled modulus
by unscrambling it back to the synthetic modulus. Assert that `decryptInit` reproduces the full
expected plaintext before sending the framed fixture through the stub.

---


<!-- Retained specification snapshot derived from plan revision 4 (commit 275a53b); amended in plan revision 12. PLANE.md is authoritative on conflicts. -->

## TROUBLESHOOTING (common failure modes)

- **`npm run dev` dies before printing anything.** Module format. `SyntaxError: Cannot use import
  statement outside a module` calls for checking `"type": "module"` in `package.json`.
  For `ERR_MODULE_NOT_FOUND` on an existing file, check explicit `.ts` specifiers in the source.
  If the failure occurs only in `dist/`, check both import-extension compiler options and parse
  the emitted imports as described in [Acceptance checks](#acceptance-checks).
- **Native type-stripping rejects source syntax.** Check for enums, namespaces, or constructor
  parameter properties. Use the forms under [Project setup](#project-setup).
- **`tsc` fails with TS1484 "is a type and must be imported using a type-only import".**
  `verbatimModuleSyntax` is on and `src/types.ts` exports only types. Write
  `import type { Config } from "../types.ts";` — the `type` keyword is mandatory in every module
  that touches a shared type. See the note under `### tsconfig.json`.
- **A KAT is red but its round-trip is green.** Compare the implementation and test inputs with
  `## REUSABLE CODE`. Preserve the expected hex and require all 12 checks before socket access.
- **Blowfish decodes as garbage / round-trip fails.** Verify
  `blowfishDecrypt(blowfishEncrypt(x, k), k).equals(x)` before any socket I/O. Use pure TypeScript
  (no `node:crypto`), 8-byte blocks, ECB, no padding.
- **Init won't decode.** Static-key Blowfish decrypt → `decXORPass` → drop the last 8 bytes. No
  checksum on Init.
- **LoginFail right after AuthLogin.** RSA: unscramble modulus, use `RSA_NO_PADDING`, 128-byte
  plaintext with login at `0x5E` and password at `0x6E` (ASCII).
- **Checksum mismatch / server drops you on login.** Outgoing login packets: pad to 4 bytes, append
  8 zero bytes, pad to 8, write the XOR checksum into the **last 4 bytes** of the padded body, then
  Blowfish-encrypt. Length prefix is measured on the encrypted body.
- **Wrong opcodes / nothing happens on the game server.** You used the textbook L2 opcodes. Use the
  HighFive OPCODE MAP exactly (ProtocolVersion `0x0E`, CryptInit `0x2E`, AuthRequest `0x2B`, …).
- **AuthRequest rejected.** Key order is `playOkId2, playOkId1, loginOkId1, loginOkId2`. No trailing
  language field.
- **CharacterSelected ignored.** You must append exactly 14 zero bytes after the slot index.
- **No UserInfo after EnterWorld / silent disconnect.** You forgot the 104 bytes of padding, or you
  skipped RequestKeyMapping. HighFive enter-world = RequestKeyMapping (`0xD0 0x0021`) then EnterWorld
  `0x11` + `b[104]` zeros.
- **Game packets look scrambled.** Verify `gameCrypt.init(xorKey, flag !== 0)` and
  `decrypt(encrypt(x)).equals(x)`. Static key tail: `c8 27 93 01 a1 6c 31 97`. See HARD CONSTRAINTS
  #7 for flag behavior.
- **Connection closes near the end of keepalive.** Measure from `IN_GAME` and check the final report.
  After 10 s of successful keepalive, the client closes the socket and reports `PASS`. If the server
  closes it before the deadline, check whether each received `0xD3` or `0xFE 0x00D3` got the expected
  `0xA8` pong (13-byte body, 15-byte frame).
- **`send()` writes garbage / server rejects frames.** `Connection.send(body)` expects the body
  WITHOUT the 2-byte length prefix and prepends it internally. Do not prepend the length yourself.
- **The opcode is wrong and every field is shifted by two bytes.** You parsed the frame instead of
  the body. `onPacket` delivers the length prefix too: `frame.subarray(2)` first, decrypt, then read
  from offset 0. See `## PACKET PIPELINE`.
- **The game stream decodes for a few packets and then turns to noise.** Check that each encrypted
  incoming body advances the receive key exactly once, including bodies ignored by the current state.
- **The run hangs with no further output.** Check the inactivity timers, the special
  `WAIT_GG_AUTH` rule, the watchdog before `IN_GAME`, and stage cleanup. A server close
  before the active stage succeeds must reject that stage.
- **The process never exits after the keepalive.** A timer is still armed. Clear the per-state
  timeout, the watchdog and the keepalive timer before resolving.
- **The game host is unreachable / looks reversed.** The `b[4] ip` of a `ServerList` record is four
  octets in order, not an `int32LE`. Read it with `readBytes(4)`.
- **Everything worked but the report says `FAIL`.** `report()` returns `FAIL` whenever `notes` is
  non-empty. Pass `notes` only for an actual failure.
- **Duplicate EnterWorld warning.** If `UserInfo` arrives before `CharSelected`, guard the enter-world
  sequence so it runs at most once.
- **`timeout in WAIT_USER_INFO` although the character clearly entered the world.** Either `0x32`
  arrived while you were still in `WAIT_CHAR_SELECTED` and you went on to wait for a *second* one —
  that packet **was** the `UserInfo` (see `### PART B`) — or your per-state timer is a deadline
  instead of a no-progress timer: it must restart on every frame parsed in the state, dropped and
  ping frames included.
- **`unknown packet budget exhausted in WAIT_USER_INFO`.** That state is exempt from the counter;
  a HighFive server sends dozens of ignorable packets between `EnterWorld` and `UserInfo`.
- **The game stream is noise from the very first packet after `CryptInit`.** Check that the key
  starts after the status byte and that the cipher is initialized only after parsing the plaintext
  `CryptInit`.
- **Connection closes before the active stage succeeds.** Reject the stage promise and let
  `index.ts` report `FAIL`. This includes a game disconnect before keepalive completes.


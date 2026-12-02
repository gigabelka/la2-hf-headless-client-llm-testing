<!-- Retained specification snapshot derived from plan revision 4 (commit 275a53b); amended in plan revision 12. PLANE.md is authoritative on conflicts. -->

### PART B — GAME SERVER (flag-driven 16-byte shifting XOR)

> Connect to the game host/port. ProtocolVersion is sent raw; after CryptInit apply game encryption
> per HARD CONSTRAINTS #7.

Flow: `→ ProtocolVersion | CryptInit ← | → AuthRequest | CharSelectInfo ← | → CharacterSelected |
CharSelected ← | → RequestKeyMapping + EnterWorld | UserInfo ← ⇒ IN_GAME | (loop) ping/pong`.

`GameClient` FSM states: `WAIT_CRYPT_INIT → WAIT_CHAR_LIST → WAIT_CHAR_SELECTED →
WAIT_USER_INFO → IN_GAME`. Log every transition via `logState`; `assertState` guards the transition,
never the incoming opcode. Decode every frame through `## PACKET PIPELINE` and bound every wait per
`## TIMEOUTS & LIVENESS`.

**Unknown packets.** The server sends plenty of packets this client has no use for, and it sends
them in **every** state — not only around character selection. Decrypt the body, log the opcode,
drop it. The budget is **10 unknown packets per entry into a state**: the counter resets on every
transition, so a state entered twice gets a fresh 10. The 11th within one entry is a FAIL carrying
that opcode and the state in `notes`.

Two states are **exempt from the counter entirely**: `WAIT_USER_INFO` and `IN_GAME`. Between
`EnterWorld` and `UserInfo` a HighFive server routinely sends dozens of packets this client
ignores (quest list, SSQ info, macro list, skill list, `0xFE` sub-packets), so a budget of 10 there
would fail a correct client against a correct server. In those two states drop every unexpected
packet silently and do not count it.

A ping is **never** an unknown packet: answer it per the keepalive rule below, in any state from
`WAIT_CRYPT_INIT` onwards, and do not count it.

Dropping a body **before** decrypting it desynchronizes `GameCrypt` for the rest of the session —
see the last invariant in `## PACKET PIPELINE`.

**ProtocolVersion (→ `0x0E`)**: `C 0x0E` + `D L2_PROTOCOL`. Sent immediately on connect, **raw**
(no game encryption yet). Complete frame for protocol 267: `07 00 0e 0b 01 00 00`.

**CryptInit (← `0x2E`)** initializes encryption. Read the key at the specified offset to keep the
cipher synchronized. Handle any earlier pings as plaintext.
Offsets in the **body** (after `frame.subarray(2)`; this body is **not** encrypted):

| Off | Type   | Field                                                           |
| --- | ------ | --------------------------------------------------------------- |
| 0   | C      | opcode `0x2E`                                                   |
| 1   | C      | status (zero rejects the protocol)                              |
| 2   | b[8]   | `xorKey` → `gameCrypt.init(xorKey, …)`                          |
| 10  | D      | `encryptionFlag` (non-zero ⇒ enable the cipher)                  |
| 14  | …      | rest, ignore                                                    |

Complete frame for `status = 1`, `xorKey = 01..08` and flag `1` — a 14-byte body in a 16-byte
frame: `1000 2e 01 0102030405060708 01000000`. Call
`gameCrypt.init(xorKey, encryptionFlag !== 0)` and apply encryption per HARD CONSTRAINTS #7.

Parse this plaintext body and fail if the status is zero before calling `init`. When encryption is
enabled, the first encrypted body sent by the client is `AuthRequest`.

**AuthRequest (→ `0x2B`)** — encrypted only when the CryptInit flag was non-zero (see HARD CONSTRAINTS
#7): `C 0x2B` + `S username` + `D playOkId2` + `D playOkId1` + `D loginOkId1` + `D loginOkId2`.
HighFive has no trailing language field. Example frame for username `qwerty`,
`loginOkId1/2 = 0x11111111/0x22222222`, `playOkId1/2 = 0x33333333/0x44444444` and encryption flag
`0`: `2100 2b 710077006500720074007900 0000 44444444 33333333 11111111 22222222` — a 31-byte body
in a 33-byte frame. With the flag non-zero the same body is XOR-encrypted and only the length
prefix stays readable.

**CharSelectInfo (← `0x09`)**: `C 0x09` + `D charCount` + per-character data. You only need to
confirm `charCount >= 1` (through `check`) and log the count — do not parse the per-character
block. `L2_CHAR_SLOT` is sent as configured; this client does not validate it against `charCount`.

**CharacterSelected (→ `0x12`)**: `C 0x12` + `D L2_CHAR_SLOT` + `b[14]` zeros.
(The 14 zero bytes are required.) Complete frame for slot 0 with encryption flag `0`:
`1500 12 00000000 0000000000000000000000000000` — a 19-byte body in a 21-byte frame.

**CharSelected confirm (← `0x0B`)**: just the opcode (and char details you can ignore). Some servers
skip this and jump straight to UserInfo — handle both:

- **`0x0B` arrives:** send the enter-world sequence below, move to `WAIT_USER_INFO`, wait for `0x32`.
- **`0x32` arrives instead**, while still in `WAIT_CHAR_SELECTED`: send the enter-world sequence,
  then treat **this same packet** as the `UserInfo` you were going to wait for — print `IN_GAME`
  and go straight to `IN_GAME`. Do **not** afterwards wait for another `0x32`: there will not be
  one, and the 15 s budget of `WAIT_USER_INFO` would expire on a perfectly healthy connection.

Either way the enter-world sequence is sent **at most once per run** — guard it with a flag.

**EnterWorld sequence (→):** send `RequestKeyMapping` as the extended packet `0xD0 0x0021`, then
`EnterWorld 0x11` + `b[104]` zeros (the 104 zero bytes are mandatory). Each of the two is sent **at
most once per run**. Complete frames with encryption flag `0`: `RequestKeyMapping` = `0500 d0 2100`
(3-byte body, 5-byte frame — the sub-opcode is a `uint16LE`, hence `2100` and not `21`);
`EnterWorld` = `6b00 11` followed by 104 zero bytes (105-byte body, 107-byte frame).

**UserInfo (← `0x32`)**: the character is now in the world. **Print `IN_GAME`.** You don't need to
parse its fields for this task.

**Keepalive — NetPingRequest (← `0xD3` or `0xFE 0x00D3`) / NetPing pong (→ `0xA8`):** in
**every** state from `WAIT_CRYPT_INIT` onwards, route the plain opcode (`C 0xD3` + `D pingId`) and the
server-extended form (`C 0xFE` + `H 0x00D3` + `D pingId`) to one reply handler before unknown-packet
accounting. Consume the extended sub-opcode before reading the ID. Use the shared send path to keep
replies plaintext before `CryptInit` and honor the flag afterward. Increment `pingsAnswered` once
per reply. The NetPing body is
`C 0xA8` + `D pingId` + `D 0x00000000` + `D 0x00080000` — a **13-byte body, 15 bytes on the wire**
once `send()` has prepended the length. Complete frame for `pingId = 1` with encryption flag `0`:
`0f00 a8 01000000 00000000 00000800` (the trailing field is the `int32LE` value `0x00080000`, i.e.
the byte sequence `00 00 08 00`). Keep the process alive for the 10 s of
`## TIMEOUTS & LIVENESS`, then close and exit 0.

---


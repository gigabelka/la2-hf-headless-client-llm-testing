<!-- Retained specification snapshot (plan revision 4, commit 275a53b). PLANE.md is authoritative on conflicts. -->

## PROTOCOL REFERENCE (field-by-field)

Field types: `C`=uint8 (1), `H`=uint16LE (2), `D`=int32LE (4), `Q`=int64LE (8), `S`=UTF-16LE
null-terminated string, `b[n]`=`n` raw bytes.

### PART A — LOGIN SERVER

Flow: `Init → RequestGGAuth → GGAuth → RequestAuthLogin → LoginOk → RequestServerList →
ServerList → RequestServerLogin → PlayOk`.

`LoginClient` FSM states: `WAIT_INIT → WAIT_GG_AUTH → WAIT_LOGIN_OK → WAIT_SERVER_LIST →
WAIT_PLAY_OK`. Log every transition via `logState`; `assertState` guards the transition, never the
incoming opcode (see the note under `### src/debug/DebugTools.ts`). Decode every frame through
`## PACKET PIPELINE` and bound every wait per `## TIMEOUTS & LIVENESS`. Tolerate up to 10 unknown
packets per entry into a state here too — the counter resets on every transition: log the opcode and
drop it; the 11th within one entry is a FAIL with the opcode and the state in `notes`. The one place
this rule yields is `WAIT_GG_AUTH`, where the 3 s rule of `## TIMEOUTS & LIVENESS` takes
precedence: a non-`0x0B` packet there is not an unknown packet to drop, it is the signal that GG was
skipped.

**Init (← `0x00`)** starts the login handshake and uses `LoginCrypt.decryptInit`. After decrypting, read:

| Off | Type   | Field                                                 |
| --- | ------ | ----------------------------------------------------- |
| 0   | C      | opcode `0x00`                                         |
| 1   | D      | sessionId                                             |
| 5   | D      | protocol revision                                     |
| 9   | b[128] | scrambled RSA modulus → run `unscrambleModulus`       |
| 137 | b[16]  | unknown (skip)                                        |
| 153 | b[16]  | **Blowfish session key** → `LoginCrypt.setSessionKey` |

Read the login revision field to preserve the `Init` layout. It is informational (for example,
`0xC621` / `50721`); do not reject `Init` based on that value or compare it with `L2_PROTOCOL`.
`L2_PROTOCOL=267` is for the game-server [`ProtocolVersion`](protocol-game.md), opcode `0x0E`.
Existing validation of malformed `Init` still applies.

Call `setSessionKey` **while still handling `Init`**, before anything is sent. Every client→server
login packet from `RequestGGAuth` onwards is Blowfish-encrypted with that key; a key installed one
packet too late means the first outgoing packet leaves in clear text and the server drops you.

**RequestGGAuth (→ `0x07`)**: `C 0x07` + `D sessionId` + `b[16]` GG constants
(`0x00000123, 0x00004567, 0x000089AB, 0x0000CDEF` as four `D`, i.e. the bytes
`23 01 00 00 67 45 00 00 ab 89 00 00 ef cd 00 00`) + `b[19]` zeros — a 40-byte body before
encryption. Many servers skip GGAuth entirely and answer with **silence**: the 3-second rule in
`## TIMEOUTS & LIVENESS` is how you leave `WAIT_GG_AUTH`.

**GGAuth (← `0x0B`)**: `C 0x0B` + `D response` (keep `response`).

**RequestAuthLogin (→ `0x00`)**: `C 0x00` + `b[128]` = `encryptCredentials(username, password,
unscrambledModulus)` + `D ggResponse` + the fixed 43-byte GG block:

```
23 01 00 00 67 45 00 00 ab 89 00 00 ef cd 00 00 08 00 00 00
00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00
```

**LoginOk (← `0x03`)**: `C 0x03` + `D loginOkId1` + `D loginOkId2`. (`LoginFail 0x01` + `C reason`
means stop.)

**RequestServerList (→ `0x05`)**: `C 0x05` + `D loginOkId1` + `D loginOkId2` + `D 0x04000000`.
The last field is the `int32LE` **value** `0x04000000`, which puts the bytes `00 00 00 04` on the
wire — write the value, not the dump. Example body before encryption, with
`loginOkId1 = 0x11111111` and `loginOkId2 = 0x22222222`: `05 11111111 22222222 00000004`
(13 bytes). `RequestServerLogin` with `serverId = 2` is `02 11111111 22222222 02` (10 bytes). The
2-byte length prefix is added by `send()` **after** `LoginCrypt.encrypt` has padded the body, so it
is larger than these numbers.

**ServerList (← `0x04`)**: `C 0x04` + `C serverCount` + `C 0x00`, then `serverCount` records:
`C id` + `b[4] ip` + `D port` + `C ageLimit` + `C pvp` + `H online` + `H maxPlayers` +
`C status` + `D 0` + `C 0`. **Each record is exactly 21 bytes** — if the reader sits anywhere else
after one record, the whole rest of the list is garbage. Pick the record where
`id == L2_SERVER_ID`; if nothing matches, that is a FAIL listing the ids you did find in `notes` —
never silently fall back to the first record.

`b[4] ip` are the four octets in order, so
`gameHost = ip[0] + "." + ip[1] + "." + ip[2] + "." + ip[3]`. The little-endian rule of HARD
CONSTRAINTS #2 covers integers, **not** these four bytes: read them with `readBytes(4)`, never as a
`D`, or the address comes out reversed.

`gamePort` is the record's `D port` when it is in the TCP port range 1–65535. Otherwise use
`L2_GAME_PORT`. A truncated record fails parsing.

`L2_GAME_IP` is an **optional** escape hatch for `gameHost`: when it is set and non-empty, use it
instead of the record's ip and log that you overrode it. Test and private servers often advertise
`127.0.0.1` or an internal address in their server list, which is unreachable from wherever this
client actually runs, and without an override such a run has no way to finish. When `L2_GAME_IP` is
unset — the normal case — the record's ip wins and there is still no other fallback.

**RequestServerLogin (→ `0x02`)**: `C 0x02` + `D loginOkId1` + `D loginOkId2` + `C serverId`.

**PlayOk (← `0x07`)**: `C 0x07` + `D playOkId1` + `D playOkId2`. (`PlayFail 0x06` means stop.)

The four session ids are read with `readInt32LE` and written back with `writeInt32LE` —
`PacketReader`/`PacketWriter` have no unsigned 32-bit helpers, on purpose. The bits round-trip
exactly, which is all the server cares about, so an id may legitimately appear as a **negative**
number in memory. Keep the session ids out of logs and artifacts. Do not use a hand-rolled unsigned
read, which is how a correct value becomes a wrong one.

**Carry forward to the game stage:** `loginOkId1`, `loginOkId2`, `playOkId1`, `playOkId2`,
the resolved `gameHost`/`gamePort`, and `ggSkipped` (false when `GGAuth` was received).
Close the login connection. `index.ts` adds the configured username to form `GameInput` and
passes it in memory.


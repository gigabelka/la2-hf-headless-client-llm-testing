<!-- Retained specification snapshot (plan revision 4, commit 275a53b). PLANE.md is authoritative on conflicts. -->

## PACKET PIPELINE

Framing, crypto and parsing meet in exactly one place. Get this wrong and every field reads two
bytes off — which looks exactly like broken crypto and sends you to the wrong part of
`## TROUBLESHOOTING`.

**Receive.** `Connection.onPacket(frame)` hands you the **whole frame, length prefix included**:

```typescript
// frame = [uint16LE size][body], where body is encrypted-or-plain per the table below
const body = frame.subarray(2);     // 1. the size field is never encrypted - drop it
const plain = decryptBody(body);    // 2. stage-specific, see the table
const r = new PacketReader(plain);  // 3. parse from the START of the body
const opcode = r.readUInt8();       // 4. "Off 0" in PROTOCOL REFERENCE is THIS byte
```

| Stage | Which packet            | `decryptBody` is                                          |
| ----- | ----------------------- | --------------------------------------------------------- |
| Login | while waiting for `Init` | `loginCrypt.decryptInit(body)`                            |
| Login | after accepting `Init`  | `loginCrypt.decrypt(body)` with the installed session key |
| Game  | before initialization, including `CryptInit` | plaintext, bypass `GameCrypt` |
| Game  | after initialization    | `gameCrypt.decrypt(body)` (identity when the flag is 0) |

**Send.** Build the body with `PacketWriter` — opcode + payload, **no length** — encrypt it, then
hand it to `send()`, which prepends the length itself:

```typescript
const body = new PacketWriter().writeUInt8(OPCODES.game.out.AuthRequest)/* … */.toBuffer();
conn.send(gameCrypt.encrypt(body)); // send() writes [uint16LE body.length + 2][body]
```

Invariants, in the order they are usually broken:

- The 2-byte length is **never** encrypted, in either direction, in either stage. It is measured on
  the encrypted body.
- Every offset in `## PROTOCOL REFERENCE` is counted from the opcode byte = 0, i.e. from the
  **decrypted body** — never from the frame.
- `Connection.send()` prepends the length. Doing it yourself gives a double prefix, and the server
  drops you without a word.
- Blowfish is ECB without padding: any body handed to it must be a multiple of 8. A login body that
  is not (`body.length % 8 !== 0`) is a framing bug — fail with that length in `notes` rather than
  letting `blowfishDecrypt` throw.
- A client extended packet carries its `uint16LE` sub-opcode **inside** the body:
  `[0xD0][uint16LE sub][payload]`. A server extended packet arrives as `[0xFE][uint16LE sub][…]`.
- **Decrypt every encrypted body exactly once in arrival order, including ignored packets.**
  `GameCrypt` advances its receive key for each decrypted body and its send key for each encrypted
  body. Dispatch or drop only after the receive step. Redispatch an already-decoded packet directly.

---


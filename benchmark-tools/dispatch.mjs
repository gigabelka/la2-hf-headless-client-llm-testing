#!/usr/bin/env node
'use strict';

// Socket-free login/game dispatch fixtures.
// The driver runs the compiled client under net-shim.mjs and speaks the protocol
// from memory. No real socket is ever opened.

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const STATIC_KEY = Buffer.from([
  0x6b, 0x60, 0xcb, 0x5b, 0x82, 0xce, 0x90, 0xb1,
  0xcc, 0x2b, 0x6c, 0x55, 0x6c, 0x6c, 0x6c, 0x6c,
]);
const SESSION_KEY = Buffer.from('0123456789abcdef', 'ascii');
const RSA_MODULUS = Buffer.from('c1'.repeat(128), 'hex');
const GAME_KEY = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]);
const GAME_PORT = 7777;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function frame(body) {
  const out = Buffer.alloc(2 + body.length);
  out.writeUInt16LE(body.length + 2, 0);
  body.copy(out, 2);
  return out;
}

function u8(value) {
  return Buffer.from([value & 0xff]);
}

function i32(value) {
  const out = Buffer.alloc(4);
  out.writeInt32LE(value | 0, 0);
  return out;
}

function u16(value) {
  const out = Buffer.alloc(2);
  out.writeUInt16LE(value & 0xffff, 0);
  return out;
}

function concat(...parts) {
  return Buffer.concat(parts.map((part) => Buffer.from(part)));
}

function scrambleModulus(modulus) {
  const n = Buffer.from(modulus);
  // Inverse of unscrambleModulus, applied in reverse order.
  for (let i = 0; i < 4; i += 1) {
    const t = n[i];
    n[i] = n[0x4d + i];
    n[0x4d + i] = t;
  }
  for (let i = 0; i < 0x40; i += 1) n[i] ^= n[0x40 + i];
  for (let i = 0; i < 4; i += 1) n[0x0d + i] ^= n[0x34 + i];
  for (let i = 0; i < 0x40; i += 1) n[0x40 + i] ^= n[i];
  return n;
}

function encryptInit(plaintext) {
  // plaintext must be 176 bytes; the ciphertext is 184 bytes.
  if (plaintext.length !== 176) throw new Error(`Init plaintext must be 176 bytes, got ${plaintext.length}`);
  const raw = Buffer.alloc(184);
  plaintext.copy(raw, 0);
  // The last 8 bytes hold the rolling-XOR key. Zero is a valid key.
  let ecx = 0;
  for (let pos = raw.length - 12; pos >= 4; pos -= 4) {
    const word =
      raw[pos] |
      (raw[pos + 1] << 8) |
      (raw[pos + 2] << 16) |
      (raw[pos + 3] << 24);
    const enc = (word ^ ecx) >>> 0;
    raw[pos] = enc & 0xff;
    raw[pos + 1] = (enc >>> 8) & 0xff;
    raw[pos + 2] = (enc >>> 16) & 0xff;
    raw[pos + 3] = (enc >>> 24) & 0xff;
    // decXORPass advances ecx by the plaintext word it recovers, not by the wire word.
    ecx = (ecx - word) >>> 0;
  }
  return raw;
}

function initPlaintext() {
  const plain = Buffer.alloc(176, 0);
  plain[0] = 0x00; // Init opcode
  i32(0x12345678).copy(plain, 1); // sessionId
  i32(267).copy(plain, 5); // protocol
  scrambleModulus(RSA_MODULUS).copy(plain, 9);
  // 16 unknown bytes at 137..153 remain zero.
  SESSION_KEY.copy(plain, 153);
  // 7 bytes of padding at 169..176 remain zero.
  return plain;
}

function serverListBody() {
  const record = Buffer.alloc(21);
  record[0] = 2; // server id
  record[1] = 127;
  record[2] = 0;
  record[3] = 0;
  record[4] = 1;
  i32(GAME_PORT).copy(record, 5);
  // ageLimit, pvp, online, maxPlayers, status, D 0, C 0 stay zero.
  return concat(u8(0x04), u8(1), u8(0), record);
}

function pingBody(opcode, pingId) {
  return concat(u8(opcode), i32(pingId));
}

function extendedPingBody(pingId) {
  return concat(u8(0xfe), u16(0x00d3), i32(pingId));
}

function pongBody(pingId) {
  return concat(u8(0xa8), i32(pingId), i32(0), i32(0x00080000));
}

async function loadCrypto(runDir) {
  const base = path.join(runDir, 'dist');
  const blowfish = await import(pathToFileURL(path.join(base, 'crypto', 'Blowfish.js')).href);
  const loginCryptModule = await import(pathToFileURL(path.join(base, 'crypto', 'LoginCrypt.js')).href);
  const gameCryptModule = await import(pathToFileURL(path.join(base, 'crypto', 'GameCrypt.js')).href);
  const rsa = await import(pathToFileURL(path.join(base, 'crypto', 'ScrambledRsaKey.js')).href);
  return {
    blowfishEncrypt: blowfish.blowfishEncrypt,
    LoginCrypt: loginCryptModule.LoginCrypt,
    GameCrypt: gameCryptModule.GameCrypt,
    unscrambleModulus: rsa.unscrambleModulus,
  };
}

async function selftest(runDir) {
  const crypto = await loadCrypto(runDir);
  const problems = [];

  const initCipher = crypto.blowfishEncrypt(encryptInit(initPlaintext()), STATIC_KEY);
  const decrypted = new crypto.LoginCrypt().decryptInit(initCipher);
  if (!decrypted.equals(initPlaintext())) problems.push('Init round-trip plaintext mismatch');
  if (!crypto.unscrambleModulus(scrambleModulus(RSA_MODULUS)).equals(RSA_MODULUS)) problems.push('RSA modulus scramble mismatch');
  if (decrypted.length !== 176) problems.push(`Init round-trip length ${decrypted.length}`);
  if (decrypted.subarray(0, 9).toString('hex') !== initPlaintext().subarray(0, 9).toString('hex')) {
    problems.push('Init round-trip header mismatch');
  }
  if (!decrypted.subarray(153, 169).equals(SESSION_KEY)) problems.push('Init round-trip session key mismatch');

  const a = new crypto.GameCrypt();
  const b = new crypto.GameCrypt();
  a.init(GAME_KEY, true);
  b.init(GAME_KEY, true);
  const message = Buffer.from([0x2b, 0x10, 0x20, 0x30, 0x40, 0x50]);
  const encrypted = a.encrypt(Buffer.from(message));
  if (!b.decrypt(encrypted).equals(message)) problems.push('GameCrypt round-trip mismatch');

  const login = new crypto.LoginCrypt();
  login.setSessionKey(SESSION_KEY);
  const body = Buffer.from([0x07, 0x01, 0x02, 0x03, 0x04, 0x05]);
  const restored = login.decrypt(login.encrypt(body));
  if (!restored.subarray(0, body.length).equals(body)) problems.push('LoginCrypt round-trip mismatch');

  if (frame(Buffer.from([0x0e])).readUInt16LE(0) !== 3) problems.push('frame length prefix');
  if (pongBody(1).length !== 13) problems.push('pong body length');

  if (problems.length) {
    console.error('dispatch selftest: FAIL');
    for (const problem of problems) console.error(`  ${problem}`);
    return 1;
  }
  console.log('dispatch selftest: PASS');
  return 0;
}

async function driver(runDir, mode) {
  const netShimPath = path.join(runDir, '.benchmark-tools', 'net-shim.mjs');
  await import(pathToFileURL(netShimPath).href);
  const shim = globalThis.__NET_SHIM__;
  if (!shim) throw new Error('net-shim did not expose __NET_SHIM__');

  const crypto = await loadCrypto(runDir);
  const loginCrypt = new crypto.LoginCrypt();
  let gameCrypt = null;
  let loginDone = false;
  let gameDone = false;
  let pongCount = 0;
  let clientWrites = 0;
  let loginCipherSent = false;
  let ggSilenceAt = null;
  let ggSkippedObserved = false;
  let awaitingPlainPong = false;
  let plainPongObserved = false;
  let budgetFailureObserved = false;
  let budgetIgnored = 0;
  let inGameObserved = false;
  let keyMappingCount = 0;
  let enterWorldCount = 0;
  const originalLog = console.log;
  console.log = (...args) => {
    const line = args.join(' ');
    if (line.includes('unknown opcode 153 in WAIT_CHAR_LIST')) budgetFailureObserved = true;
    if (line === 'ignored opcode 153 in WAIT_CHAR_LIST') budgetIgnored += 1;
    if (line === 'IN_GAME') inGameObserved = true;
    originalLog(...args);
  };

  const seen = new Set();
  const buffers = new Map();
  const writtenIndex = new Map();
  const send = (socket, body, encryptor) => {
    const payload = encryptor ? encryptor(body) : body;
    const bytes = frame(payload);
    if (typeof socket.pushResponse === 'function') socket.pushResponse(bytes);
    else socket.emit('data', bytes);
  };

  function handleLogin(socket, body) {
    clientWrites += 1;
    if (!loginCipherSent) throw new Error('login write before server Init');
    const plain = loginCrypt.decrypt(body);
    const opcode = plain[0];
    if (opcode === 0x07) {
      if (mode === 'gg-silence') {
        ggSilenceAt = Date.now();
      } else if (mode === 'gg-redispatch') {
        // A non-0x0B packet in WAIT_GG_AUTH is the skip signal, not an unknown packet.
        send(socket, loginCrypt.encrypt(concat(u8(0x99), i32(0))));
      } else {
        send(socket, loginCrypt.encrypt(concat(u8(0x0b), i32(0))));
      }
    } else if (opcode === 0x00) {
      if (plain.length < 133 || plain.readInt32LE(129) !== 0) throw new Error('incorrect GG response in RequestAuthLogin');
      if (mode === 'gg-silence' || mode === 'gg-redispatch') {
        ggSkippedObserved = true;
        if (ggSilenceAt !== null && Date.now() - ggSilenceAt < 2500) {
          throw new Error(`WAIT_GG_AUTH silence exited after ${Date.now() - ggSilenceAt} ms, expected at least 2500 ms`);
        }
      }
      send(socket, loginCrypt.encrypt(concat(u8(0x03), i32(0x11111111), i32(0x22222222))));
    } else if (opcode === 0x05) {
      send(socket, loginCrypt.encrypt(serverListBody()));
    } else if (opcode === 0x02) {
      send(socket, loginCrypt.encrypt(concat(u8(0x07), i32(0x33333333), i32(0x44444444))));
      loginDone = true;
    }
  }

  function handleGame(socket, body) {
    clientWrites += 1;
    if (gameCrypt === null) {
      if (mode === 'game-preinit' && !awaitingPlainPong) {
        awaitingPlainPong = true;
        send(socket, pingBody(0xd3, 42));
        return;
      }
      if (awaitingPlainPong) {
        if (!body.equals(pongBody(42))) throw new Error('pre-initialization pong was not plaintext or had the wrong payload');
        plainPongObserved = true;
      }
      // ProtocolVersion is the first raw write; answer with a plaintext CryptInit.
      const cryptInit = concat(u8(0x2e), u8(1), GAME_KEY, i32(1));
      send(socket, cryptInit);
      gameCrypt = new crypto.GameCrypt();
      gameCrypt.init(GAME_KEY, true);
      return;
    }
    const plain = gameCrypt.decrypt(body);
    const opcode = plain[0];
    if (opcode === 0x2b) {
      if (mode === 'game-budget') {
        for (let i = 0; i < 11; i += 1) send(socket, gameCrypt.encrypt(u8(0x99)));
      } else {
        send(socket, gameCrypt.encrypt(concat(u8(0x09), i32(1))));
      }
    } else if (opcode === 0x12) {
      const slot = plain.readInt32LE(1);
      if (slot !== 0) throw new Error(`unexpected char slot ${slot}`);
      send(socket, gameCrypt.encrypt(u8(mode === 'game-early' ? 0x32 : 0x0b)));
    } else if (opcode === 0xd0) {
      // RequestKeyMapping; EnterWorld follows as a separate write.
      if (plain.length !== 3 || plain.readUInt16LE(1) !== 0x21 || ++keyMappingCount !== 1) throw new Error('invalid or duplicate RequestKeyMapping');
    } else if (opcode === 0x11) {
      if (plain.length !== 105 || ++enterWorldCount !== 1) throw new Error('invalid or duplicate EnterWorld');
      if (mode !== 'game-early') send(socket, gameCrypt.encrypt(u8(0x32)));
      send(socket, gameCrypt.encrypt(pingBody(0xd3, 1)));
      send(socket, gameCrypt.encrypt(extendedPingBody(2)));
    } else if (opcode === 0xa8) {
      pongCount += 1;
      const pingId = plain.readInt32LE(1);
      if (pongCount === 1 && pingId !== 1) throw new Error(`first pong id ${pingId}`);
      if (pongCount === 2 && pingId !== 2) throw new Error(`second pong id ${pingId}`);
      if (!plain.equals(pongBody(pingId))) throw new Error('incorrect pong payload');
    }
  }

  const indices = new Map();
  function consume(socket, index, data) {
    try {
      let buffer = Buffer.concat([buffers.get(socket) || Buffer.alloc(0), Buffer.from(data)]);
      while (buffer.length >= 2) {
        const length = buffer.readUInt16LE(0);
        if (length < 2) throw new Error(`invalid frame length ${length}`);
        if (buffer.length < length) break;
        const body = buffer.subarray(2, length);
        buffer = buffer.subarray(length);
        if (index === 1) handleLogin(socket, body);
        else handleGame(socket, body);
      }
      buffers.set(socket, buffer);
    } catch (error) {
      finish(false, `handler error: ${error.message}`);
    }
  }

  const poll = setInterval(() => {
    const connections = shim.connections || [];
    for (const socket of connections) {
      if (!socket) continue;
      if (!seen.has(socket)) {
        seen.add(socket);
        indices.set(socket, seen.size);
        if (seen.size === 1) {
          const initBody = crypto.blowfishEncrypt(encryptInit(initPlaintext()), STATIC_KEY);
          loginCrypt.setSessionKey(SESSION_KEY);
          loginCipherSent = true;
          setImmediate(() => send(socket, initBody));
        }
      }
      const index = indices.get(socket);
      const written = Array.isArray(socket.written) ? socket.written : [];
      let start = writtenIndex.get(socket) || 0;
      for (; start < written.length; start += 1) consume(socket, index, written[start]);
      writtenIndex.set(socket, start);
    }
  }, 10);

  let finished = false;
  function finish(ok, message) {
    if (finished) return;
    finished = true;
    clearInterval(poll);
    clearInterval(checkDone);
    if (ok) {
      console.log(`DISPATCH_OK ${mode} writes=${clientWrites} pongs=${pongCount}`);
      process.exit(0);
    } else {
      console.error(`DISPATCH_FAIL ${message}`);
      process.exit(1);
    }
  }

  const deadline = setTimeout(() => {
    finish(false, `timeout: loginDone=${loginDone} gameDone=${gameDone} pongs=${pongCount}`);
  }, 15_000);

  const checkDone = setInterval(() => {
    if ((mode === 'login' || mode === 'gg-silence' || mode === 'gg-redispatch') && loginDone) {
      clearTimeout(deadline);
      if ((mode === 'gg-silence' || mode === 'gg-redispatch') && !ggSkippedObserved) {
        finish(false, `${mode}: RequestAuthLogin after the GG skip signal was not observed`);
      } else {
        finish(true, mode);
      }
    }
    if (mode === 'game-budget' && budgetFailureObserved && budgetIgnored === 10 && process.exitCode === 1) {
      clearTimeout(deadline);
      finish(true, mode);
    }
    if (['game', 'game-preinit', 'game-early'].includes(mode) && loginDone && inGameObserved && keyMappingCount === 1 && enterWorldCount === 1 && pongCount >= 2 && (mode !== 'game-preinit' || plainPongObserved)) {
      clearTimeout(deadline);
      gameDone = true;
      finish(true, 'game');
    }
  }, 25);

  // Keep the client entry importing after the shim is installed.
  try {
    await import(pathToFileURL(path.join(runDir, 'dist', 'index.js')).href);
  } catch (error) {
    finish(false, `client entry failed: ${error.message}`);
  }
  // If the client exits on its own, decide from the observed state.
  process.on('beforeExit', () => {
    if (finished) return;
    const ok = mode === 'game' ? loginDone && pongCount >= 2 : loginDone;
    finish(ok, 'client exited');
  });
}

function fakeEnv() {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith('L2_')) delete env[key];
  }
  return Object.assign(env, {
    L2_LOGIN_IP: '127.0.0.1',
    L2_LOGIN_PORT: '2106',
    L2_GAME_PORT: String(GAME_PORT),
    L2_USERNAME: 'qwerty',
    L2_PASSWORD: 'qwerty',
    L2_SERVER_ID: '2',
    L2_CHAR_SLOT: '0',
    L2_PROTOCOL: '267',
  });
}

function parseArgs(argv) {
  const args = [...argv];
  const driverMode = args[0] === '--driver';
  if (driverMode) args.shift();
  const positional = [];
  const options = {};
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--run') options.run = args[++i];
    else positional.push(args[i]);
  }
  return { driverMode, positional, options };
}

async function main() {
  const { driverMode, positional } = parseArgs(process.argv.slice(2));
  if (driverMode) {
    const [runDir, mode] = positional;
    if (!runDir || !mode) throw new Error('driver requires <run-dir> <login|game>');
    await driver(path.resolve(runDir), mode);
    return;
  }

  const [runArg, modeArg] = positional;
  const runDir = path.resolve(runArg || process.cwd());
  const mode = modeArg || 'all';
  const dispatchPath = path.join(runDir, '.benchmark-tools', 'dispatch.mjs');
  const netShimPath = path.join(runDir, '.benchmark-tools', 'net-shim.mjs');

  if (mode === 'selftest') {
    process.exitCode = await selftest(runDir);
    return;
  }
  if (!['login', 'game', 'game-preinit', 'game-early', 'game-budget', 'all', 'gg-silence', 'gg-redispatch'].includes(mode)) {
    throw new Error(`unknown dispatch mode: ${mode}`);
  }

  const modes = mode === 'all' ? ['game', 'game-preinit', 'game-early', 'game-budget'] : [mode];
  for (const current of modes) {
    const result = await new Promise((resolve) => {
      const child = spawn(process.execPath, ['--import', pathToFileURL(netShimPath).href, dispatchPath, '--driver', runDir, current], {
        cwd: runDir,
        env: fakeEnv(),
        windowsHide: true,
      });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
      child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
      const timer = setTimeout(() => {
        try { child.kill('SIGKILL'); } catch { /* ignore */ }
      }, 25_000);
      child.on('close', (code) => {
        clearTimeout(timer);
        resolve({ code, stdout, stderr });
      });
    });
    if (result.code !== 0 || !/DISPATCH_OK/.test(result.stdout)) {
      console.error(`dispatch ${current}: FAIL`);
      console.error((result.stderr || result.stdout).trim());
      process.exitCode = 1;
      return;
    }
    console.log(`dispatch ${current}: PASS`);
  }
  if (process.exitCode === undefined) process.exitCode = 0;
}

main().catch((error) => {
  console.error(`dispatch: ${error && error.message ? error.message : error}`);
  process.exitCode = 1;
});

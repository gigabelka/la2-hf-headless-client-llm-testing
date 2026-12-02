#!/usr/bin/env node
// Loader hook that replaces node:net with an in-memory Socket implementation.
// It never opens a real connection. Responses can be injected by tests through
// globalThis.__NET_SHIM__.pushResponse(bytes).

import module, { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';

const pendingResponses = [];

const state =
  globalThis.__NET_SHIM__ && typeof globalThis.__NET_SHIM__ === 'object'
    ? globalThis.__NET_SHIM__
    : {};
if (!Array.isArray(state.connections)) state.connections = [];
if (!Array.isArray(state.sockets)) state.sockets = [];
if (typeof state.realConnections !== 'number') state.realConnections = 0;
if (typeof state.pushResponse !== 'function') state.pushResponse = pushResponse;
globalThis.__NET_SHIM__ = state;

function toBuffer(value, encoding) {
  if (Buffer.isBuffer(value)) return Buffer.from(value);
  if (value instanceof Uint8Array) return Buffer.from(value);
  if (typeof value === 'string') return Buffer.from(value, encoding || 'utf8');
  if (value === undefined || value === null) return Buffer.alloc(0);
  try {
    return Buffer.from(value);
  } catch {
    return null;
  }
}

function activeSocket() {
  for (let i = state.sockets.length - 1; i >= 0; i -= 1) {
    const socket = state.sockets[i];
    if (socket._connected && !socket.destroyed) return socket;
  }
  return null;
}

function deliverQueued(socket) {
  if (!socket || !socket._connected || socket.destroyed) return;
  while (pendingResponses.length > 0) {
    const chunk = pendingResponses.shift();
    setImmediate(() => {
      if (!socket.destroyed && socket._connected) socket.emit('data', chunk);
    });
  }
}

function pushResponse(bytes) {
  const chunk = toBuffer(bytes);
  if (chunk === null) throw new TypeError('NET_SHIM pushResponse expects bytes or a string');
  pendingResponses.push(chunk);
  const socket = activeSocket();
  if (socket) deliverQueued(socket);
}

function removeActiveSocket(socket) {
  const index = state.sockets.indexOf(socket);
  if (index >= 0) state.sockets.splice(index, 1);
}

function parseConnectArgs(args) {
  let port = 0;
  let host = '127.0.0.1';
  let callback = null;

  if (args[0] && typeof args[0] === 'object') {
    const options = args[0];
    port = Number(options.port) || 0;
    host = options.host || options.hostname || host;
  } else {
    port = Number(args[0]) || 0;
    if (typeof args[1] === 'string') host = args[1];
  }
  for (const value of args) {
    if (typeof value === 'function') {
      callback = value;
      break;
    }
  }
  return { port, host, callback };
}

export class Socket extends EventEmitter {
  constructor() {
    super();
    this.connecting = false;
    this.destroyed = false;
    this.readyState = 'closed';
    this.remoteAddress = undefined;
    this.remotePort = undefined;
    this.remoteFamily = undefined;
    this.localAddress = '127.0.0.1';
    this.localPort = 0;
    this.written = [];
    this.bytesWritten = 0;
    this.bytesRead = 0;
    this._connected = false;
    this._closeEmitted = false;
    this._timeout = 0;
    state.connections.push(this);
    state.sockets.push(this);
  }

  connect(...args) {
    const { port, host, callback } = parseConnectArgs(args);
    this.connecting = true;
    this.readyState = 'opening';
    this.remoteAddress = host;
    this.remotePort = port;
    this.remoteFamily = isIP(host) === 6 ? 'IPv6' : 'IPv4';
    if (callback) this.once('connect', callback);

    setImmediate(() => {
      if (this.destroyed || this._closeEmitted) return;
      this.connecting = false;
      this._connected = true;
      this.readyState = 'open';
      this.emit('connect');
      deliverQueued(this);
    });
    return this;
  }

  write(data, encoding, callback) {
    if (typeof encoding === 'function') {
      callback = encoding;
      encoding = undefined;
    }
    const chunk = toBuffer(data, encoding);
    if (chunk === null) throw new TypeError('NET_SHIM write expects bytes or a string');
    this.written.push(chunk);
    this.bytesWritten += chunk.length;
    // Passive observers (dispatch fixtures) can decode client writes without
    // interfering with the server->client `data` channel.
    this.emit('clientWrite', chunk);
    if (this._connected) deliverQueued(this);
    if (callback) setImmediate(callback);
    return true;
  }

  end(data, encoding, callback) {
    if (typeof data === 'function') {
      callback = data;
      data = undefined;
    } else if (typeof encoding === 'function') {
      callback = encoding;
      encoding = undefined;
    }
    if (data !== undefined && data !== null) this.write(data, encoding);
    this.readyState = 'closed';
    if (callback) setImmediate(callback);
    this._scheduleClose(false);
    return this;
  }

  destroy(error) {
    if (error && this.listenerCount('error') > 0) this.emit('error', error);
    this._scheduleClose(Boolean(error));
    return this;
  }

  _scheduleClose(hadError) {
    if (this._closeEmitted) return;
    this.destroyed = true;
    this._connected = false;
    this.connecting = false;
    this.readyState = 'closed';
    removeActiveSocket(this);
    setImmediate(() => {
      if (this._closeEmitted) return;
      this._closeEmitted = true;
      this.emit('close', hadError);
    });
  }

  setNoDelay(noDelay) {
    this.noDelay = noDelay !== false;
    return this;
  }

  setKeepAlive(enable, initialDelay) {
    this.keepAlive = Boolean(enable);
    this.keepAliveDelay = initialDelay;
    return this;
  }

  setTimeout(timeout, callback) {
    this._timeout = Number(timeout) || 0;
    if (callback) this.once('timeout', callback);
    return this;
  }

  address() {
    return {
      address: this.localAddress,
      family: 'IPv4',
      port: this.localPort,
    };
  }

  ref() {
    return this;
  }

  unref() {
    return this;
  }

  pause() {
    return this;
  }

  resume() {
    return this;
  }
}

export function createConnection(...args) {
  const socket = new Socket();
  socket.connect(...args);
  return socket;
}

export function connect(...args) {
  return createConnection(...args);
}

export function isIPv4(value) {
  if (typeof value !== 'string') return false;
  const parts = value.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

export function isIPv6(value) {
  if (typeof value !== 'string' || !value.includes(':')) return false;
  const address = value.split('%')[0];
  if (address.length === 0) return false;

  const halves = address.split('::');
  if (halves.length > 2) return false;
  const head = halves[0] === '' ? [] : halves[0].split(':');
  const tail = halves.length === 2 && halves[1] !== '' ? halves[1].split(':') : [];
  if (halves.length === 1 && tail.length > 0) return false;

  const groups = [...head, ...tail];
  if (groups.length === 0) return false;

  let count = 0;
  for (let i = 0; i < groups.length; i += 1) {
    const group = groups[i];
    if (group === '') return false;
    if (group.includes('.')) {
      if (i !== groups.length - 1 || !isIPv4(group)) return false;
      count += 2;
    } else {
      if (!/^[0-9a-fA-F]{1,4}$/.test(group)) return false;
      count += 1;
    }
  }

  if (halves.length === 2) return count < 8;
  return count === 8;
}

export function isIP(value) {
  if (isIPv4(value)) return 4;
  if (isIPv6(value)) return 6;
  return 0;
}

const defaultExport = {
  Socket,
  createConnection,
  connect,
  isIP,
  isIPv4,
  isIPv6,
};

export default defaultExport;

function installRegisterHooks() {
  if (typeof module.registerHooks !== 'function') return false;
  const selfUrl = import.meta.url;
  module.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === 'node:net' || specifier === 'net') {
        return { url: selfUrl, format: 'module', shortCircuit: true };
      }
      return nextResolve(specifier, context);
    },
  });
  return true;
}

function installFallback(net) {
  function countedConnect(...args) {
    state.realConnections += 1;
    const socket = new Socket();
    socket.connect(...args);
    return socket;
  }

  net.createConnection = countedConnect;
  net.connect = countedConnect;
  net.Socket.prototype.connect = function patchedConnect(...args) {
    state.realConnections += 1;
    const { port, host, callback } = parseConnectArgs(args);
    this.connecting = true;
    this.readyState = 'opening';
    this.remoteAddress = host;
    this.remotePort = port;
    if (callback) this.once('connect', callback);
    setImmediate(() => {
      if (this.destroyed) return;
      this.connecting = false;
      this.readyState = 'open';
      this.emit('connect');
    });
    return this;
  };
}

installRegisterHooks();
// Also patch the real module for CommonJS callers; ESM callers use the hook above.
try {
  const require = createRequire(import.meta.url);
  installFallback(require('node:net'));
} catch {
  // The hook alone is enough for ESM-only clients.
}

#!/usr/bin/env node
// Loader hook for the missing-settings test. Every attempt to open a TCP
// connection throws SOCKET_ATTEMPT and, when NO_SOCKET_LOG is set, appends a
// single line to that file. No real socket is ever created.

import module, { createRequire } from 'node:module';
import { appendFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';

function socketAttempt() {
  const logPath = process.env.NO_SOCKET_LOG;
  if (logPath) {
    try {
      appendFileSync(logPath, `SOCKET_ATTEMPT pid=${process.pid}\n`, 'utf8');
    } catch {
      // The test still needs the SOCKET_ATTEMPT error even if logging fails.
    }
  }
  const error = new Error('SOCKET_ATTEMPT');
  error.code = 'SOCKET_ATTEMPT';
  throw error;
}

export class Socket extends EventEmitter {
  constructor() {
    super();
    this.connecting = false;
    this.destroyed = false;
    this.readyState = 'closed';
  }

  connect() {
    return socketAttempt();
  }

  write(..._args) {
    return true;
  }

  end() {
    return this;
  }

  destroy() {
    this.destroyed = true;
    this.readyState = 'closed';
    return this;
  }

  setNoDelay() {
    return this;
  }

  setKeepAlive() {
    return this;
  }

  setTimeout() {
    return this;
  }

  ref() {
    return this;
  }

  unref() {
    return this;
  }
}

export function createConnection() {
  return socketAttempt();
}

export function connect() {
  return socketAttempt();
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
  net.createConnection = () => socketAttempt();
  net.connect = net.createConnection;
  net.Socket.prototype.connect = function patchedConnect() {
    return socketAttempt();
  };
}

installRegisterHooks();
try {
  const require = createRequire(import.meta.url);
  installFallback(require('node:net'));
} catch {
  // The hook alone is enough for ESM-only clients.
}

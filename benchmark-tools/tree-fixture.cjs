#!/usr/bin/env node
'use strict';

// Process-tree fixture. `spawn` creates root -> child -> grandchild and keeps
// them alive for 60 seconds. `check` starts the same tree, kills it with
// taskkill /T on Windows, and verifies that every known PID disappeared.

const { spawn, execFileSync } = require('node:child_process');
const path = require('node:path');

const FILE = __filename;
const LIVE_MS = 60_000;
const IS_WINDOWS = process.platform === 'win32';
const LABELS = {
  root: 'ROOT_PID',
  child: 'CHILD_PID',
  grandchild: 'GRANDCHILD_PID',
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function spawnMode() {
  const role = process.env.TREE_FIXTURE_ROLE || 'root';
  const label = LABELS[role] || 'ROOT_PID';

  let child = null;
  if (role === 'root' || role === 'child') {
    const childRole = role === 'root' ? 'child' : 'grandchild';
    const env = { ...process.env, TREE_FIXTURE_ROLE: childRole };
    child = spawn(process.execPath, [FILE, 'spawn'], {
      stdio: ['ignore', 'inherit', 'ignore'],
      env,
      windowsHide: true,
    });
    child.on('error', () => {
      // The fixture only needs to keep the parent tree alive.
    });
  }

  process.stdout.write(`${label}=${process.pid}\n`);

  setTimeout(() => {
    if (child && child.exitCode === null) {
      try {
        child.kill();
      } catch {
        // ignore
      }
    }
    process.exit(0);
  }, LIVE_MS);
}

function waitForPids(child, timeoutMs) {
  return new Promise((resolve, reject) => {
    const pids = {};
    let buffer = '';
    let settled = false;
    let timer;

    function finish(reason) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ pids, reason });
    }

    timer = setTimeout(() => finish('timeout'), timeoutMs);
    if (!child.stdout) {
      finish('no-stdout');
      return;
    }
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      buffer += chunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const line of lines) {
        const match = /^(ROOT_PID|CHILD_PID|GRANDCHILD_PID)=(\d+)$/.exec(line.trim());
        if (match) pids[match[1]] = Number(match[2]);
      }
      if (pids.ROOT_PID && pids.CHILD_PID && pids.GRANDCHILD_PID) {
        finish('all');
      }
    });
    child.once('error', (error) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(error);
      }
    });
    child.once('exit', (code, signal) => finish(`exit:${code === null ? signal : code}`));
  });
}

function taskkillWindows(rootPid) {
  try {
    execFileSync('taskkill', ['/PID', String(rootPid), '/T', '/F'], {
      stdio: 'ignore',
      timeout: 10_000,
      windowsHide: true,
    });
    return true;
  } catch {
    return false;
  }
}

function aliveWindows(pids) {
  const ids = pids.join(',');
  const script = [
    `$ids = @(${ids});`,
    '$p = @(Get-Process -Id $ids -ErrorAction SilentlyContinue);',
    'if ($p.Count -gt 0) { $p | ForEach-Object { $_.Id } }',
  ].join(' ');
  const output = execFileSync('powershell', ['-NoProfile', '-Command', script], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    timeout: 4_000,
    windowsHide: true,
  });
  return output
    .split(/\s+/)
    .map((value) => value.trim())
    .filter(Boolean)
    .map(Number);
}

async function waitUntilGoneWindows(pids, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  for (;;) {
    try {
      const alive = aliveWindows(pids);
      if (alive.length === 0) return { ok: true, alive, lastError: null };
    } catch (error) {
      lastError = error;
    }
    if (Date.now() >= deadline) break;
    await sleep(200);
  }
  let alive = null;
  try {
    alive = aliveWindows(pids);
  } catch (error) {
    lastError = error;
  }
  return { ok: alive !== null && alive.length === 0, alive, lastError };
}

function alivePosix(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error && error.code === 'ESRCH') return false;
    if (error && error.code === 'EPERM') return true;
    return null;
  }
}

function killTreePosix(rootPid, pids) {
  let sentGroup = false;
  try {
    process.kill(-rootPid, 'SIGKILL');
    sentGroup = true;
  } catch {
    sentGroup = false;
  }
  for (const pid of pids) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // Already gone.
    }
  }
  return sentGroup;
}

async function waitUntilGonePosix(pids, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const states = pids.map(alivePosix);
    if (states.includes(null)) {
      return { ok: false, alive: null, lastError: new Error('cannot confirm process state') };
    }
    const alive = pids.filter((_, index) => states[index]);
    if (alive.length === 0) return { ok: true, alive, lastError: null };
    if (Date.now() >= deadline) return { ok: false, alive, lastError: null };
    await sleep(200);
  }
}

async function checkMode() {
  const env = { ...process.env };
  delete env.TREE_FIXTURE_ROLE;

  const child = spawn(process.execPath, [FILE, 'spawn'], {
    stdio: ['ignore', 'pipe', 'ignore'],
    env,
    detached: !IS_WINDOWS,
    windowsHide: true,
  });

  let killed = false;
  let pids = [];
  try {
    const collected = await waitForPids(child, 8_000);
    if (!collected.pids.ROOT_PID) {
      throw new Error(`ROOT_PID was not printed (${collected.reason})`);
    }
    pids = [...new Set(Object.values(collected.pids))];
    if (pids.length < 3) {
      console.error(`tree-fixture: warning: collected ${pids.length}/3 pids (${collected.reason})`);
    }

    if (IS_WINDOWS) {
      taskkillWindows(collected.pids.ROOT_PID);
      const result = await waitUntilGoneWindows(pids, 10_000);
      if (!result.ok) {
        const details = result.alive ? `still alive: ${result.alive.join(',')}` : result.lastError?.message;
        throw new Error(`process tree did not disappear within 10s${details ? ` (${details})` : ''}`);
      }
    } else {
      killTreePosix(collected.pids.ROOT_PID, pids);
      const result = await waitUntilGonePosix(pids, 10_000);
      if (!result.ok) {
        const details = result.alive ? `still alive: ${result.alive.join(',')}` : result.lastError?.message;
        throw new Error(`process tree did not disappear within 10s${details ? ` (${details})` : ''}`);
      }
    }

    killed = true;
    console.log(`tree-fixture: PASS (${pids.length} pids killed)`);
    return 0;
  } catch (error) {
    console.error(`tree-fixture: FAIL (${error.message})`);
    return 1;
  } finally {
    if (!killed && child.exitCode === null) {
      if (IS_WINDOWS) {
        taskkillWindows(child.pid);
      } else {
        killTreePosix(child.pid, pids.length > 0 ? pids : [child.pid]);
      }
    }
    try {
      child.stdout.destroy();
    } catch {
      // ignore
    }
    child.unref();
  }
}

function usage() {
  console.error('usage: node tree-fixture.cjs spawn|check');
}

async function main(argv) {
  const command = argv[0];
  if (command === 'spawn') {
    spawnMode();
    return null;
  }
  if (command === 'check') {
    return checkMode();
  }
  usage();
  return 2;
}

main(process.argv.slice(2))
  .then((code) => {
    if (code !== null) process.exitCode = code;
  })
  .catch((error) => {
    console.error(`tree-fixture: FAIL (${error.message})`);
    process.exitCode = 1;
  });

#!/usr/bin/env node
'use strict';

// Fixed acceptance launcher for the HighFive benchmark.
// Harness code: it never copies .env and redacts secret values from evidence.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { execFileSync } = require('node:child_process');
const { parseEnv } = require('node:util');

const IS_WINDOWS = process.platform === 'win32';
const NPM = IS_WINDOWS ? 'npm.cmd' : 'npm';
const LIVE_TIMEOUT_MS = 120_000;
const ENTRY_DWELL_MS = 10_000;
const ENTRY_STOP_GRACE_MS = 250;
const ENTRY_CLOCK_TOLERANCE_MS = 250;
const EVIDENCE_SCHEMA = 2;

const ENV_ALLOWLIST = [
  'L2_LOGIN_IP',
  'L2_LOGIN_PORT',
  'L2_GAME_PORT',
  'L2_GAME_IP',
  'L2_USERNAME',
  'L2_PASSWORD',
  'L2_SERVER_ID',
  'L2_CHAR_SLOT',
  'L2_PROTOCOL',
];
const SECRET_KEYS = new Set(['L2_USERNAME', 'L2_PASSWORD']);
const SERVER_KEYS = ['L2_LOGIN_IP', 'L2_LOGIN_PORT', 'L2_GAME_PORT', 'L2_GAME_IP', 'L2_SERVER_ID', 'L2_CHAR_SLOT', 'L2_PROTOCOL'];

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function readText(file) {
  return fs.readFileSync(file, 'utf8');
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

function readJson(file) {
  const text = readText(file);
  if (text.charCodeAt(0) === 0xFEFF) throw new Error(`${path.basename(file)} must be UTF-8 without BOM`);
  return JSON.parse(text);
}

function normalizeLineEndings(text) {
  return text.replace(/\r\n/g, '\n');
}

function findRepoRoot(start) {
  let current = path.resolve(start);
  for (;;) {
    if (fs.existsSync(path.join(current, '.git')) || fs.existsSync(path.join(current, 'PLANE.md'))) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) throw new Error(`repository root not found from ${start}`);
    current = parent;
  }
}

function evidenceDir(run) {
  return path.join(run, 'evidence');
}

function redactText(text, settings) {
  let output = String(text || '');
  for (const key of SECRET_KEYS) {
    const value = settings[key];
    if (value) output = output.split(value).join('***');
  }
  return output.replace(/^(connect timeout) .+$/, '$1 [endpoint withheld]');
}

function readLiveEnv(repoRoot) {
  const envPath = path.join(repoRoot, '.env');
  if (!fs.existsSync(envPath)) throw new Error(`live settings not found: ${envPath}`);
  const parsed = parseEnv(readText(envPath));
  const selected = {};
  for (const key of ENV_ALLOWLIST) {
    if (Object.prototype.hasOwnProperty.call(parsed, key)) {
      const value = String(parsed[key]);
      if (value.trim() !== '') selected[key] = value;
    }
  }
  missingRequired(selected);
  return selected;
}

function missingRequired(env) {
  const required = ['L2_LOGIN_IP', 'L2_LOGIN_PORT', 'L2_GAME_PORT', 'L2_USERNAME', 'L2_PASSWORD', 'L2_SERVER_ID', 'L2_CHAR_SLOT', 'L2_PROTOCOL'];
  const missing = required.filter((key) => !Object.prototype.hasOwnProperty.call(env, key));
  if (missing.length) throw new Error(`missing required live settings: ${missing.join(', ')}`);
}

function childEnv(settings) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^L2_/i.test(key)) delete env[key];
  }
  return Object.assign(env, settings);
}

function serverSettingsHash(settings) {
  const parts = [];
  for (const key of SERVER_KEYS) {
    parts.push(`${key}=${Object.prototype.hasOwnProperty.call(settings, key) ? settings[key] : ''}`);
  }
  return sha256(parts.join('\n'));
}

function listProcessTree(rootPid) {
  if (!IS_WINDOWS) return [rootPid];
  try {
    const script = "$ErrorActionPreference = 'Stop'; @(Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId) | ConvertTo-Json -Compress";
    const output = execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
    const parsed = JSON.parse(output);
    const rows = Array.isArray(parsed) ? parsed : [parsed];
    if (!rows.some((row) => row.ProcessId === rootPid)) return null;
    const children = new Map();
    for (const row of rows) {
      const parent = Number(row.ParentProcessId);
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(Number(row.ProcessId));
    }
    const result = [];
    const queue = [rootPid];
    while (queue.length) {
      const pid = queue.shift();
      result.push(pid);
      for (const child of children.get(pid) || []) queue.push(child);
    }
    return result;
  } catch {
    return null;
  }
}

function processAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== 'ESRCH';
  }
}

async function sleep(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function killTree(rootPid) {
  if (!Number.isInteger(rootPid) || rootPid <= 0) return { cleaned: false, pids: [] };
  const pids = listProcessTree(rootPid);
  let killedTree = true;
  if (IS_WINDOWS) {
    try {
      execFileSync('taskkill', ['/PID', String(rootPid), '/T', '/F'], {
        stdio: 'ignore', windowsHide: true, timeout: 5000,
      });
    } catch {
      killedTree = false;
    }
  } else {
    try {
      process.kill(-rootPid, 'SIGKILL');
    } catch (error) {
      killedTree = error.code === 'ESRCH';
    }
  }
  const knownPids = pids || [rootPid];
  const confirmedGone = () => {
    if (!killedTree || !pids || knownPids.some(processAlive)) return false;
    if (IS_WINDOWS) return true;
    try {
      process.kill(-rootPid, 0);
      return false;
    } catch (error) {
      return error.code === 'ESRCH';
    }
  };
  if (killedTree && pids) {
    for (let i = 0; i < 20; i += 1) {
      if (confirmedGone()) return { cleaned: true, pids: knownPids };
      await sleep(250);
    }
  }
  return { cleaned: confirmedGone(), pids: knownPids };
}

function formatMs(value) {
  return typeof value === 'number' && Number.isFinite(value)
    ? String(Math.round(value * 10) / 10)
    : 'unknown';
}

function dwellSurvived(connectedMs, dwellMs = ENTRY_DWELL_MS) {
  return typeof connectedMs === 'number' && Number.isFinite(connectedMs)
    && connectedMs >= dwellMs - ENTRY_CLOCK_TOLERANCE_MS;
}

function evaluateLiveOutcome({ inGameObserved, timedOut, connectedMs, cleanup, dwellMs = ENTRY_DWELL_MS }) {
  const problems = [];
  if (!inGameObserved) {
    problems.push(timedOut ? 'external timeout before IN_GAME' : 'IN_GAME was not observed');
  } else if (!dwellSurvived(connectedMs, dwellMs)) {
    problems.push(timedOut
      ? `external timeout during the ${dwellMs} ms entry dwell (connected ${formatMs(connectedMs)} ms)`
      : `session ended before the ${dwellMs} ms entry dwell (connected ${formatMs(connectedMs)} ms)`);
  } else if (timedOut) {
    problems.push('external timeout');
  }
  if (!cleanup || cleanup.cleaned !== true) {
    problems.push('process tree cleanup was not confirmed');
  }
  return { problems, status: problems.length === 0 ? 'PASS' : 'FAIL' };
}

function confirmNaturalExit(pid) {
  const knownPids = Number.isInteger(pid) && pid > 0 ? listProcessTree(pid) : [];
  if (knownPids && knownPids.some(processAlive)) {
    return { cleaned: false, pids: knownPids };
  }
  return { cleaned: true, pids: knownPids || (Number.isInteger(pid) && pid > 0 ? [pid] : []) };
}

function runProcess(command, args, options = {}) {
  const {
    cwd = process.cwd(),
    env = process.env,
    timeoutMs = 0,
    dwellMs = 0,
    onStdout = null,
    onStderr = null,
    terminateTree = killTree,
  } = options;
  return new Promise((resolve) => {
    const started = Date.now();
    let spawnCommand = command;
    let spawnArgs = args;
    if (IS_WINDOWS && (command === 'npm' || command === 'npm.cmd')) {
      spawnCommand = process.env.ComSpec || 'cmd.exe';
      spawnArgs = ['/d', '/s', '/c', command, ...args];
    }
    const child = spawn(spawnCommand, spawnArgs, {
      cwd,
      env,
      windowsHide: true,
      detached: !IS_WINDOWS,
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let cleanup = { cleaned: true, pids: [] };
    let cleanupPromise = null;
    let timer = null;
    let dwellTimer = null;
    let entryAt = null;
    let dwellOutcome = null;
    let connectedMs = null;
    let stoppedAfterDwell = false;
    let stopRequested = false;
    let settled = false;
    let closeCode = null;
    const elapsedSince = (startNs) => Number(process.hrtime.bigint() - startNs) / 1e6;
    const finish = (code) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (dwellTimer) clearTimeout(dwellTimer);
      resolve({
        code, stdout, stderr, elapsedMs: Date.now() - started, timedOut,
        connectedMs, stayedConnected: dwellOutcome === 'survived', stoppedAfterDwell, cleanup,
      });
    };
    const stopTree = () => {
      if (cleanupPromise) return;
      if (timer) clearTimeout(timer);
      if (dwellTimer) {
        clearTimeout(dwellTimer);
        dwellTimer = null;
      }
      if (closeCode !== null || !Number.isInteger(child.pid) || !processAlive(child.pid)) {
        cleanup = confirmNaturalExit(child.pid);
        finish(closeCode);
        return;
      }
      cleanup = { cleaned: false, pids: [] };
      cleanupPromise = terminateTree(child.pid).catch(() => ({ cleaned: false, pids: [] }));
      void cleanupPromise.then((result) => {
        cleanup = result;
        // Do not wait for close: a survived descendant may still own the stdio pipes.
        child.stdout.destroy();
        child.stderr.destroy();
        child.unref();
        finish(closeCode);
      });
    };

    child.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      stdout += text;
      if (onStdout && onStdout(text) === true && !timedOut && !stopRequested) {
        stopRequested = true;
        entryAt = process.hrtime.bigint();
        if (dwellMs > 0) {
          dwellTimer = setTimeout(() => {
            dwellTimer = null;
            if (settled || dwellOutcome !== null) return;
            connectedMs = elapsedSince(entryAt);
            dwellOutcome = 'survived';
            stoppedAfterDwell = true;
            stopTree();
          }, dwellMs + ENTRY_STOP_GRACE_MS);
        } else {
          stopTree();
        }
      }
    });
    child.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      stderr += text;
      if (onStderr) onStderr(text);
    });

    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        if (entryAt !== null && dwellOutcome === null) {
          connectedMs = elapsedSince(entryAt);
          dwellOutcome = 'timeout';
        }
        stopTree();
      }, timeoutMs);
    }

    child.on('error', (error) => {
      stderr += String(error);
      if (entryAt !== null && dwellOutcome === null) {
        connectedMs = elapsedSince(entryAt);
        dwellOutcome = dwellSurvived(connectedMs) ? 'survived' : 'dropped';
        stoppedAfterDwell = dwellOutcome === 'survived';
      }
      cleanup = confirmNaturalExit(child.pid);
      if (!cleanupPromise) finish(null);
    });
    child.on('exit', (code) => { closeCode = code; });
    child.on('close', (code) => {
      closeCode = code;
      if (!cleanupPromise) {
        if (entryAt !== null && dwellOutcome === null) {
          connectedMs = elapsedSince(entryAt);
          dwellOutcome = dwellSurvived(connectedMs) ? 'survived' : 'dropped';
          stoppedAfterDwell = dwellOutcome === 'survived';
        }
        cleanup = confirmNaturalExit(child.pid);
        finish(code);
      }
    });
  });
}

function parseReport(text) {
  const lines = normalizeLineEndings(text).split('\n');
  const markers = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].trim() === '=== REPORT ===') markers.push(i);
  }
  if (markers.length === 0) {
    return { count: 0, fields: {}, notesPresent: false, notesEmpty: false };
  }
  const start = markers[0] + 1;
  const end = markers.length > 1 ? markers[1] : lines.length;
  const fields = {};
  let notesPresent = false;
  let notesEmpty = false;
  for (let i = start; i < end; i += 1) {
    const line = lines[i];
    const match = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = match[1];
    const value = match[2].trim();
    fields[key] = value;
    if (key === 'notes') {
      notesPresent = true;
      notesEmpty = value === '';
    }
  }
  return { count: markers.length, fields, notesPresent, notesEmpty };
}

function numberField(fields, key) {
  let value = fields[key];
  if (value === undefined && fields.artifacts !== undefined) {
    const item = fields.artifacts.split(/\s+/).find((part) => part.startsWith(`${key}=`));
    if (item !== undefined) value = item.slice(key.length + 1);
  }
  if (value === undefined || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function checkReport(report, expected) {
  const problems = [];
  if (report.count !== 1) problems.push(`expected exactly one report marker, found ${report.count}`);
  if (expected.status && report.fields.status !== expected.status) {
    problems.push(`status ${report.fields.status || '<missing>'} != ${expected.status}`);
  }
  if (expected.selfTests && report.fields['self-tests'] !== expected.selfTests) {
    problems.push(`self-tests ${report.fields['self-tests'] || '<missing>'} != ${expected.selfTests}`);
  }
  if (expected.notesEmpty && !(report.notesPresent && report.notesEmpty)) {
    problems.push('notes must be present and empty');
  }
  if (expected.notesNonEmpty && !(report.notesPresent && !report.notesEmpty)) {
    problems.push('notes must be present and non-empty');
  }
  return problems;
}

function walkFiles(root, extension) {
  const result = [];
  if (!fs.existsSync(root)) return result;
  const stack = [root];
  while (stack.length) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.isFile() && full.endsWith(extension)) result.push(full);
    }
  }
  return result.sort();
}

function hashFileList(root, files) {
  const hash = crypto.createHash('sha256');
  for (const file of files) {
    const rel = path.relative(root, file).replace(/\\/g, '/');
    hash.update(rel);
    hash.update('\0');
    hash.update(fs.readFileSync(file));
    hash.update('\0');
  }
  return hash.digest('hex');
}

function fingerprint(run) {
  const runRoot = path.resolve(run);
  const sources = [
    ...walkFiles(path.join(runRoot, 'src'), '.ts'),
  ];
  const dist = walkFiles(path.join(runRoot, 'dist'), '.js');
  const manifest = ['package.json', 'tsconfig.json', 'package-lock.json']
    .map((file) => path.join(runRoot, file))
    .filter((file) => fs.existsSync(file));
  return {
    sources: hashFileList(runRoot, sources),
    dist: hashFileList(runRoot, dist),
    manifest: hashFileList(runRoot, manifest),
  };
}

function toolsHash(run) {
  const dir = path.join(run, '.benchmark-tools');
  const files = walkFiles(dir, '');
  return hashFileList(dir, files);
}

function readToolsRevision(run) {
  const file = path.join(path.resolve(run), '.benchmark-tools', 'VERSION');
  if (!fs.existsSync(file)) throw new Error(`tools VERSION not found: ${file}`);
  const value = readText(file).trim();
  if (!value) throw new Error(`tools VERSION is empty: ${file}`);
  return value;
}

// The run copy must match the repository tools revision; a mismatch means the copy was
// edited or a new tools revision shipped without a fresh run.
function assertToolsRevision(run, repoRoot) {
  const runRevision = readToolsRevision(run);
  const repoVersionFile = path.join(repoRoot, 'benchmark-tools', 'VERSION');
  if (fs.existsSync(repoVersionFile)) {
    const repoRevision = readText(repoVersionFile).trim();
    if (repoRevision && repoRevision !== runRevision) {
      throw new Error(`tools revision mismatch: run ${runRevision}, repository ${repoRevision}`);
    }
  }
  return runRevision;
}

function evidenceCheck(checks) {
  return checks.every((check) => check.result === 'ok');
}

function addCheck(checks, name, command, result) {
  checks.push({
    name,
    command,
    exitCode: result.code,
    elapsedMs: result.elapsedMs,
    timedOut: result.timedOut,
    result: result.ok ? 'ok' : 'fail',
    stdout: result.stdout,
    stderr: result.stderr,
  });
}

async function prepare(run, options) {
  const runRoot = path.resolve(run);
  const repoRoot = options.repo ? path.resolve(options.repo) : findRepoRoot(runRoot);
  const tools = path.join(runRoot, '.benchmark-tools');
  if (!fs.existsSync(tools)) throw new Error(`fixed tools not found in ${tools}`);
  const toolsRevision = assertToolsRevision(runRoot, repoRoot);
  const listings = path.join(tools, 'listings.cjs');
  const cachePolicy = options.cache || 'cold-online';
  const evidence = evidenceDir(runRoot);
  fs.mkdirSync(evidence, { recursive: true });

  const prepareStarted = Date.now();
  const extractScaffoldStarted = Date.now();
  const scaffold = await runProcess(process.execPath, [listings, 'extract', repoRoot, runRoot, '--group', 'scaffold'], { cwd: runRoot });
  if (scaffold.code !== 0) throw new Error(`scaffold extraction failed: ${scaffold.stderr || scaffold.stdout}`);

  let seeded = false;
  if (cachePolicy === 'seeded-offline' && fs.existsSync(path.join(repoRoot, '.benchmark-cache', 'npm'))) {
    fs.cpSync(path.join(repoRoot, '.benchmark-cache', 'npm'), path.join(runRoot, '.npm-cache'), { recursive: true });
    seeded = true;
  }

  const installStarted = Date.now();
  const installArgs = ['install', '--cache', '.npm-cache', '--no-audit', '--no-fund'];
  if (seeded) installArgs.push('--offline');
  const installPromise = runProcess(NPM, installArgs, { cwd: runRoot, timeoutMs: 300_000 });

  const extractRestStarted = Date.now();
  const rest = await runProcess(process.execPath, [listings, 'extract', repoRoot, runRoot, '--group', 'crypto'], { cwd: runRoot });
  if (rest.code !== 0) throw new Error(`crypto extraction failed: ${rest.stderr || rest.stdout}`);
  const network = await runProcess(process.execPath, [listings, 'extract', repoRoot, runRoot, '--group', 'network'], { cwd: runRoot });
  if (network.code !== 0) throw new Error(`network extraction failed: ${network.stderr || network.stdout}`);
  const compare = await runProcess(process.execPath, [listings, 'compare', repoRoot, runRoot, '--group', 'all'], { cwd: runRoot });
  if (compare.code !== 0) throw new Error(`listing comparison failed: ${compare.stderr || compare.stdout}`);
  const extractRestEnded = Date.now();

  let install = await installPromise;
  let installEnded = Date.now();
  let fallbackToOnline = cachePolicy === 'seeded-offline' && !seeded;
  if (install.code !== 0 && seeded) {
    fallbackToOnline = true;
    const retryStarted = Date.now();
    install = await runProcess(NPM, ['install', '--cache', '.npm-cache', '--no-audit', '--no-fund'], {
      cwd: runRoot,
      timeoutMs: 300_000,
    });
    installEnded = Date.now();
    install.elapsedMs = Date.now() - retryStarted;
  }

  if (install.code !== 0) {
    throw new Error(`npm install failed after seeding=${seeded}: ${install.stderr || install.stdout}`);
  }
  if (!fs.existsSync(path.join(runRoot, 'package-lock.json'))) {
    throw new Error('npm install did not create package-lock.json');
  }

  const typecheck = await runProcess(NPM, ['run', 'typecheck'], { cwd: runRoot, timeoutMs: 120_000 });
  if (typecheck.code !== 0) {
    throw new Error(`typecheck failed: ${typecheck.stderr || typecheck.stdout}`);
  }

  const prepareEnded = Date.now();
  const evidenceValue = {
    schema: 1,
    toolsRevision,
    toolsHash: toolsHash(runRoot),
    cachePolicy: fallbackToOnline ? 'cold-online' : cachePolicy,
    seeded,
    fallbackToOnline,
    timings: {
      totalMs: prepareEnded - prepareStarted,
      scaffoldExtractionMs: extractScaffoldStarted ? installStarted - extractScaffoldStarted : null,
      installMs: installEnded - installStarted,
      extractionMs: extractRestEnded - extractRestStarted,
      overlapMs: Math.max(0, Math.min(installEnded, extractRestEnded) - Math.max(installStarted, extractRestStarted)),
      typecheckMs: typecheck.elapsedMs,
    },
    install: { exitCode: install.code, timedOut: install.timedOut },
    extraction: { scaffoldExit: scaffold.code, cryptoExit: rest.code, networkExit: network.code, compareExit: compare.code },
    typecheck: { exitCode: typecheck.code, elapsedMs: typecheck.elapsedMs },
    status: 'PASS',
  };
  writeJson(path.join(evidence, 'prepare.json'), evidenceValue);
  console.log(`prepare: PASS (install ${evidenceValue.timings.installMs} ms, extraction ${evidenceValue.timings.extractionMs} ms, overlap ${evidenceValue.timings.overlapMs} ms)`);
  return evidenceValue;
}

async function runLocalCheck(checks, name, command, args, options = {}) {
  const result = await runProcess(command, args, { env: childEnv({}), ...options, timeoutMs: options.timeoutMs || 180_000 });
  const ok = options.accept ? options.accept(result) : result.code === 0;
  addCheck(checks, name, [command, ...args].join(' '), { ...result, ok });
  return result;
}

// Server-only policy: local acceptance starts no client process and runs no synthetic
// protocol session. Every check is a compile, static, or socket-free known-answer check.
async function local(run, options = {}, runCheck = runLocalCheck) {
  const runRoot = path.resolve(run);
  const repoRoot = options.repo ? path.resolve(options.repo) : findRepoRoot(runRoot);
  const tools = path.join(runRoot, '.benchmark-tools');
  if (!fs.existsSync(tools)) throw new Error(`fixed tools not found in ${tools}`);
  const toolsRevision = assertToolsRevision(runRoot, repoRoot);
  const evidence = evidenceDir(runRoot);
  fs.mkdirSync(evidence, { recursive: true });
  const checks = [];

  await runCheck(checks, 'install-ci', NPM, ['ci', '--offline', '--cache', '.npm-cache', '--no-audit', '--no-fund'], {
    cwd: runRoot,
    timeoutMs: 300_000,
  });
  await runCheck(checks, 'typecheck', NPM, ['run', 'typecheck'], { cwd: runRoot });
  const selftest = await runCheck(checks, 'selftest', NPM, ['run', 'selftest'], {
    cwd: runRoot,
    accept: (result) => result.code === 0 && /self-tests:\s*12\/12/.test(result.stdout + result.stderr),
  });
  await runCheck(checks, 'build', NPM, ['run', 'build'], {
    cwd: runRoot,
    accept: (result) => result.code === 0 && fs.existsSync(path.join(runRoot, 'dist', 'index.js')),
  });
  await runCheck(checks, 'import-check', process.execPath, [path.join(tools, 'import-check.mjs'), runRoot], { cwd: runRoot });
  const listingComparison = await runCheck(checks, 'listing-compare', process.execPath, [path.join(tools, 'listings.cjs'), 'compare', repoRoot, runRoot, '--group', 'all'], {
    cwd: runRoot,
    accept: (result) => result.code === 0 && /17\/17/.test(result.stdout + result.stderr),
  });

  const status = evidenceCheck(checks) ? 'PASS' : 'FAIL';
  const value = {
    schema: EVIDENCE_SCHEMA,
    toolPolicy: 'fixed',
    cachePolicy: fs.existsSync(path.join(evidence, 'prepare.json')) ? readJson(path.join(evidence, 'prepare.json')).cachePolicy : 'unknown',
    toolsRevision,
    toolsHash: toolsHash(runRoot),
    fingerprint: fingerprint(runRoot),
    checks,
    status,
    selftestOutput: (selftest.stdout + selftest.stderr).split('\n').filter((line) => line.includes('self-tests:')).slice(-1)[0] || null,
    listingComparison: (listingComparison.stdout + listingComparison.stderr).split('\n').map((line) => line.trim()).filter(Boolean).slice(-1)[0] || null,
  };
  writeJson(path.join(evidence, 'local.json'), value);
  return value;
}

function activeClients(runRoot) {
  if (!IS_WINDOWS) {
    try {
      const output = execFileSync('ps', ['-eo', 'pid=,args='], { encoding: 'utf8', timeout: 10_000 });
      return output.split('\n').map((line) => /^\s*(\d+)\s+(.*)$/.exec(line)).filter(Boolean)
        .filter((match) => Number(match[1]) !== process.pid && /(?:^|\/)node(?:\s|$)/.test(match[2]) && /(?:src\/index\.ts|dist\/index\.js)/.test(match[2]) && (match[2].includes(runRoot) || fs.realpathSync(`/proc/${match[1]}/cwd`) === fs.realpathSync(runRoot)))
        .map((match) => ({ ProcessId: Number(match[1]), CommandLine: match[2] }));
    } catch (error) {
      throw new Error(`cannot verify active clients: ${error.message}`);
    }
  }
  const quoted = runRoot.replace(/'/g, "''");
  const script = [
    "$ErrorActionPreference = 'Stop';",
    `$run = '${quoted}';`,
    `Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
public static class L2ProcessDirectory {
  [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr OpenProcess(uint access, bool inherit, int id);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool CloseHandle(IntPtr handle);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool ReadProcessMemory(IntPtr handle, IntPtr address, byte[] data, int length, out IntPtr read);
  [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr handle, int type, ref BasicInfo info, int length, out int returned);
  [StructLayout(LayoutKind.Sequential)] struct BasicInfo { public IntPtr reserved, peb, reserved2, reserved3, id, reserved4; }
  static byte[] Read(IntPtr h, long address, int length) {
    var data = new byte[length]; IntPtr count;
    if (!ReadProcessMemory(h, new IntPtr(address), data, length, out count) || count.ToInt64() != length) throw new Win32Exception(Marshal.GetLastWin32Error());
    return data;
  }
  public static string CurrentDirectory(int id) {
    if (IntPtr.Size != 8) throw new InvalidOperationException("64-bit PowerShell required");
    IntPtr h = OpenProcess(0x1010, false, id);
    if (h == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
    try {
      var info = new BasicInfo(); int returned;
      if (NtQueryInformationProcess(h, 0, ref info, Marshal.SizeOf(typeof(BasicInfo)), out returned) != 0) throw new InvalidOperationException("cannot read process information");
      long parameters = BitConverter.ToInt64(Read(h, info.peb.ToInt64() + 0x20, 8), 0);
      byte[] directory = Read(h, parameters + 0x38, 16);
      int length = BitConverter.ToUInt16(directory, 0);
      long address = BitConverter.ToInt64(directory, 8);
      return Encoding.Unicode.GetString(Read(h, address, length));
    } finally { CloseHandle(h); }
  }
}
'@
`,
    '@(Get-CimInstance Win32_Process | Where-Object {',
    "  $_.Name -eq 'node.exe' -and $_.ProcessId -ne $PID -and $_.CommandLine -and",
    "  ($_.CommandLine.Contains('src\\index.ts') -or $_.CommandLine.Contains('dist\\index.js') -or $_.CommandLine.Contains('src/index.ts') -or $_.CommandLine.Contains('dist/index.js'))",
    '} | Where-Object { $_.CommandLine.Contains($run) -or ([IO.Path]::GetFullPath([L2ProcessDirectory]::CurrentDirectory($_.ProcessId)).TrimEnd([char]92) -ieq [IO.Path]::GetFullPath($run).TrimEnd([char]92)) } | Select-Object ProcessId,CommandLine) | ConvertTo-Json -Compress',
  ].join(' ');
  try {
    const output = execFileSync('powershell', ['-NoProfile', '-Command', script], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 10_000,
    });
    if (!output.trim()) return [];
    const rows = JSON.parse(output);
    return Array.isArray(rows) ? rows : [rows];
  } catch (error) {
    throw new Error(`cannot verify active clients: ${error.message}`);
  }
}

function verifyGateEvidence(run, repoRoot) {
  const runRoot = path.resolve(run);
  const evidence = evidenceDir(runRoot);
  const localPath = path.join(evidence, 'local.json');
  const reviewPath = path.join(evidence, 'review.json');
  if (!fs.existsSync(localPath)) throw new Error('gate: evidence/local.json is missing');
  if (!fs.existsSync(reviewPath)) throw new Error('gate: evidence/review.json is missing');
  const localValue = readJson(localPath);
  const review = readJson(reviewPath);
  if (localValue.schema !== EVIDENCE_SCHEMA || review.schema !== EVIDENCE_SCHEMA) {
    throw new Error('gate: rerun local checks and review with the current evidence schema');
  }
  if (localValue.status !== 'PASS') throw new Error(`gate: local status is ${localValue.status}`);
  if (localValue.toolsHash !== toolsHash(runRoot)) throw new Error('gate: fixed tools changed after local acceptance');
  if (localValue.toolsRevision !== assertToolsRevision(runRoot, repoRoot)) {
    throw new Error('gate: tools revision changed after local acceptance');
  }
  if (review.toolsHash !== localValue.toolsHash || review.toolsRevision !== localValue.toolsRevision) {
    throw new Error('gate: review tools do not match local evidence');
  }
  const current = fingerprint(runRoot);
  const keys = Object.keys(current);
  if (Object.keys(localValue.fingerprint || {}).length !== keys.length
      || Object.keys(review.fingerprint || {}).length !== keys.length
      || keys.some((key) => localValue.fingerprint[key] !== review.fingerprint[key])) {
    throw new Error('gate: review fingerprint does not match local evidence');
  }
  for (const key of keys) {
    if (current[key] !== localValue.fingerprint[key]) throw new Error(`gate: ${key} changed after local acceptance`);
  }
  if (review.verdict !== 'no checklist violations' || !Array.isArray(review.findings) || review.findings.length !== 0) {
    throw new Error('gate: independent review did not clear the client');
  }
  return localValue;
}

function gate(run, options = {}) {
  const runRoot = path.resolve(run);
  const repoRoot = options.repo ? path.resolve(options.repo) : findRepoRoot(runRoot);
  const localValue = verifyGateEvidence(runRoot, repoRoot);
  const active = activeClients(runRoot);
  if (active.length > 0) {
    throw new Error(`gate: another client is active (${active.map((row) => row.ProcessId).join(', ')})`);
  }
  console.log('gate: PASS');
  return localValue;
}

function liveTarget(mode, command) {
  if (mode === 'dist' && !command) return { name: 'dist', executable: process.execPath, args: ['dist/index.js'] };
  if ((mode === 'dev' && !command) || (mode === 'one' && command === 'dev')) {
    return { name: 'dev', executable: NPM, args: ['run', 'dev'] };
  }
  throw new Error('live requires --mode dist, --mode dev, or --mode one --command dev');
}

async function runUntilInGame(command, args, options = {}) {
  let inGameAt = null;
  const started = process.hrtime.bigint();
  const result = await runProcess(command, args, {
    ...options,
    dwellMs: ENTRY_DWELL_MS,
    onStdout: lineSplitter((line) => {
      if (line === 'IN_GAME' && inGameAt === null) {
        inGameAt = process.hrtime.bigint();
        return true;
      }
      return false;
    }),
  });
  return {
    result,
    inGameObserved: inGameAt !== null,
    entryElapsedMs: inGameAt === null ? null : Number(inGameAt - started) / 1e6,
    elapsedMs: Number(process.hrtime.bigint() - started) / 1e6,
    connectedMs: result.connectedMs,
    stayedConnected: result.stayedConnected,
    stoppedAfterDwell: result.stoppedAfterDwell,
  };
}

// Complete stdout lines only, LF or CRLF terminated. Returns true at the first entry line.
function lineSplitter(onLine) {
  let buffer = '';
  return (text) => {
    buffer += text;
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const raw of lines) {
      const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
      if (onLine(line)) return true;
    }
    return false;
  };
}

function liveHistory(previous, settingsHash, target) {
  if (!previous) return [];
  if (previous.status === 'PASS') throw new Error('live: this run already completed the entry dwell');
  if (previous.schema !== EVIDENCE_SCHEMA || !Array.isArray(previous.runs) || previous.runs.length === 0) {
    throw new Error('live: prior evidence is incompatible; use a new run directory');
  }
  if (previous.runs.some((entry) => entry.cleanup?.cleaned !== true)) {
    throw new Error('live: prior process-tree cleanup unconfirmed; do not retry');
  }
  if (previous.runs.some((entry) => entry.inGameObserved && entry.stayedConnected !== false)) {
    throw new Error('live: prior attempt completed the entry dwell or has no dwell outcome; do not retry');
  }
  if (previous.serverSettingsHash !== settingsHash) {
    throw new Error('live: settings differ from the prior live attempt; use a new run directory');
  }
  if (previous.commands?.length !== 1 || previous.commands[0] !== target ||
      previous.runs.some((entry) => entry.command !== target)) {
    throw new Error('live: launch target differs from the prior attempt; use a new run directory');
  }
  return previous.runs;
}

async function live(run, options) {
  const runRoot = path.resolve(run);
  const repoRoot = options.repo ? path.resolve(options.repo) : findRepoRoot(runRoot);
  const accepted = gate(runRoot, { repo: repoRoot });
  const target = liveTarget(options.mode ?? 'dist', options.command);
  if (fs.existsSync(path.join(runRoot, '.env'))) throw new Error('live: unexpected .env in run directory');
  const settings = readLiveEnv(repoRoot);
  const settingsHash = serverSettingsHash(settings);
  const evidence = evidenceDir(runRoot);
  fs.mkdirSync(evidence, { recursive: true });
  const livePath = path.join(evidence, 'live.json');
  const history = liveHistory(fs.existsSync(livePath) ? readJson(livePath) : null, settingsHash, target.name);
  const outcome = await runUntilInGame(target.executable, target.args, {
    cwd: runRoot, env: childEnv(settings), timeoutMs: LIVE_TIMEOUT_MS,
  });
  const { result, inGameObserved, connectedMs, stayedConnected, stoppedAfterDwell } = outcome;
  const { problems, status } = evaluateLiveOutcome({
    inGameObserved, timedOut: result.timedOut, connectedMs, cleanup: result.cleanup,
  });
  const report = parseReport(result.stdout + result.stderr);
  const statePath = [...result.stdout.matchAll(/^\[STATE\] ([A-Z_]+) -> ([A-Z_]+)\r?$/gm)]
    .map((match) => `${match[1]} -> ${match[2]}`);
  const entry = {
    attempt: history.length + 1, fingerprint: accepted.fingerprint,
    toolsRevision: accepted.toolsRevision, toolsHash: accepted.toolsHash,
    command: target.name, invocation: { executable: target.executable, args: target.args },
    exitCode: result.code, elapsedMs: outcome.elapsedMs,
    entryElapsedMs: outcome.entryElapsedMs, timedOut: result.timedOut,
    cleanup: result.cleanup, inGameObserved,
    dwellMs: ENTRY_DWELL_MS, connectedMs, stayedConnected, stoppedAfterDwell,
    captureMethod: 'complete standalone stdout line', stateTransitions: statePath,
    notes: redactText(report.fields.notes || '', settings), problems,
    result: status === 'PASS' ? 'ok' : 'fail',
  };
  writeJson(path.join(evidence, `live-${target.name}-${entry.attempt}.json`), entry);
  writeJson(livePath, {
    schema: EVIDENCE_SCHEMA, status, commands: [target.name], fingerprint: accepted.fingerprint,
    toolsRevision: accepted.toolsRevision, toolsHash: accepted.toolsHash,
    serverSettingsHash: settingsHash, runs: [...history, entry],
  });
  console.log(`live: ${status} (IN_GAME: ${inGameObserved}, dwell: ${stayedConnected}, connected ${connectedMs === null ? 'n/a' : Math.round(connectedMs)} ms, entry ${outcome.entryElapsedMs} ms)`);
  if (status !== 'PASS') process.exitCode = 1;
  return { status, results: [entry] };
}

function offlineIdentity(run, options = {}) {
  const runRoot = path.resolve(run);
  const repoRoot = options.repo ? path.resolve(options.repo) : findRepoRoot(runRoot);
  return {
    ...fingerprint(runRoot),
    toolsRevision: assertToolsRevision(runRoot, repoRoot),
    toolsHash: toolsHash(runRoot),
  };
}

// In-process checks only: the server-only policy forbids starting a synthetic client or
// process fixture, so process handling is verified on the authorized server, not here.
async function selftest() {
  const problems = [];
  const expect = (condition, message) => {
    if (!condition) problems.push(message);
  };

  const passLF = 'IN_GAME\n=== REPORT ===\nstatus: PASS\nself-tests: 14/14\nnotes:\npingsAnswered: 1\nstate-path: A -> B\n';
  const passCRLF = passLF.replace(/\n/g, '\r\n');
  for (const [name, text] of [['LF', passLF], ['CRLF', passCRLF]]) {
    const report = parseReport(text);
    expect(report.count === 1, `${name}: report count`);
    expect(report.fields.status === 'PASS', `${name}: status`);
    expect(report.fields['self-tests'] === '14/14', `${name}: self-tests`);
    expect(report.notesPresent && report.notesEmpty, `${name}: empty notes`);
    expect(numberField(report.fields, 'pingsAnswered') === 1, `${name}: pings`);
  }
  const artifactsReport = parseReport('=== REPORT ===\nstatus: PASS\nartifacts: pingsAnswered=1 ggSkipped=false\nnotes:\n');
  expect(numberField(artifactsReport.fields, 'pingsAnswered') === 1, 'pings in artifacts');
  expect(numberField({ artifacts: 'pingsAnswered=1x' }, 'pingsAnswered') === null, 'invalid ping count');

  const duplicate = '=== REPORT ===\nstatus: PASS\n=== REPORT ===\nstatus: FAIL\n';
  expect(parseReport(duplicate).count === 2, 'duplicate markers');

  const missingNotes = '=== REPORT ===\nstatus: PASS\nself-tests: 14/14\n';
  const missingReport = parseReport(missingNotes);
  expect(!missingReport.notesPresent, 'missing notes field must be distinguishable');
  expect(parseReport('=== REPORT ===\nstatus: FAIL\nnotes: L2_LOGIN_IP is missing\n').notesEmpty === false, 'non-empty notes');

  expect(liveTarget('one', 'dev').name === 'dev', 'single-command dev');
  expect(liveTarget('dev').name === 'dev', 'dev mode');
  const distTarget = liveTarget('dist');
  expect(distTarget.name === 'dist' && distTarget.executable === process.execPath &&
    JSON.stringify(distTarget.args) === JSON.stringify(['dist/index.js']), 'compiled entry runs directly under Node');
  let unsupportedLiveCommand = false;
  try { liveTarget('one', 'start'); } catch { unsupportedLiveCommand = true; }
  expect(unsupportedLiveCommand, 'unsupported live command');

  // Entry detection is checked on text only: the server-only policy forbids a synthetic client.
  const collector = () => {
    const seen = [];
    const feed = lineSplitter((line) => {
      seen.push(line);
      return line === 'IN_GAME';
    });
    return { seen, feed };
  };
  const split = collector();
  expect(split.feed('NOT_IN_GAME\nIN_') === false && split.feed('GAME\r\n') === true
    && split.seen.join('|') === 'NOT_IN_GAME|IN_GAME', 'standalone split CRLF IN_GAME is detected');
  const padded = collector();
  expect(padded.feed(' IN_GAME \n') === false && padded.feed('xIN_GAME\n') === false
    && padded.feed('IN_GAMEx\n') === false, 'non-standalone IN_GAME is rejected');
  const incomplete = collector();
  expect(incomplete.feed('IN_GAME') === false && incomplete.seen.length === 0, 'incomplete IN_GAME line is rejected');
  const afterEntry = collector();
  expect(afterEntry.feed('IN_GAME\nIN_GAME\n') === true && afterEntry.seen.length === 1, 'entry detection stops scanning at the first entry line');

  expect(ENTRY_DWELL_MS === 10_000, 'entry dwell is 10 s');
  expect(ENTRY_CLOCK_TOLERANCE_MS === 250, 'entry dwell clock tolerance is 250 ms');
  expect(dwellSurvived(10_000), 'exact 10 s survives');
  expect(dwellSurvived(10_250), 'forced stop after the dwell survives');
  expect(dwellSurvived(9_750), 'dwell tolerance still survives');
  expect(!dwellSurvived(9_749), 'sub-dwell close fails');
  expect(!dwellSurvived(null), 'missing dwell duration fails');

  const passedDwell = evaluateLiveOutcome({ inGameObserved: true, timedOut: false, connectedMs: 10_050, cleanup: { cleaned: true } });
  expect(passedDwell.status === 'PASS' && passedDwell.problems.length === 0, 'completed dwell passes');
  const earlyClose = evaluateLiveOutcome({ inGameObserved: true, timedOut: false, connectedMs: 9_700, cleanup: { cleaned: true } });
  expect(earlyClose.status === 'FAIL' && earlyClose.problems[0].includes('before the 10000 ms entry dwell'), 'sub-dwell drop fails');
  const missingEntry = evaluateLiveOutcome({ inGameObserved: false, timedOut: false, connectedMs: null, cleanup: { cleaned: true } });
  expect(missingEntry.status === 'FAIL', 'missing IN_GAME fails');
  const uncleanDwell = evaluateLiveOutcome({ inGameObserved: true, timedOut: false, connectedMs: 10_000, cleanup: { cleaned: false } });
  expect(uncleanDwell.status === 'FAIL' && uncleanDwell.problems.includes('process tree cleanup was not confirmed'), 'cleanup is mandatory');
  const timeoutDwell = evaluateLiveOutcome({ inGameObserved: true, timedOut: true, connectedMs: 5_000, cleanup: { cleaned: true } });
  expect(timeoutDwell.status === 'FAIL', 'timeout during dwell fails');

  const secrets = parseEnv(["L2_USERNAME=secret-user", "L2_PASSWORD=secret-pass"].join(String.fromCharCode(10)));
  expect(redactText('secret-user / secret-pass', secrets) === '*** / ***', 'redact credentials');
  expect(redactText('connect timeout 127.0.0.1:2106', secrets) === 'connect timeout [endpoint withheld]',
    'omit endpoint from timeout evidence');

  const baseSettings = {
    L2_LOGIN_IP: '127.0.0.1',
    L2_LOGIN_PORT: '2106',
    L2_GAME_PORT: '7777',
    L2_SERVER_ID: '2',
    L2_CHAR_SLOT: '0',
    L2_PROTOCOL: '267',
  };
  expect(
    serverSettingsHash(baseSettings) !== serverSettingsHash({ ...baseSettings, L2_GAME_IP: '10.0.0.5' }),
    'game ip presence changes settings hash',
  );
  expect(
    serverSettingsHash({ ...baseSettings, L2_GAME_IP: '10.0.0.5' })
      !== serverSettingsHash({ ...baseSettings, L2_GAME_IP: '10.0.0.6' }),
    'game ip value changes settings hash',
  );
  expect(
    serverSettingsHash({ ...baseSettings, L2_GAME_IP: '' }) === serverSettingsHash(baseSettings),
    'empty game ip equals unset',
  );

  expect(serverSettingsHash({ ...baseSettings, ...secrets }) === serverSettingsHash(baseSettings),
    'credentials do not contribute to settings hash');

  const settingsHash = serverSettingsHash(baseSettings);
  const previous = { schema: EVIDENCE_SCHEMA, status: 'FAIL', serverSettingsHash: settingsHash,
    commands: ['dist'], runs: [{ command: 'dist', inGameObserved: false, cleanup: { cleaned: true } }] };
  expect(liveHistory(null, settingsHash, 'dist').length === 0, 'first attempt starts with no history');
  expect(liveHistory(previous, settingsHash, 'dist') === previous.runs, 'same series retains prior evidence');
  const subDwellRuns = [{ command: 'dist', inGameObserved: true, stayedConnected: false, cleanup: { cleaned: true } }];
  expect(liveHistory({ ...previous, runs: subDwellRuns }, settingsHash, 'dist') === subDwellRuns,
    'sub-dwell drop may be retried');
  for (const [prior, hash, message] of [
    [previous, 'changed', 'settings differ'],
    [{ ...previous, commands: ['dev'], runs: [{ ...previous.runs[0], command: 'dev' }] },
      settingsHash, 'launch target differs'],
    [{ ...previous, status: 'PASS' }, settingsHash, 'already completed'],
    [{ ...previous, runs: [{ inGameObserved: false, cleanup: { cleaned: false } }] }, settingsHash, 'cleanup unconfirmed'],
    [{ ...previous, runs: [{ inGameObserved: true, stayedConnected: true, cleanup: { cleaned: true } }] },
      settingsHash, 'completed the entry dwell'],
    [{ ...previous, runs: [{ inGameObserved: true, cleanup: { cleaned: true } }] },
      settingsHash, 'no dwell outcome'],
  ]) {
    let blocked = false;
    try { liveHistory(prior, hash, 'dist'); } catch (error) { blocked = error.message.includes(message); }
    expect(blocked, `live history must block: ${message}`);
  }

  const gateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'l2-launcher-offline-'));
  try {
    const revision = 'test-revision';
    for (const dir of ['.benchmark-tools', 'benchmark-tools', 'dist', 'src']) {
      fs.mkdirSync(path.join(gateDir, dir));
    }
    fs.writeFileSync(path.join(gateDir, '.benchmark-tools', 'VERSION'), revision);
    const repoVersion = path.join(gateDir, 'benchmark-tools', 'VERSION');
    fs.writeFileSync(repoVersion, revision);
    fs.writeFileSync(path.join(gateDir, 'dist', 'index.js'), '');
    const sourceFile = path.join(gateDir, 'src', 'index.ts');
    fs.writeFileSync(sourceFile, '');
    const forbiddenAccesses = [];
    const originals = {};
    // Guard the real offline entry points in-process. Stub only the compile/install checks;
    // do not start a child, create a protocol fixture, or write a .env file.
    for (const method of ['existsSync', 'readFileSync', 'openSync']) {
      originals[method] = fs[method];
      fs[method] = (file, ...args) => {
        if (typeof file === 'string' && path.basename(file).toLowerCase() === '.env') {
          forbiddenAccesses.push(method);
          throw new Error('offline path touched .env');
        }
        return originals[method](file, ...args);
      };
    }
    try {
      const opts = { repo: gateDir };
      const { toolsHash: hash, toolsRevision, ...client } = offlineIdentity(gateDir, opts);
      const localValue = await local(gateDir, opts, async (checks, name, command, args, options) => {
        const stdout = name === 'selftest' ? 'self-tests: 12/12' : name === 'listing-compare' ? '17/17' : '';
        const result = { code: 0, stdout, stderr: '', elapsedMs: 0, timedOut: false };
        addCheck(checks, name, [command, ...args].join(' '), { ...result, ok: options.accept?.(result) ?? true });
        return result;
      });
      expect(toolsRevision === revision && hash === localValue.toolsHash, 'offline tools identity');
      expect(localValue.status === 'PASS' && localValue.checks.length === 6, 'offline local checks recorded');
      expect(Object.keys(client).sort().join(',') === 'dist,manifest,sources', 'offline identity has no settings');
      expect(JSON.stringify(client) === JSON.stringify(localValue.fingerprint), 'local fingerprint matches offline identity');
      const reviewFile = path.join(gateDir, 'evidence', 'review.json');
      const review = { schema: EVIDENCE_SCHEMA, toolsRevision, toolsHash: hash, fingerprint: client,
        verdict: 'no checklist violations', findings: [] };
      const gateRejects = (message) => {
        try { verifyGateEvidence(gateDir, gateDir); } catch (error) { return error.message.includes(message); }
        return false;
      };
      writeJson(reviewFile, { ...review, toolsHash: 'wrong' });
      expect(gateRejects('review tools do not match'), 'stale review tools must fail gate');
      writeJson(reviewFile, { ...review, fingerprint: { ...client, sources: 'wrong' } });
      expect(gateRejects('review fingerprint does not match'), 'stale review fingerprint must fail gate');
      fs.writeFileSync(reviewFile, '﻿' + JSON.stringify(review), 'utf8');
      expect(gateRejects('review.json must be UTF-8 without BOM'), 'BOM must fail gate with a clear diagnostic');
      writeJson(reviewFile, review);
      expect(verifyGateEvidence(gateDir, gateDir).status === 'PASS', 'matching offline evidence passes gate validation');
      const distFile = path.join(gateDir, 'dist', 'index.js');
      const originalDist = fs.readFileSync(distFile);
      fs.appendFileSync(distFile, '\n// changed');
      expect(gateRejects('dist changed'), 'changed build must fail gate');
      fs.writeFileSync(distFile, originalDist);
      fs.writeFileSync(sourceFile, '// changed');
      expect(gateRejects('sources changed'), 'changed sources must fail gate');
      fs.writeFileSync(repoVersion, 'newer-revision');
      expect(gateRejects('tools revision mismatch'), 'stale repository tools revision must fail gate');
    } finally {
      Object.assign(fs, originals);
    }
    expect(forbiddenAccesses.length === 0, 'offline acceptance, identity and gate must not try to open or check .env');
  } finally {
    fs.rmSync(gateDir, { recursive: true, force: true });
  }

  if (problems.length) {
    console.error('launcher selftest: FAIL');
    for (const problem of problems) console.error(`  ${problem}`);
    process.exitCode = 1;
    return false;
  }
  console.log('launcher selftest: PASS');
  return true;
}

function parseArgs(argv) {
  const args = [...argv];
  const command = args.shift();
  const positional = [];
  const options = {};
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--mode') options.mode = args[++i];
    else if (arg === '--command') options.command = args[++i];
    else if (arg === '--cache') options.cache = args[++i];
    else if (arg === '--plan') options.plan = args[++i];
    else if (arg === '--repo') options.repo = args[++i];
    else positional.push(arg);
  }
  return { command, positional, options };
}

async function main() {
  const { command, positional, options } = parseArgs(process.argv.slice(2));
  if (!command) {
    console.error('usage: launcher.cjs selftest | prepare <run> [--cache cold-online|seeded-offline] [--repo <repo>] | local <run> [--repo <repo>] | gate <run> [--repo <repo>] | live <run> [--mode dist|dev|one] [--command dev] [--repo <repo>] | fingerprint <run> [--repo <repo>]');
    process.exitCode = 2;
    return;
  }
  switch (command) {
    case 'selftest':
      await selftest();
      break;
    case 'prepare':
      if (!positional[0]) throw new Error('prepare requires a run directory');
      await prepare(positional[0], options);
      break;
    case 'local': {
      if (!positional[0]) throw new Error('local requires a run directory');
      const result = await local(positional[0], options);
      console.log(`local: ${result.status} (${result.checks.filter((check) => check.result === 'ok').length}/${result.checks.length} checks)`);
      if (result.status !== 'PASS') process.exitCode = 1;
      break;
    }
    case 'gate':
      if (!positional[0]) throw new Error('gate requires a run directory');
      gate(positional[0], options);
      break;
    case 'live':
      if (!positional[0]) throw new Error('live requires a run directory');
      await live(positional[0], options);
      break;
    case 'fingerprint':
      if (!positional[0]) throw new Error('fingerprint requires a run directory');
      console.log(JSON.stringify(offlineIdentity(positional[0], options), null, 2));
      break;
    default:
      throw new Error(`unknown command: ${command}`);
  }
}

main().catch((error) => {
  console.error(`launcher: ${error && error.message ? error.message : error}`);
  process.exitCode = 1;
});

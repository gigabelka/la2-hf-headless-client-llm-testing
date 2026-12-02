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
const { pathToFileURL } = require('node:url');

const TOOL_DIR = __dirname;
const IS_WINDOWS = process.platform === 'win32';
const NPM = IS_WINDOWS ? 'npm.cmd' : 'npm';
const LIVE_TIMEOUT_MS = 120_000;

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
const SERVER_KEYS = ['L2_LOGIN_IP', 'L2_LOGIN_PORT', 'L2_GAME_PORT', 'L2_SERVER_ID', 'L2_CHAR_SLOT', 'L2_PROTOCOL'];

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
  return JSON.parse(readText(file));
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

function redact(value) {
  return String(value).replace(/[^\s]/g, '*');
}

function redactEnv(env) {
  const copy = {};
  for (const [key, value] of Object.entries(env)) {
    copy[key] = SECRET_KEYS.has(key) ? redact(value) : value;
  }
  return copy;
}

function redactText(text, settings) {
  let output = String(text || '');
  for (const key of SECRET_KEYS) {
    const value = settings[key];
    if (value) output = output.split(value).join('***');
  }
  return output;
}

function readLiveEnv(repoRoot) {
  const envPath = path.join(repoRoot, '.env');
  if (!fs.existsSync(envPath)) throw new Error(`live settings not found: ${envPath}`);
  const parsed = parseEnv(readText(envPath));
  const selected = {};
  for (const key of ENV_ALLOWLIST) {
    if (Object.prototype.hasOwnProperty.call(parsed, key)) {
      const value = String(parsed[key]).trim();
      if (value !== '') selected[key] = value;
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
    if (key.startsWith('L2_')) delete env[key];
  }
  return Object.assign(env, settings);
}

function serverSettingsHash(settings) {
  const parts = [];
  for (const key of SERVER_KEYS) {
    parts.push(`${key}=${Object.prototype.hasOwnProperty.call(settings, key) ? settings[key] : ''}`);
  }
  parts.push(`L2_GAME_IP=${Object.prototype.hasOwnProperty.call(settings, 'L2_GAME_IP') ? 'set' : 'unset'}`);
  return sha256(parts.join('\n'));
}

function listProcessTree(rootPid) {
  if (!IS_WINDOWS) return [rootPid];
  try {
    const script = '@(Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId) | ConvertTo-Json -Compress';
    const output = execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8', windowsHide: true });
    const rows = output.trim() ? JSON.parse(output) : [];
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
    return [rootPid];
  }
}

function processAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function sleep(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function killTree(rootPid) {
  const pids = listProcessTree(rootPid);
  if (IS_WINDOWS) {
    try {
      execFileSync('taskkill', ['/PID', String(rootPid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    } catch {
      // The process may already be gone.
    }
  } else {
    try {
      process.kill(-rootPid, 'SIGKILL');
    } catch {
      try {
        process.kill(rootPid, 'SIGKILL');
      } catch {
        // Already gone.
      }
    }
  }
  for (let i = 0; i < 20; i += 1) {
    if (!pids.some(processAlive)) return { cleaned: true, pids };
    await sleep(250);
  }
  return { cleaned: !pids.some(processAlive), pids };
}

function runProcess(command, args, options = {}) {
  const {
    cwd = process.cwd(),
    env = process.env,
    timeoutMs = 0,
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
    let stoppedOnOutput = false;
    const stopTree = () => {
      if (cleanupPromise) return;
      if (timer) clearTimeout(timer);
      cleanup = { cleaned: false, pids: [] };
      cleanupPromise = terminateTree(child.pid).catch(() => ({ cleaned: false, pids: [] }));
    };

    child.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      stdout += text;
      if (onStdout && onStdout(text) === true && !timedOut && !stoppedOnOutput) {
        stoppedOnOutput = true;
        stopTree();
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
        stopTree();
      }, timeoutMs);
    }

    child.on('error', async (error) => {
      if (timer) clearTimeout(timer);
      if (cleanupPromise) cleanup = await cleanupPromise;
      resolve({ code: null, stdout, stderr: stderr + String(error), elapsedMs: Date.now() - started, timedOut, stoppedOnOutput, cleanup });
    });
    child.on('close', async (code) => {
      if (timer) clearTimeout(timer);
      if (cleanupPromise) cleanup = await cleanupPromise;
      resolve({ code, stdout, stderr, elapsedMs: Date.now() - started, timedOut, stoppedOnOutput, cleanup });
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

function fingerprint(run, settings) {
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
    serverSettings: settings ? serverSettingsHash(settings) : null,
  };
}

function toolsHash(run) {
  const dir = path.join(run, '.benchmark-tools');
  const files = walkFiles(dir, '');
  return hashFileList(dir, files);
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
  });
}

async function prepare(run, options) {
  const runRoot = path.resolve(run);
  const repoRoot = options.repo ? path.resolve(options.repo) : findRepoRoot(runRoot);
  const tools = path.join(runRoot, '.benchmark-tools');
  if (!fs.existsSync(tools)) throw new Error(`fixed tools not found in ${tools}`);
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
  const result = await runProcess(command, args, { ...options, timeoutMs: options.timeoutMs || 180_000 });
  const ok = options.accept ? options.accept(result) : result.code === 0;
  addCheck(checks, name, [command, ...args].join(' '), { ...result, ok });
  return result;
}

async function local(run, options = {}) {
  const runRoot = path.resolve(run);
  const repoRoot = options.repo ? path.resolve(options.repo) : findRepoRoot(runRoot);
  const tools = path.join(runRoot, '.benchmark-tools');
  const evidence = evidenceDir(runRoot);
  fs.mkdirSync(evidence, { recursive: true });
  const checks = [];

  await runLocalCheck(checks, 'install-ci', NPM, ['ci', '--offline', '--cache', '.npm-cache', '--no-audit', '--no-fund'], {
    cwd: runRoot,
    timeoutMs: 300_000,
  });
  await runLocalCheck(checks, 'typecheck', NPM, ['run', 'typecheck'], { cwd: runRoot });
  const selftest = await runLocalCheck(checks, 'selftest', NPM, ['run', 'selftest'], {
    cwd: runRoot,
    accept: (result) => result.code === 0 && /self-tests:\s*12\/12/.test(result.stdout + result.stderr),
  });
  await runLocalCheck(checks, 'build', NPM, ['run', 'build'], { cwd: runRoot });
  await runLocalCheck(checks, 'import-check', process.execPath, [path.join(tools, 'import-check.mjs'), runRoot], { cwd: runRoot });
  await runLocalCheck(checks, 'dispatch-login', process.execPath, [path.join(tools, 'dispatch.mjs'), runRoot, 'login'], { cwd: runRoot });
  await runLocalCheck(checks, 'dispatch-game', process.execPath, [path.join(tools, 'dispatch.mjs'), runRoot, 'game'], { cwd: runRoot });
  await runLocalCheck(checks, 'dispatch-game-preinit', process.execPath, [path.join(tools, 'dispatch.mjs'), runRoot, 'game-preinit'], { cwd: runRoot });
  await runLocalCheck(checks, 'dispatch-game-early', process.execPath, [path.join(tools, 'dispatch.mjs'), runRoot, 'game-early'], { cwd: runRoot });
  await runLocalCheck(checks, 'dispatch-game-budget', process.execPath, [path.join(tools, 'dispatch.mjs'), runRoot, 'game-budget'], { cwd: runRoot });
  await runLocalCheck(checks, 'dispatch-gg-silence', process.execPath, [path.join(tools, 'dispatch.mjs'), runRoot, 'gg-silence'], { cwd: runRoot });
  await runLocalCheck(checks, 'dispatch-gg-redispatch', process.execPath, [path.join(tools, 'dispatch.mjs'), runRoot, 'gg-redispatch'], { cwd: runRoot });

  const missing = await missingSetting(runRoot, tools);
  addCheck(checks, 'missing-setting', 'npm run dev (no L2_* settings)', {
    code: missing.code,
    elapsedMs: missing.elapsedMs,
    timedOut: missing.timedOut,
    ok: missing.ok,
  });

  let settings = null;
  try {
    settings = readLiveEnv(repoRoot);
  } catch {
    settings = null;
  }
  const fp = fingerprint(runRoot, settings);
  const toolsReport = toolsHash(runRoot);
  const status = evidenceCheck(checks) ? 'PASS' : 'FAIL';
  const value = {
    schema: 1,
    toolPolicy: 'fixed',
    cachePolicy: fs.existsSync(path.join(evidence, 'prepare.json')) ? readJson(path.join(evidence, 'prepare.json')).cachePolicy : 'unknown',
    toolsHash: toolsReport,
    fingerprint: fp,
    checks,
    status,
    selftestOutput: (selftest.stdout + selftest.stderr).split('\n').filter((line) => line.includes('self-tests:')).slice(-1)[0] || null,
  };
  writeJson(path.join(evidence, 'local.json'), value);
  console.log(`local: ${status} (${checks.filter((check) => check.result === 'ok').length}/${checks.length} checks)`);
  if (status !== 'PASS') process.exitCode = 1;
  return value;
}

async function missingSetting(runRoot, tools) {
  if (fs.existsSync(path.join(runRoot, '.env'))) {
    throw new Error('run directory must not contain .env');
  }
  const log = path.join(evidenceDir(runRoot), 'no-socket.log');
  try {
    fs.rmSync(log, { force: true });
  } catch {
    // ignore
  }
  const env = childEnv({});
  env.NO_SOCKET_LOG = log;
  const importPath = path.join(tools, 'no-socket.mjs');
  // NODE_OPTIONS rejects a bare absolute Windows path; a file URL is portable.
  const importUrl = pathToFileURL(importPath).href;
  env.NODE_OPTIONS = `${env.NODE_OPTIONS ? env.NODE_OPTIONS + ' ' : ''}--import=${importUrl}`;
  const result = await runProcess(NPM, ['run', 'dev'], { cwd: runRoot, env, timeoutMs: LIVE_TIMEOUT_MS });
  const report = parseReport(result.stdout + result.stderr);
  const socketAttempted = fs.existsSync(log) && readText(log).trim() !== '';
  const notes = report.fields.notes || '';
  const ok = result.code !== 0
    && !result.timedOut
    && report.count === 1
    && report.fields.status === 'FAIL'
    && report.notesPresent
    && notes.trim() !== ''
    && !socketAttempted;
  return { ...result, report, socketAttempted, ok };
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

function gate(run) {
  const runRoot = path.resolve(run);
  const evidence = evidenceDir(runRoot);
  const localPath = path.join(evidence, 'local.json');
  const reviewPath = path.join(evidence, 'review.json');
  if (!fs.existsSync(localPath)) throw new Error('gate: evidence/local.json is missing');
  if (!fs.existsSync(reviewPath)) throw new Error('gate: evidence/review.json is missing');
  const localValue = readJson(localPath);
  const review = readJson(reviewPath);
  if (localValue.status !== 'PASS') throw new Error(`gate: local status is ${localValue.status}`);
  if (localValue.toolsHash !== toolsHash(runRoot)) throw new Error('gate: fixed tools changed after local acceptance');
  if (JSON.stringify(localValue.fingerprint) !== JSON.stringify(review.fingerprint)) {
    throw new Error('gate: review fingerprint does not match local evidence');
  }
  const current = fingerprint(runRoot, null);
  for (const key of ['sources', 'dist', 'manifest']) {
    if (current[key] !== localValue.fingerprint[key]) throw new Error(`gate: ${key} changed after local acceptance`);
  }
  if (review.verdict !== 'no checklist violations' && !(Array.isArray(review.findings) && review.findings.length === 0)) {
    throw new Error('gate: independent review did not clear the client');
  }
  const active = activeClients(runRoot);
  if (active.length > 0) {
    throw new Error(`gate: another client is active (${active.map((row) => row.ProcessId).join(', ')})`);
  }
  console.log('gate: PASS');
  return { local: localValue, review };
}

function liveCommands(mode, command) {
  if ((mode === 'dev' && !command) || (mode === 'one' && command === 'dev')) return ['dev'];
  throw new Error('live requires --mode dev, or --mode one --command dev');
}

async function runUntilInGame(command, args, options = {}) {
  let buffer = '';
  let inGameAt = null;
  const started = process.hrtime.bigint();
  const result = await runProcess(command, args, {
    ...options,
    onStdout: (chunk) => {
      buffer += chunk;
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const raw of lines) {
        const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
        if (line === 'IN_GAME' && inGameAt === null) {
          inGameAt = process.hrtime.bigint();
          return true;
        }
      }
      return false;
    },
  });
  return { result, inGameObserved: inGameAt !== null,
    entryElapsedMs: inGameAt === null ? null : Number(inGameAt - started) / 1e6,
    elapsedMs: Number(process.hrtime.bigint() - started) / 1e6 };
}

async function live(run, options) {
  const runRoot = path.resolve(run);
  const repoRoot = options.repo ? path.resolve(options.repo) : findRepoRoot(runRoot);
  const gateResult = gate(runRoot);
  const commands = liveCommands(options.mode || 'dev', options.command);
  const settings = readLiveEnv(repoRoot);
  const settingsHash = serverSettingsHash(settings);
  if (gateResult.local.fingerprint.serverSettings !== settingsHash) {
    throw new Error('live: server settings changed since local acceptance');
  }
  const evidence = evidenceDir(runRoot);
  fs.mkdirSync(evidence, { recursive: true });
  const outcome = await runUntilInGame(NPM, ['run', 'dev'], {
    cwd: runRoot, env: childEnv(settings), timeoutMs: LIVE_TIMEOUT_MS,
  });
  const { result, inGameObserved } = outcome;
  const problems = [];
  if (!inGameObserved) problems.push(result.timedOut ? 'external timeout before IN_GAME' : 'IN_GAME was not observed');
  if (result.timedOut) problems.push('external timeout');
  if (!result.cleanup.cleaned) problems.push('process tree cleanup was not confirmed');
  const report = parseReport(result.stdout + result.stderr);
  const statePath = [...result.stdout.matchAll(/^\[STATE\] ([A-Z_]+) -> ([A-Z_]+)\r?$/gm)]
    .map((match) => `${match[1]} -> ${match[2]}`);
  const entry = {
    command: 'dev', exitCode: result.code, elapsedMs: outcome.elapsedMs,
    entryElapsedMs: outcome.entryElapsedMs, timedOut: result.timedOut,
    cleanup: result.cleanup, inGameObserved, stoppedOnEntry: result.stoppedOnOutput,
    captureMethod: 'complete standalone stdout line', stateTransitions: statePath,
    notes: redactText(report.fields.notes || '', settings), problems,
    result: problems.length === 0 ? 'ok' : 'fail',
  };
  const status = entry.result === 'ok' ? 'PASS' : 'FAIL';
  writeJson(path.join(evidence, 'live-dev.json'), entry);
  writeJson(path.join(evidence, 'live.json'), {
    schema: 1, status, commands, fingerprint: fingerprint(runRoot, settings),
    serverSettingsHash: settingsHash, redactedSettings: redactEnv(settings), runs: [entry],
  });
  console.log(`live: ${status} (IN_GAME: ${inGameObserved}, entry ${outcome.entryElapsedMs} ms)`);
  if (status !== 'PASS') process.exitCode = 1;
  return { status, results: [entry] };
}

function fingerprintCommand(run, options = {}) {
  const runRoot = path.resolve(run);
  const repoRoot = options.repo ? path.resolve(options.repo) : findRepoRoot(runRoot);
  const settings = readLiveEnv(repoRoot);
  const value = {
    ...fingerprint(runRoot, settings),
    toolsHash: toolsHash(runRoot),
  };
  console.log(JSON.stringify(value, null, 2));
  return value;
}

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

  expect(JSON.stringify(liveCommands('one', 'dev')) === JSON.stringify(['dev']), 'single-command dev');
  expect(JSON.stringify(liveCommands('dev')) === JSON.stringify(['dev']), 'dev mode');
  let unsupportedLiveCommand = false;
  try { liveCommands('one', 'start'); } catch { unsupportedLiveCommand = true; }
  expect(unsupportedLiveCommand, 'unsupported live command');

  const timeoutResult = await runProcess(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
    timeoutMs: 200,
    terminateTree: async (pid) => {
      try { process.kill(pid); } catch { /* already stopped */ }
      await new Promise((resolve) => setTimeout(resolve, 300));
      return { cleaned: false, pids: [pid] };
    },
  });
  expect(timeoutResult.timedOut && !timeoutResult.cleanup.cleaned && timeoutResult.cleanup.pids.length === 1,
    'timeout must wait for cleanup confirmation even if the child closes first');

  const synthetic = await runUntilInGame(process.execPath, ['-e',
    "process.stdout.write('NOT_IN_GAME\\nIN_'); setTimeout(() => { process.stdout.write('GAME\\r\\n'); setInterval(() => {}, 1000); }, 100);"],
    { timeoutMs: 5000 });
  expect(synthetic.inGameObserved && synthetic.result.stoppedOnOutput && synthetic.result.cleanup.cleaned && !synthetic.result.timedOut,
    'standalone split CRLF IN_GAME stops and cleans the process');
  const unconfirmed = await runUntilInGame(process.execPath, ['-e', "console.log('IN_GAME'); setInterval(() => {}, 1000);"], {
    timeoutMs: 5000,
    terminateTree: async (pid) => {
      try { process.kill(pid); } catch { /* already stopped */ }
      await new Promise((resolve) => setTimeout(resolve, 100));
      return { cleaned: false, pids: [pid] };
    },
  });
  expect(unconfirmed.inGameObserved && !unconfirmed.result.cleanup.cleaned,
    'entry cleanup must be confirmed before accepting the result');
  const noEntry = await runUntilInGame(process.execPath, ['-e', "console.log(' IN_GAME ');"], { timeoutMs: 5000 });
  expect(!noEntry.inGameObserved && !noEntry.result.stoppedOnOutput, 'non-standalone IN_GAME is rejected');
  const noNewline = await runUntilInGame(process.execPath, ['-e', "process.stdout.write('IN_GAME');"], { timeoutMs: 5000 });
  expect(!noNewline.inGameObserved, 'incomplete IN_GAME line is rejected');

  const activeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'l2-active-client-'));
  const otherDir = fs.mkdtempSync(path.join(os.tmpdir(), 'l2-other-client-'));
  try {
    fs.mkdirSync(path.join(activeDir, 'src'));
    fs.mkdirSync(path.join(otherDir, 'src'));
    fs.writeFileSync(path.join(activeDir, 'src', 'index.ts'), 'setInterval(() => {}, 1000);');
    fs.writeFileSync(path.join(otherDir, 'src', 'index.ts'), 'setInterval(() => {}, 1000);');
    const active = spawn(process.execPath, ['src/index.ts'], { cwd: activeDir, windowsHide: true });
    const other = spawn(process.execPath, ['src/index.ts'], { cwd: otherDir, windowsHide: true });
    try {
      await new Promise((resolve) => setTimeout(resolve, 300));
      const clients = activeClients(activeDir);
      expect(clients.some((row) => row.ProcessId === active.pid), 'relative client entry must be detected');
      expect(!clients.some((row) => row.ProcessId === other.pid), 'client in another directory must be excluded');
    } finally {
      active.kill();
      other.kill();
      await Promise.all([new Promise((resolve) => active.once('close', resolve)), new Promise((resolve) => other.once('close', resolve))]);
    }
  } catch (error) {
    problems.push(`active-client check: ${error.message}`);
  } finally {
    fs.rmSync(activeDir, { recursive: true, force: true });
    fs.rmSync(otherDir, { recursive: true, force: true });
  }

  const envDir = fs.mkdtempSync(path.join(os.tmpdir(), 'l2-launcher-env-'));
  try {
    const envFile = path.join(envDir, '.env');
    fs.writeFileSync(envFile, 'L2_LOGIN_IP=127.0.0.1\nL2_USERNAME=secret-user\nL2_PASSWORD=secret-pass\n');
    const parsed = parseEnv(readText(envFile));
    expect(parsed.L2_USERNAME === 'secret-user', 'parseEnv username');
    const redacted = redactEnv({ L2_USERNAME: 'secret-user', L2_PASSWORD: 'secret-pass', L2_LOGIN_IP: '127.0.0.1' });
    expect(redacted.L2_USERNAME !== 'secret-user', 'redact username');
    expect(redacted.L2_PASSWORD !== 'secret-pass', 'redact password');
    expect(redacted.L2_LOGIN_IP === '127.0.0.1', 'keep server setting');
  } finally {
    fs.rmSync(envDir, { recursive: true, force: true });
  }

  const gateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'l2-launcher-gate-'));
  try {
    fs.mkdirSync(path.join(gateDir, 'evidence'), { recursive: true });
    fs.mkdirSync(path.join(gateDir, '.benchmark-tools'), { recursive: true });
    fs.writeFileSync(path.join(gateDir, '.benchmark-tools', 'x.txt'), 'x', 'utf8');
    writeJson(path.join(gateDir, 'evidence', 'local.json'), {
      status: 'PASS',
      toolsHash: toolsHash(gateDir),
      fingerprint: { sources: 'a' },
    });
    writeJson(path.join(gateDir, 'evidence', 'review.json'), {
      fingerprint: { sources: 'b' },
      verdict: 'no checklist violations',
      findings: [],
    });
    let staleFailed = false;
    try {
      gate(gateDir);
    } catch {
      staleFailed = true;
    }
    expect(staleFailed, 'stale review fingerprint must fail gate');
  } finally {
    fs.rmSync(gateDir, { recursive: true, force: true });
  }

  const treeTool = path.join(TOOL_DIR, 'tree-fixture.cjs');
  if (fs.existsSync(treeTool)) {
    try {
      const result = require('node:child_process').spawnSync(process.execPath, [treeTool, 'check'], {
        encoding: 'utf8',
        timeout: 30_000,
      });
      expect(result.status === 0, `tree-fixture check: ${(result.stderr || result.stdout || '').trim()}`);
    } catch (error) {
      problems.push(`tree-fixture check failed to run: ${error.message}`);
    }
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
    console.error('usage: launcher.cjs selftest | prepare <run> [--cache cold-online|seeded-offline] [--repo <repo>] | local <run> [--repo <repo>] | gate <run> | live <run> --mode dev|one [--command dev] [--repo <repo>] | fingerprint <run> [--repo <repo>]');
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
    case 'local':
      if (!positional[0]) throw new Error('local requires a run directory');
      await local(positional[0], options);
      break;
    case 'gate':
      if (!positional[0]) throw new Error('gate requires a run directory');
      gate(positional[0]);
      break;
    case 'live':
      if (!positional[0]) throw new Error('live requires a run directory');
      await live(positional[0], options);
      break;
    case 'fingerprint':
      if (!positional[0]) throw new Error('fingerprint requires a run directory');
      fingerprintCommand(positional[0], options);
      break;
    default:
      throw new Error(`unknown command: ${command}`);
  }
}

main().catch((error) => {
  console.error(`launcher: ${error && error.message ? error.message : error}`);
  process.exitCode = 1;
});

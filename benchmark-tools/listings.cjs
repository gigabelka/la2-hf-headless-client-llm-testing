#!/usr/bin/env node
'use strict';

// Deterministic extractor/comparator for the 17 verbatim listings.
// Harness code: it never prints listing bodies, only counts, paths, and mismatches.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const TOOL_DIR = __dirname;
const MANIFEST_PATH = path.join(TOOL_DIR, 'listings.json');
const GROUPS = ['scaffold', 'crypto', 'network'];
// Plan revision this harness and the retained specification snapshot belong to.
const PLAN_REVISION = '6';

// path -> { group, source }. `source` is relative to the repository root.
const LISTINGS = [
  { file: 'package.json', group: 'scaffold', source: 'docs/spec/setup.md' },
  { file: 'tsconfig.json', group: 'scaffold', source: 'docs/spec/setup.md' },
  { file: '.env.example', group: 'scaffold', source: 'docs/spec/setup.md' },
  { file: 'src/types.ts', group: 'scaffold', source: 'docs/spec/listings.md' },
  { file: 'src/game/Opcodes.ts', group: 'scaffold', source: 'docs/spec/opcodes.md' },
  { file: 'src/net/PacketReader.ts', group: 'scaffold', source: 'docs/spec/listings.md' },
  { file: 'src/net/PacketWriter.ts', group: 'scaffold', source: 'docs/spec/listings.md' },
  { file: 'src/debug/DebugTools.ts', group: 'scaffold', source: 'docs/spec/listings.md' },
  { file: 'src/crypto/Blowfish.ts', group: 'crypto', source: 'docs/spec/listings.md' },
  { file: 'src/crypto/NewCrypt.ts', group: 'crypto', source: 'docs/spec/listings.md' },
  { file: 'src/crypto/ScrambledRsaKey.ts', group: 'crypto', source: 'docs/spec/listings.md' },
  { file: 'src/crypto/RsaCrypt.ts', group: 'crypto', source: 'docs/spec/listings.md' },
  { file: 'src/crypto/LoginCrypt.ts', group: 'crypto', source: 'docs/spec/listings.md' },
  { file: 'src/crypto/GameCrypt.ts', group: 'crypto', source: 'docs/spec/listings.md' },
  { file: 'src/crypto/selfTests.ts', group: 'crypto', source: 'docs/spec/listings.md' },
  { file: 'src/selftest.ts', group: 'crypto', source: 'docs/spec/listings.md' },
  { file: 'src/net/Connection.ts', group: 'network', source: 'docs/spec/listings.md' },
];

const BY_FILE = new Map(LISTINGS.map((entry) => [entry.file, entry]));

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function normalizeLineEndings(text) {
  return text.replace(/\r\n/g, '\n');
}

function listingContent(lines) {
  return lines.join('\n') + '\n';
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function headingPattern(file) {
  return new RegExp('^### `' + escapeRegExp(file) + '`');
}

function parseSourceText(text, sourcePath, wanted) {
  const lines = normalizeLineEndings(text).split('\n');
  const found = new Map();
  for (let i = 0; i < lines.length; i += 1) {
    const match = /^### `([^`]+)`/.exec(lines[i]);
    if (!match) continue;
    const file = match[1];
    if (!wanted.has(file)) continue;

    let open = -1;
    for (let j = i + 1; j < lines.length; j += 1) {
      if (/^```/.test(lines[j])) {
        open = j;
        break;
      }
    }
    if (open === -1) {
      throw new Error(`${sourcePath}: listing ${file} has no opening fence`);
    }

    let close = -1;
    for (let j = open + 1; j < lines.length; j += 1) {
      if (/^```\s*$/.test(lines[j])) {
        close = j;
        break;
      }
    }
    if (close === -1) {
      throw new Error(`${sourcePath}: listing ${file} has no closing fence`);
    }
    if (found.has(file)) {
      throw new Error(`${sourcePath}: duplicate listing ${file}`);
    }
    const content = listingContent(lines.slice(open + 1, close));
    found.set(file, { file, source: sourcePath, content, sha256: sha256(content) });
    i = close;
  }
  return found;
}

function readText(file) {
  return fs.readFileSync(file, 'utf8');
}

function resolveSourceRoot(arg) {
  const absolute = path.resolve(arg);
  if (!fs.existsSync(absolute)) throw new Error(`path not found: ${absolute}`);
  return absolute;
}

function sourceFiles(root) {
  const stat = fs.statSync(root);
  if (stat.isFile()) {
    return [{ path: root, rel: path.basename(root), wanted: new Set(LISTINGS.map((entry) => entry.file)) }];
  }
  const bySource = new Map();
  for (const entry of LISTINGS) {
    if (!bySource.has(entry.source)) bySource.set(entry.source, new Set());
    bySource.get(entry.source).add(entry.file);
  }
  return [...bySource.entries()].map(([rel, wanted]) => ({
    path: path.join(root, rel),
    rel,
    wanted,
  }));
}

function loadAll(root) {
  const found = new Map();
  for (const source of sourceFiles(root)) {
    if (!fs.existsSync(source.path)) {
      throw new Error(`listing source not found: ${source.path}`);
    }
    const parsed = parseSourceText(readText(source.path), source.rel, source.wanted);
    for (const [file, listing] of parsed) {
      if (found.has(file)) throw new Error(`duplicate listing across sources: ${file}`);
      found.set(file, listing);
    }
  }
  for (const entry of LISTINGS) {
    if (!found.has(entry.file)) throw new Error(`missing listing ${entry.file}`);
  }
  return found;
}

function loadManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    throw new Error(`manifest not found: ${MANIFEST_PATH}`);
  }
  return JSON.parse(readText(MANIFEST_PATH));
}

function writeManifest(root, outPath) {
  const found = loadAll(root);
  const entries = LISTINGS.map((entry) => ({
    file: entry.file,
    group: entry.group,
    source: entry.source,
    sha256: found.get(entry.file).sha256,
  }));
  const manifest = {
    schema: 1,
    planRevision: PLAN_REVISION,
    listingCount: entries.length,
    listings: entries,
  };
  const target = outPath ? path.resolve(outPath) : MANIFEST_PATH;
  fs.writeFileSync(target, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return manifest;
}

function verify(root) {
  const manifest = loadManifest();
  if (String(manifest.planRevision) !== PLAN_REVISION) {
    throw new Error(
      `manifest plan revision must be ${PLAN_REVISION}, got ${manifest.planRevision}`,
    );
  }
  if (!Array.isArray(manifest.listings) || manifest.listings.length !== LISTINGS.length) {
    throw new Error(`manifest must contain exactly ${LISTINGS.length} listings`);
  }
  const found = loadAll(root);
  const expected = new Map(manifest.listings.map((entry) => [entry.file, entry]));
  const problems = [];
  for (const entry of LISTINGS) {
    const actual = found.get(entry.file);
    const recorded = expected.get(entry.file);
    if (!recorded) {
      problems.push(`${entry.file}: missing from manifest`);
    } else if (recorded.sha256 !== actual.sha256) {
      problems.push(`${entry.file}: sha256 mismatch (manifest ${recorded.sha256.slice(0, 12)}, actual ${actual.sha256.slice(0, 12)})`);
    }
  }
  if (problems.length) {
    throw new Error(`listing verification failed:\n${problems.join('\n')}`);
  }
  return found;
}

function safeJoin(root, relative) {
  const normalized = relative.replace(/\\/g, '/');
  if (path.isAbsolute(normalized) || /^[a-zA-Z]:/.test(normalized)) {
    throw new Error(`absolute paths are not allowed: ${relative}`);
  }
  const segments = normalized.split('/');
  if (segments.includes('..') || segments.includes('')) {
    throw new Error(`path escapes the run directory: ${relative}`);
  }
  const rootReal = fs.realpathSync(root);
  let current = rootReal;
  for (let i = 0; i < segments.length - 1; i += 1) {
    current = path.join(current, segments[i]);
    if (fs.existsSync(current)) {
      const stat = fs.lstatSync(current);
      if (stat.isSymbolicLink()) {
        throw new Error(`symlink is not allowed in the output path: ${relative}`);
      }
      if (!stat.isDirectory()) {
        throw new Error(`not a directory: ${current}`);
      }
    }
  }
  const target = path.resolve(rootReal, normalized);
  if (target !== rootReal && !target.startsWith(rootReal + path.sep)) {
    throw new Error(`path escapes the run directory: ${relative}`);
  }
  if (fs.existsSync(target) && fs.lstatSync(target).isSymbolicLink()) {
    throw new Error(`symlink is not allowed at the output path: ${relative}`);
  }
  return target;
}

function ensureParent(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
}

function selectedListings(group) {
  if (group === 'all') return LISTINGS;
  if (!GROUPS.includes(group)) throw new Error(`unknown group: ${group}`);
  return LISTINGS.filter((entry) => entry.group === group);
}

function extract(root, runDir, group) {
  const found = loadAll(root);
  const runRoot = path.resolve(runDir);
  fs.mkdirSync(runRoot, { recursive: true });
  let written = 0;
  const selected = selectedListings(group);
  for (const entry of selected) {
    const target = safeJoin(runRoot, entry.file);
    ensureParent(target);
    const listing = found.get(entry.file);
    try {
      const fd = fs.openSync(target, 'wx');
      try {
        fs.writeFileSync(fd, listing.content, 'utf8');
      } finally {
        fs.closeSync(fd);
      }
      written += 1;
    } catch (error) {
      if (error && error.code === 'EEXIST') {
        throw new Error(`refusing to overwrite existing file: ${entry.file}`);
      }
      throw error;
    }
  }
  console.log(`extracted ${written}/${selected.length} listings (${group})`);
  return written;
}

function compare(root, runDir, group) {
  const found = loadAll(root);
  const runRoot = path.resolve(runDir);
  const selected = selectedListings(group);
  const mismatches = [];
  for (const entry of selected) {
    const target = safeJoin(runRoot, entry.file);
    if (!fs.existsSync(target)) {
      mismatches.push(`${entry.file}: missing`);
      continue;
    }
    const actual = normalizeLineEndings(readText(target));
    if (actual !== found.get(entry.file).content) {
      mismatches.push(`${entry.file}: content mismatch`);
    }
  }
  if (mismatches.length) {
    console.error(`listing comparison failed (${mismatches.length}/${selected.length})`);
    for (const problem of mismatches) console.error(`  ${problem}`);
    process.exitCode = 1;
    return false;
  }
  console.log(`listing comparison passed (${selected.length}/${selected.length}, ${group})`);
  return true;
}

function parseArgs(argv) {
  const args = [...argv];
  const command = args.shift();
  let group = 'all';
  let out = '';
  const positional = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--group') {
      group = args[++i];
    } else if (args[i] === '--out') {
      out = args[++i];
    } else {
      positional.push(args[i]);
    }
  }
  return { command, group, out, positional };
}

function selftest(root) {
  const found = loadAll(root);
  if (found.size !== LISTINGS.length) throw new Error('selftest: not all listings parsed');

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'l2-listings-'));
  try {
    const run = path.join(temp, 'run');
    fs.mkdirSync(run, { recursive: true });

    // 1. Extract and compare.
    for (const entry of LISTINGS) {
      const target = safeJoin(run, entry.file);
      ensureParent(target);
      fs.writeFileSync(target, found.get(entry.file).content, 'utf8');
    }
    for (const entry of LISTINGS) {
      const actual = normalizeLineEndings(readText(safeJoin(run, entry.file)));
      if (actual !== found.get(entry.file).content) {
        throw new Error(`selftest: extracted content mismatch for ${entry.file}`);
      }
    }

    // 2. Mutating a file must fail comparison.
    const victim = safeJoin(run, LISTINGS[0].file);
    fs.appendFileSync(victim, '// tampered\n', 'utf8');
    let failed = false;
    const originalError = console.error;
    const originalExitCode = process.exitCode;
    console.error = () => {};
    try {
      compare(root, run, 'all');
      failed = process.exitCode === 1;
    } finally {
      console.error = originalError;
      process.exitCode = originalExitCode;
    }
    if (!failed) throw new Error('selftest: tampered file did not fail comparison');
    fs.writeFileSync(victim, found.get(LISTINGS[0].file).content, 'utf8');

    // 3. CRLF must compare equal.
    const crlfFile = safeJoin(run, LISTINGS[1].file);
    fs.writeFileSync(crlfFile, found.get(LISTINGS[1].file).content.replace(/\n/g, '\r\n'), 'utf8');
    const originalLog = console.log;
    console.log = () => {};
    try {
      const ok = compare(root, run, 'all');
      if (!ok) throw new Error('selftest: CRLF normalization failed');
    } finally {
      console.log = originalLog;
    }

    // 4. Existing files must not be overwritten.
    let overwriteFailed = false;
    const originalOut = console.log;
    console.log = () => {};
    try {
      extract(root, run, 'all');
    } catch (error) {
      overwriteFailed = /refusing to overwrite/.test(String(error && error.message));
    } finally {
      console.log = originalOut;
    }
    if (!overwriteFailed) throw new Error('selftest: overwrite was not refused');

    // 5. Path escape must be refused.
    let escapeFailed = false;
    try {
      safeJoin(run, '../escape.ts');
    } catch {
      escapeFailed = true;
    }
    if (!escapeFailed) throw new Error('selftest: path escape was not refused');

    // 6. Duplicate heading must fail parsing.
    const duplicate = '### `package.json`\n```json\n{}\n```\n### `package.json`\n```json\n{}\n```\n';
    let duplicateFailed = false;
    try {
      parseSourceText(duplicate, 'synthetic', new Set(['package.json']));
    } catch {
      duplicateFailed = true;
    }
    if (!duplicateFailed) throw new Error('selftest: duplicate heading was not refused');

    // 7. A partial source must not be mistaken for the complete set.
    const partialText = '### `package.json`\n```json\n{}\n```\n';
    const partial = parseSourceText(partialText, 'synthetic', new Set(['package.json']));
    if (partial.size !== 1 || partial.size === LISTINGS.length) {
      throw new Error('selftest: partial listing set was not detected');
    }

    console.log(`listings selftest: PASS (${LISTINGS.length} listings)`);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

function main() {
  const { command, group, out, positional } = parseArgs(process.argv.slice(2));
  if (!command) {
    console.error('usage: listings.cjs verify|extract|compare|list|manifest|selftest <repo-or-plan> [run-dir] [--group all|scaffold|crypto|network] [--out manifest.json]');
    process.exitCode = 2;
    return;
  }
  const root = resolveSourceRoot(positional[0] || '.');
  switch (command) {
    case 'verify':
      verify(root);
      console.log(`listings verify: PASS (${LISTINGS.length}/${LISTINGS.length})`);
      break;
    case 'extract':
      if (!positional[1]) throw new Error('extract requires a run directory');
      extract(root, positional[1], group);
      break;
    case 'compare':
      if (!positional[1]) throw new Error('compare requires a run directory');
      compare(root, positional[1], group);
      break;
    case 'list': {
      for (const entry of selectedListings(group)) {
        console.log(`${entry.group}\t${entry.file}\t${entry.source}`);
      }
      break;
    }
    case 'manifest': {
      const manifest = writeManifest(root, out);
      console.log(`manifest written: ${manifest.listingCount} listings`);
      break;
    }
    case 'selftest':
      selftest(root);
      break;
    default:
      throw new Error(`unknown command: ${command}`);
  }
}

try {
  main();
} catch (error) {
  console.error(`listings: ${error && error.message ? error.message : error}`);
  process.exitCode = 1;
}

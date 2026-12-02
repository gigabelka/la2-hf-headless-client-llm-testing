#!/usr/bin/env node
'use strict';

// Optional cache warmer. Extracts the scaffold listings into a temporary
// directory, runs npm install against a repository-local cache, and removes
// the temporary directory. It never reads or copies .env and never touches git.

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const IS_WINDOWS = process.platform === 'win32';

function usage() {
  console.error('usage: node seed-cache.cjs ensure <repo>');
  console.error('       node seed-cache.cjs ensure <plan> <repo>');
}

function directorySize(root) {
  let total = 0;
  const stack = [root];
  while (stack.length > 0) {
    const current = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const target = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(target);
      } else if (entry.isFile()) {
        try {
          total += fs.statSync(target).size;
        } catch {
          // File disappeared while traversing; ignore.
        }
      }
    }
  }
  return total;
}

function removeTemp(directory) {
  try {
    fs.rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  } catch (error) {
    console.error(`warning: could not remove temporary directory ${directory}: ${error.message}`);
  }
}

function quoteCmdArgument(value) {
  const text = String(value);
  if (!/[\s"&|<>^()]/.test(text)) return text;
  return `"${text.replace(/"/g, '""')}"`;
}

function runNpmInstall(npmArgs, cwd) {
  if (IS_WINDOWS) {
    const commandLine = ['npm.cmd', ...npmArgs.map(quoteCmdArgument)].join(' ');
    return spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', commandLine], {
      cwd,
      stdio: 'inherit',
      env: process.env,
      windowsHide: true,
      windowsVerbatimArguments: true,
      timeout: 600_000,
    });
  }
  return spawnSync('npm', npmArgs, {
    cwd,
    stdio: 'inherit',
    env: process.env,
    windowsHide: true,
    timeout: 600_000,
  });
}

function ensure(planArg, repoArg) {
  const repo = path.resolve(repoArg);
  const plan = planArg === undefined ? repo : planArg;
  const listings = path.join(repo, 'benchmark-tools', 'listings.cjs');
  if (!fs.existsSync(listings)) {
    console.error(`listings.cjs not found: ${listings}`);
    return 1;
  }

  const cacheDir = path.join(repo, '.benchmark-cache', 'npm');
  try {
    fs.mkdirSync(cacheDir, { recursive: true });
  } catch (error) {
    console.error(`cannot create cache directory ${cacheDir}: ${error.message}`);
    return 1;
  }

  let temporary = null;
  try {
    temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'l2-seed-cache-'));
    const extract = spawnSync(
      process.execPath,
      [listings, 'extract', plan, temporary, '--group', 'scaffold'],
      { stdio: 'inherit', windowsHide: true },
    );
    if (extract.error) {
      console.error(`scaffold extraction failed: ${extract.error.message}`);
      return 1;
    }
    if (extract.status !== 0) {
      console.error(`scaffold extraction failed with exit code ${extract.status}`);
      return 1;
    }
    if (!fs.existsSync(path.join(temporary, 'package.json'))) {
      console.error('scaffold extraction did not produce package.json');
      return 1;
    }

    const npmArgs = [
      'install',
      '--cache',
      cacheDir,
      '--no-audit',
      '--no-fund',
      '--ignore-scripts',
    ];
    const install = runNpmInstall(npmArgs, temporary);
    if (install.error) {
      console.error(`npm install failed: ${install.error.message}`);
      return 1;
    }
    if (install.status !== 0) {
      console.error(`npm install failed with exit code ${install.status}`);
      return 1;
    }

    const size = directorySize(cacheDir);
    console.log(`cache: ${cacheDir}`);
    console.log(`size: ${size} bytes`);
    return 0;
  } catch (error) {
    console.error(`seed-cache failed: ${error.message}`);
    return 1;
  } finally {
    if (temporary) removeTemp(temporary);
  }
}

function main(argv) {
  const command = argv[0];
  if (command !== 'ensure' || (argv.length !== 2 && argv.length !== 3)) {
    usage();
    return 2;
  }
  if (argv.length === 2) return ensure(undefined, argv[1]);
  return ensure(argv[1], argv[2]);
}

process.exitCode = main(process.argv.slice(2));

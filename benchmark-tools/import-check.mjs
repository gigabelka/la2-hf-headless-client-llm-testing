#!/usr/bin/env node
// Verify that every relative import/export/import() in dist/**/*.js resolves
// to an existing file. The analysis is AST-only, so comments and strings do
// not produce false positives.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const TOOL_URL = fileURLToPath(import.meta.url);

function usage() {
  console.error('usage: node import-check.mjs <run-dir>');
  console.error('       node import-check.mjs --selftest [--typescript <path>]');
}

function loadTypeScriptFromRunDir(runDir) {
  const requireFromRun = createRequire(path.join(runDir, 'package.json'));
  return requireFromRun('typescript');
}

function loadTypeScriptExplicit(modulePath) {
  const requireFromCwd = createRequire(path.join(process.cwd(), 'package.json'));
  return requireFromCwd(path.resolve(process.cwd(), modulePath));
}

function loadTypeScriptForSelftest(explicitPath) {
  if (explicitPath) {
    return loadTypeScriptExplicit(explicitPath);
  }
  const attempts = [];
  for (const base of [process.cwd(), path.dirname(TOOL_URL)]) {
    try {
      return createRequire(path.join(base, 'package.json'))('typescript');
    } catch (error) {
      attempts.push(error);
    }
  }
  return null;
}

function listJsFiles(root) {
  const files = [];
  const stack = [root];
  while (stack.length > 0) {
    const current = stack.pop();
    const entries = fs.readdirSync(current, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const target = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(target);
      } else if (entry.isFile() && entry.name.endsWith('.js')) {
        files.push(target);
      }
    }
  }
  return files.sort();
}

function specifierText(node) {
  if (!node) return null;
  if (node.kind === undefined) return null;
  return typeof node.text === 'string' ? node.text : null;
}

function collectRelativeSpecifiers(ts, sourceFile) {
  const found = [];

  function visit(node) {
    if (ts.isImportDeclaration(node)) {
      const value = specifierText(node.moduleSpecifier);
      if (value !== null) found.push({ value, node: node.moduleSpecifier });
    } else if (ts.isExportDeclaration(node)) {
      const value = specifierText(node.moduleSpecifier);
      if (value !== null) found.push({ value, node: node.moduleSpecifier });
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const argument = node.arguments[0];
      if (argument && (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument))) {
        found.push({ value: argument.text, node: argument });
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return found.filter((entry) => entry.value.startsWith('.'));
}

function isFile(value) {
  try {
    return fs.statSync(value).isFile();
  } catch {
    return false;
  }
}

function resolvesToFile(fromFile, specifier) {
  const base = path.resolve(path.dirname(fromFile), specifier);
  const candidates = [base];
  if (!/\.[a-z0-9]+$/i.test(specifier)) {
    candidates.push(`${base}.js`, path.join(base, 'index.js'));
  }
  return candidates.some(isFile);
}

function checkFile(ts, file) {
  const source = fs.readFileSync(file, 'utf8');
  const sourceFile = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  const missing = [];
  for (const entry of collectRelativeSpecifiers(ts, sourceFile)) {
    if (resolvesToFile(file, entry.value)) continue;
    const line = sourceFile.getLineAndCharacterOfPosition(entry.node.getStart(sourceFile)).line + 1;
    missing.push({ file, line, specifier: entry.value });
  }
  return missing;
}

function writeFixture(file, contents) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents, 'utf8');
}

function runSelftest(explicitTypeScript) {
  let ts;
  try {
    ts = loadTypeScriptForSelftest(explicitTypeScript);
  } catch (error) {
    console.error(`import-check selftest: FAIL (cannot load typescript: ${error.message})`);
    return 1;
  }
  if (!ts) {
    console.log('SKIP: typescript not found');
    return 0;
  }

  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'import-check-selftest-'));
  try {
    const dist = path.join(temporary, 'dist');
    writeFixture(path.join(dist, 'dep.js'), 'export const value = 1;\n');
    writeFixture(path.join(dist, 'dep2.js'), 'export const other = 2;\n');
    writeFixture(path.join(dist, 'dyn.js'), 'export default 3;\n');

    const valid = path.join(dist, 'valid.js');
    writeFixture(
      valid,
      [
        'import "./dep.js";',
        'export * from "./dep2.js";',
        'import("./dyn.js");',
        '',
      ].join('\n'),
    );

    const broken = path.join(dist, 'broken.js');
    writeFixture(broken, 'import "./missing.js";\n');

    const decoy = path.join(dist, 'decoy.js');
    writeFixture(
      decoy,
      [
        '// import "./comment-missing.js";',
        '/* export { x } from "./block-comment-missing.js"; */',
        'const text = "import \'./string-missing.js\'";',
        'const template = `import("./template-missing.js")`;',
        'import "./dep.js";',
        '',
      ].join('\n'),
    );

    const validMissing = checkFile(ts, valid);
    const brokenMissing = checkFile(ts, broken);
    const decoyMissing = checkFile(ts, decoy);

    const failures = [];
    if (validMissing.length !== 0) failures.push('valid import was reported missing');
    if (brokenMissing.length !== 1 || brokenMissing[0].specifier !== './missing.js') {
      failures.push('broken relative import was not reported exactly once');
    }
    if (decoyMissing.length !== 0) failures.push('comment/string decoy was reported missing');

    if (failures.length > 0) {
      for (const failure of failures) console.error(`import-check selftest: ${failure}`);
      return 1;
    }
    console.log('import-check selftest: PASS');
    return 0;
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
}

function runCheck(runDir) {
  let ts;
  try {
    ts = loadTypeScriptFromRunDir(runDir);
  } catch (error) {
    console.error(`typescript not found for ${runDir}: ${error.message}`);
    return 1;
  }

  const dist = path.join(runDir, 'dist');
  if (!fs.existsSync(dist) || !fs.statSync(dist).isDirectory()) {
    console.error(`dist directory not found: ${dist}`);
    return 1;
  }

  const files = listJsFiles(dist);
  const missing = [];
  for (const file of files) {
    try {
      missing.push(...checkFile(ts, file));
    } catch (error) {
      console.error(`${file}: parse error: ${error.message}`);
      return 1;
    }
  }

  for (const item of missing) {
    const shown = path.relative(process.cwd(), item.file) || item.file;
    console.error(`${shown}:${item.line}: ${item.specifier} -> missing`);
  }
  if (missing.length > 0) return 1;

  console.log(`import-check: PASS (${files.length} files)`);
  return 0;
}

function main(argv) {
  if (argv[0] === '--selftest') {
    let typeScriptPath = null;
    for (let i = 1; i < argv.length; i += 1) {
      if (argv[i] === '--typescript') {
        typeScriptPath = argv[++i];
        if (!typeScriptPath) {
          console.error('--typescript requires a path');
          return 2;
        }
      } else {
        console.error(`unknown argument: ${argv[i]}`);
        usage();
        return 2;
      }
    }
    return runSelftest(typeScriptPath);
  }

  if (argv.length !== 1 || argv[0].startsWith('--')) {
    usage();
    return 2;
  }
  return runCheck(path.resolve(argv[0]));
}

process.exitCode = main(process.argv.slice(2));

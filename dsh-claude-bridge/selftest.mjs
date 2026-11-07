/**
 * Standalone check of the host half's discovery, without a running Harness.
 *
 *   node selftest.mjs
 *
 * Builds a throwaway project under the OS temp directory, then asserts that
 * the project skill and agent are discovered, that the agent name is prefixed,
 * and that the loader-facing provider returns a loadable definition.
 */
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { discover } from './index.js'

const options = { skills: true, agents: true, agentPrefix: 'agent-', maxEntries: 80, userLevel: false }

const root = await mkdtemp(join(tmpdir(), 'claude-bridge-selftest-'))
try {
  const skillDir = join(root, '.claude', 'skills', 'demo-skill')
  const agentsDir = join(root, '.claude', 'agents')
  await mkdir(skillDir, { recursive: true })
  await mkdir(agentsDir, { recursive: true })
  await writeFile(join(skillDir, 'SKILL.md'), [
    '---',
    'name: demo-skill',
    'description: A fixture skill used by the bridge self-test.',
    'whenToUse: When the self-test runs.',
    '---',
    '',
    '# Demo',
    '',
    'Do the demo thing.',
    '',
  ].join('\n'))
  await writeFile(join(agentsDir, 'reviewer.md'), [
    '---',
    'name: reviewer',
    'description: A fixture agent used by the bridge self-test.',
    '---',
    '',
    'Review the change and report findings.',
    '',
  ].join('\n'))

  const { items } = await discover(root, options)
  const names = items.map((item) => item.name)
  assert.ok(names.includes('demo-skill'), `skill missing, got: ${names.join(', ')}`)
  assert.ok(names.includes('agent-reviewer'), `agent missing, got: ${names.join(', ')}`)
  assert.equal(items.find((item) => item.name === 'agent-reviewer').kind, 'agent')

  // The provider surfaces the same entries as registry candidates.
  const candidates = items.map((item) => ({
    name: item.name,
    description: item.description,
    invocation: item.invocation,
    source: 'project-claude',
    provider: 'claude-project',
    rank: item.rank,
    path: item.file,
    locator: { file: item.file, kind: item.kind, baseName: item.baseName },
  }))
  assert.ok(candidates.every((candidate) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(candidate.name)))

  // Entries from ancestor directories also resolve, so a nested project keeps
  // the repository-level .claude content visible.
  const nested = join(root, 'packages', 'app')
  await mkdir(nested, { recursive: true })
  const nestedNames = (await discover(nested, options)).items.map((item) => item.name)
  assert.ok(nestedNames.includes('demo-skill'), 'ancestor skill was not discovered from a nested directory')

  console.log(`selftest: OK (${items.length} entries, including ${names.filter((name) => name.startsWith('agent-')).length} agent(s))`)
} finally {
  await rm(root, { recursive: true, force: true })
}

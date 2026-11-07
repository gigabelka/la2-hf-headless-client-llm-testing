/**
 * Client-half smoke test for the sidebar page.
 *
 *   node test/client-sim.mjs
 *
 * Loads `../client.js` the way the Web module loader does, mounts it against a
 * stand-in Client context with a minimal React, and renders the page from the
 * snapshot the Host injects. This catches the classes of mistake that a type
 * checker would catch in a compiled plugin: a missing registration, a wrong
 * slot name, or a render path that throws on absent data.
 */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const source = await readFile(join(here, '..', 'client.js'), 'utf8')

/** Collect text out of a stand-in React tree. */
function textOf(node, out = []) {
  if (node === null || node === undefined || node === false) return out
  if (typeof node === 'string' || typeof node === 'number') {
    out.push(String(node))
    return out
  }
  if (Array.isArray(node)) {
    for (const child of node) textOf(child, out)
    return out
  }
  if (typeof node === 'object' && node.props) {
    textOf(node.props.children, out)
  }
  return out
}

const snapshot = {
  version: 1,
  statusFile: 'C:\\Temp\\dsh-mcp-bridge\\abc.json',
  snapshot: {
    version: 1,
    plugin: { name: '@local/dsh-mcp-bridge', version: '1.0.0' },
    generatedAt: Date.now(),
    projectDirs: ['C:\\proj'],
    files: [{ path: 'C:\\proj\\.mcp.json', exists: true }],
    servers: [{
      name: 'context7',
      transport: 'stdio',
      source: 'C:\\proj\\.mcp.json',
      disabled: false,
      status: 'ready',
      toolCount: 2,
      tools: [
        { name: 'mcp__context7__resolve-library-id', raw: 'resolve-library-id', description: 'Resolve a library' },
        { name: 'mcp__context7__query-docs', raw: 'query-docs', description: 'Query docs' },
      ],
      attempts: 0,
      connectedAt: Date.now(),
      serverInfo: { name: 'Context7', version: '4.5.0' },
    }, {
      name: 'broken',
      transport: 'http',
      source: 'C:\\proj\\.mcp.json',
      disabled: false,
      status: 'error',
      toolCount: 0,
      tools: [],
      error: 'HTTP 401 from the server',
      attempts: 2,
    }],
    warnings: ['server "context7" declares env vars; values stay hidden'],
    totals: { servers: 2, ready: 1, tools: 2 },
  },
}

/** Minimal React the panel needs. */
function createReact() {
  return {
    createElement: (type, props, ...children) => ({ type, props: { ...(props ?? {}), children } }),
    useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
    useEffect: () => {},
    useMemo: (factory) => factory(),
  }
}

let module
globalThis.window = {
  __ModuleLoader__: {
    load(definition) {
      module = definition
    },
  },
}
globalThis.__DSH_MCP_BRIDGE__ = snapshot
// eslint-disable-next-line no-new-func
await import(`data:text/javascript,${encodeURIComponent(source)}`)
assert.ok(module !== undefined, 'the module registers itself with the loader')

const Factory = module.factory
const registrations = []
const ctx = {
  effect: (callback) => {
    const dispose = callback()
    return typeof dispose === 'function' ? dispose : () => {}
  },
  locale: {
    register: () => () => {},
    bind: () => (key) => key,
  },
  slots: {
    inject: (_slot, callback) => {
      callback()
      return () => {}
    },
    register: (options, component) => {
      registrations.push({ options, component })
      return () => {}
    },
  },
  remote: {},
  get: () => undefined,
}

const plugin = Factory((name) => {
  if (name === 'react') return createReact()
  throw new Error(`unexpected import: ${name}`)
})
assert.deepEqual(plugin.inject, ['slots', 'locale', 'remote'])
plugin.apply(ctx)

assert.equal(registrations.length, 2, 'one sidebar entry and one main page')
const sidebar = registrations.find((entry) => entry.options.name === 'sidebar.panellist')
const main = registrations.find((entry) => entry.options.name === 'main')
assert.ok(sidebar !== undefined, 'the sidebar entry is registered')
assert.equal(sidebar.options.id, 'mcp-bridge')
assert.equal(sidebar.options.order, 30)
assert.equal(typeof sidebar.options.label, 'function')
assert.equal(sidebar.options.label(), 'panel')
assert.ok(main !== undefined, 'the main page is registered')
assert.equal(main.options.key, 'mcp-bridge')

const sessions = {
  ids: ['s1'],
  byId: { s1: { id: 's1', cwd: 'C:\\proj', retainedBy: { mainView: 1 } } },
}
const tree = main.component({ t: (key) => key, useSessions: (select) => select(sessions) })
const text = textOf(tree).join(' | ')
assert.ok(text.includes('context7'), 'the connected server is listed')
assert.ok(text.includes('broken'), 'the failed server is listed')
assert.ok(text.includes('HTTP 401 from the server'), 'the failure text is shown')
assert.ok(text.includes('C:\\proj'), 'the configured project is shown')
assert.ok(!text.includes('undefined'), 'no value renders as undefined')

// A page load without the injected snapshot and without a session must still render.
delete globalThis.__DSH_MCP_BRIDGE__
const empty = main.component({ t: (key) => key, useSessions: () => undefined })
const emptyText = textOf(empty).join(' | ')
assert.ok(emptyText.includes('noBridge') || emptyText.includes('noServers'), 'an empty page explains itself')

console.log('client-sim: OK (sidebar entry and page render from the injected snapshot)')

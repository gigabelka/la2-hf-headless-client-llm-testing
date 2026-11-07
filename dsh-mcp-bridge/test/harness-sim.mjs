/**
 * Host-glue smoke test with a stand-in Cordis context.
 *
 *   node test/harness-sim.mjs
 *
 * Mounts the real `apply()` from `../index.js` against a fake context, points
 * it at a throwaway project whose `.mcp.json` declares a Streamable HTTP server
 * served by this script, and checks end to end that:
 *
 * - the project file is discovered and connected;
 * - tools reach `ctx.tools.register` under `mcp__<server>__<tool>`;
 * - a registered tool executes against the server;
 * - the status file is written and the `webserver/index-inject` payload carries
 *   it into the page as `window.__DSH_MCP_BRIDGE__`;
 * - disposing the plugin removes the tools and closes the server.
 */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { apply } from '../index.js'

const server = createServer(async (request, response) => {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  const message = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if (message.id === undefined) {
    response.statusCode = 202
    response.end()
    return
  }
  response.setHeader('content-type', 'application/json')
  const result = message.method === 'initialize'
    ? { protocolVersion: '2025-06-18', serverInfo: { name: 'fixture', version: '1.0.0' }, capabilities: { tools: {} } }
    : message.method === 'tools/list'
      ? {
        tools: [{
          name: 'ping',
          description: 'Answer with pong.',
          inputSchema: { type: 'object', properties: { note: { type: 'string' } } },
        }],
      }
      : { content: [{ type: 'text', text: 'pong' }] }
  response.end(JSON.stringify({ jsonrpc: '2.0', id: message.id, result }))
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const port = server.address().port

const project = await mkdtemp(join(tmpdir(), 'mcp-bridge-harness-'))
await writeFile(join(project, '.mcp.json'), JSON.stringify({
  mcpServers: {
    fixture: { type: 'http', url: `http://127.0.0.1:${port}/mcp` },
  },
}))

const tools = new Map()
const listeners = new Map()
const disposers = []

const ctx = {
  tools: {
    register(definition) {
      tools.set(definition.name, definition)
      return () => tools.delete(definition.name)
    },
  },
  get(name) {
    if (name === 'tools') return ctx.tools
    if (name === 'workingDirectory') return { defaultDirectory: project }
    return undefined
  },
  effect(callback) {
    const dispose = callback()
    if (typeof dispose === 'function') disposers.push(dispose)
    return dispose
  },
  on(name, listener) {
    const list = listeners.get(name) ?? []
    list.push(listener)
    listeners.set(name, list)
    return () => {}
  },
}

try {
  apply(ctx, { projects: [project], watch: false, reconnect: false })

  const deadline = Date.now() + 15000
  while (tools.size === 0 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  assert.equal(tools.size, 1, 'one tool reaches the registry')
  const definition = tools.get('mcp__fixture__ping')
  assert.ok(definition !== undefined, `unexpected tool names: ${[...tools.keys()].join(', ')}`)
  assert.equal(definition.parameters.type, 'object')
  assert.ok(definition.parameters.properties.note !== undefined)

  const value = await definition.execute({ note: 'hello' }, { signal: new AbortController().signal })
  assert.equal(value, 'pong', 'the registered tool calls the server')

  const table = []
  for (const listener of listeners.get('webserver/index-inject') ?? []) listener(table, {})
  assert.equal(table.length, 1, 'one index injection row')
  assert.equal(table[0].kind, 'script')
  const match = /^window\.__DSH_MCP_BRIDGE__=(.*);$/s.exec(table[0].text)
  assert.ok(match !== null, 'the injected script assigns the bridge global')
  const payload = JSON.parse(match[1])
  assert.equal(payload.snapshot.servers[0].name, 'fixture')
  assert.equal(payload.snapshot.servers[0].status, 'ready')
  assert.equal(payload.snapshot.totals.tools, 1)

  const statusDeadline = Date.now() + 5000
  let status
  for (;;) {
    try {
      status = JSON.parse(await readFile(payload.statusFile, 'utf8'))
      break
    } catch (error) {
      if (Date.now() > statusDeadline) throw error
      await new Promise((resolve) => setTimeout(resolve, 60))
    }
  }
  assert.equal(status.totals.ready, 1)
  assert.equal(status.files[0].exists, true)
  assert.equal(status.servers[0].tools[0].name, 'mcp__fixture__ping')

  console.log(`harness: OK (status file ${payload.statusFile})`)
} finally {
  for (const dispose of disposers) dispose()
  await new Promise((resolve) => server.close(resolve))
  await rm(project, { recursive: true, force: true })
}

assert.equal(tools.size, 0, 'disposing the plugin unregisters its tools')
console.log('harness-sim: OK')

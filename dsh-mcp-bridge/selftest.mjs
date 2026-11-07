/**
 * Standalone check of the bridge's wire client, without a running Harness.
 *
 *   node selftest.mjs
 *
 * Covers `.mcp.json` parsing and variable expansion, tool naming and schema
 * sanitizing, a real stdio round trip against `test/fake-mcp-server.mjs`, and a
 * Streamable HTTP round trip against a throwaway local server (JSON replies for
 * the handshake, an SSE reply for the tool call).
 */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  buildToolName,
  callTool,
  createTransport,
  listTools,
  parseMcpJson,
  resultToText,
  sanitizeInputSchema,
} from './mcp-client.js'

const here = dirname(fileURLToPath(import.meta.url))
const fixture = join(here, 'test', 'fake-mcp-server.mjs')

// 1. .mcp.json parsing, variable expansion, unsupported transports.
const document = JSON.stringify({
  mcpServers: {
    alpha: { type: 'stdio', command: 'npx', args: ['-y', 'pkg', '${TOKEN}'], env: { TOKEN: '${TOKEN}' } },
    beta: { type: 'http', url: 'http://127.0.0.1:1/mcp', headers: { Authorization: 'Bearer ${TOKEN}' } },
    gamma: { type: 'sse', url: 'http://127.0.0.1:2/sse' },
    delta: { command: '' },
  },
})
const parsed = parseMcpJson(document, { env: { TOKEN: 'abc123' }, source: 'fixture.mcp.json' })
assert.equal(parsed.servers.length, 2, 'only the two usable servers are kept')
assert.equal(parsed.servers[0].args[2], 'abc123', 'arguments expand ${VAR}')
assert.equal(parsed.servers[0].env.TOKEN, 'abc123', 'env values expand ${VAR}')
assert.equal(parsed.servers[1].headers.Authorization, 'Bearer abc123', 'headers expand ${VAR}')
assert.ok(parsed.warnings.some((warning) => warning.includes('gamma')), 'legacy SSE is reported')
assert.ok(parsed.warnings.some((warning) => warning.includes('delta')), 'a server without a command is reported')

// 2. Model-facing names and schema projection.
assert.equal(buildToolName('context7', 'resolve-library-id'), 'mcp__context7__resolve-library-id')
assert.ok(buildToolName('server', 'x'.repeat(200)).length <= 64, 'long names stay inside the contract')
assert.notEqual(buildToolName('server', 'x'.repeat(200)), buildToolName('server', `${'x'.repeat(199)}y`), 'long names stay distinct')
const schema = sanitizeInputSchema({
  type: 'object',
  properties: { q: { type: 'string', description: 'Query' }, n: { type: 'integer', enum: [1, 2] } },
  required: ['q', 'missing'],
})
assert.deepEqual(schema.required, ['q'], 'required keys must exist')
assert.equal(schema.properties.q.type, 'string')
assert.deepEqual(sanitizeInputSchema(undefined).type, 'object')

// 3. stdio round trip. A sandboxed shell may forbid spawning with piped
// stdio; SELFTEST_NO_SPAWN=1 keeps the rest of the suite runnable there.
const stdio = process.env.SELFTEST_NO_SPAWN === '1' ? undefined : createTransport({
  name: 'demo',
  transport: 'stdio',
  command: process.execPath,
  args: [fixture],
  env: {},
  headers: {},
})
if (stdio !== undefined) {
  try {
    const handshake = await stdio.start({ timeoutMs: 20000 })
    assert.equal(handshake.serverInfo.name, 'fake-mcp')
    const tools = await listTools(stdio)
    assert.deepEqual(tools.map((tool) => tool.name), ['echo', 'add'])
    const echo = await callTool(stdio, 'echo', { message: 'hi' }, { timeoutMs: 10000 })
    assert.equal(resultToText(echo), 'echo: hi')
    const failure = await callTool(stdio, 'missing', {}, { timeoutMs: 10000 })
    assert.equal(failure.isError, true)
    console.log(`stdio: OK (${tools.length} tools)`)
  } finally {
    stdio.close()
  }
} else {
  console.log('stdio: skipped (SELFTEST_NO_SPAWN=1)')
}

// 4. Streamable HTTP round trip, including one SSE reply.
const server = createServer(async (request, response) => {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  const message = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  response.setHeader('mcp-session-id', 'selftest-session')
  if (message.id === undefined) {
    response.statusCode = 202
    response.end()
    return
  }
  const result = message.method === 'initialize'
    ? { protocolVersion: '2025-06-18', serverInfo: { name: 'fake-http', version: '1.0.0' }, capabilities: { tools: {} } }
    : message.method === 'tools/list'
      ? { tools: [{ name: 'ping', description: 'Ping.', inputSchema: { type: 'object', properties: {} } }] }
      : { content: [{ type: 'text', text: 'pong' }] }
  const payload = JSON.stringify({ jsonrpc: '2.0', id: message.id, result })
  if (message.method === 'tools/call') {
    response.setHeader('content-type', 'text/event-stream')
    response.end(`event: message\ndata: ${payload}\n\n`)
    return
  }
  response.setHeader('content-type', 'application/json')
  response.end(payload)
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const port = server.address().port
const http = createTransport({
  name: 'remote',
  transport: 'http',
  url: `http://127.0.0.1:${port}/mcp`,
  headers: {},
  env: {},
})
try {
  const handshake = await http.start({ timeoutMs: 10000 })
  assert.equal(handshake.serverInfo.name, 'fake-http')
  const tools = await listTools(http)
  assert.equal(tools.length, 1)
  const pong = await callTool(http, 'ping', {}, { timeoutMs: 10000 })
  assert.equal(resultToText(pong), 'pong')
  assert.equal(http.sessionId, 'selftest-session', 'the session header is remembered')
  console.log('http: OK (JSON handshake, SSE tool result)')
} finally {
  http.close()
  await new Promise((resolve) => server.close(resolve))
}

console.log('selftest: OK')

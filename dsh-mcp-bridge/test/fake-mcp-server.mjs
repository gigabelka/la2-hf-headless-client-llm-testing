/**
 * Minimal stdio MCP server used by `../selftest.mjs`.
 *
 * It speaks just enough of the protocol for the bridge: `initialize`,
 * `tools/list`, `tools/call`, and the `notifications/initialized` notification.
 */
import { createInterface } from 'node:readline'

const tools = [
  {
    name: 'echo',
    description: 'Echo a message back.',
    inputSchema: {
      type: 'object',
      properties: { message: { type: 'string', description: 'Text to echo' } },
      required: ['message'],
    },
  },
  {
    name: 'add',
    description: 'Add two numbers.',
    inputSchema: {
      type: 'object',
      properties: { a: { type: 'number' }, b: { type: 'number' } },
      required: ['a', 'b'],
    },
  },
]

/**
 * Write one JSON-RPC reply.
 *
 * @param {number} id - request id.
 * @param {unknown} result - reply result.
 * @returns {void}
 */
function reply(id, result) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result })}\n`)
}

/**
 * Write one JSON-RPC error.
 *
 * @param {number} id - request id.
 * @param {number} code - error code.
 * @param {string} message - error message.
 * @returns {void}
 */
function replyError(id, code, message) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } })}\n`)
}

const lines = createInterface({ input: process.stdin })
lines.on('line', (line) => {
  const text = line.trim()
  if (text.length === 0) return
  let message
  try {
    message = JSON.parse(text)
  } catch {
    return
  }
  if (message === null || typeof message !== 'object' || typeof message.method !== 'string') return
  if (message.id === undefined) return
  if (message.method === 'initialize') {
    reply(message.id, {
      protocolVersion: '2025-06-18',
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'fake-mcp', version: '1.0.0' },
      instructions: 'Fixture server for the MCP bridge self-test.',
    })
    return
  }
  if (message.method === 'ping') {
    reply(message.id, {})
    return
  }
  if (message.method === 'tools/list') {
    reply(message.id, { tools })
    return
  }
  if (message.method === 'tools/call') {
    const params = message.params ?? {}
    const args = params.arguments ?? {}
    if (params.name === 'echo') {
      reply(message.id, { content: [{ type: 'text', text: `echo: ${args.message ?? ''}` }] })
      return
    }
    if (params.name === 'add') {
      reply(message.id, { content: [{ type: 'text', text: String(Number(args.a ?? 0) + Number(args.b ?? 0)) }] })
      return
    }
    reply(message.id, { content: [{ type: 'text', text: 'unknown tool' }], isError: true })
    return
  }
  replyError(message.id, -32601, `unknown method ${message.method}`)
})
process.on('SIGTERM', () => process.exit(0))

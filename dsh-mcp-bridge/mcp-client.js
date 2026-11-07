/**
 * MCP wire client used by the MCP Project Bridge host half.
 *
 * This module is deliberately free of Harness imports: it parses a `.mcp.json`
 * document, opens one MCP transport per server, and speaks JSON-RPC over that
 * transport. Everything model-facing (tool registration, status, the sidebar
 * panel) lives in `index.js`, so this file can be exercised by `selftest.mjs`
 * without a running Harness.
 *
 * Transports:
 *
 * - `stdio` — spawn the configured command and exchange newline-delimited
 *   JSON-RPC messages over the child's stdin/stdout;
 * - `http` — Streamable HTTP, one POST per JSON-RPC message, answered with
 *   either `application/json` or a `text/event-stream` carrying the reply.
 *
 * @module @local/dsh-mcp-bridge/mcp-client
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'

/** Protocol revision this client advertises first. */
export const PROTOCOL_VERSION = '2025-06-18'
/** Identity sent in `initialize`. */
export const CLIENT_INFO = { name: 'dsh-mcp-bridge', version: '1.0.0' }

/** Bytes of server stderr kept for diagnostics. */
const MAX_STDERR = 4096
/** Upper bound for one buffered stdout line. */
const MAX_LINE = 8 * 1024 * 1024
/** Model-facing tool names stay inside the DeepSeek function-name contract. */
const MAX_TOOL_NAME = 64
/** Recursion guard for sanitizing a remote JSON Schema. */
const MAX_SCHEMA_DEPTH = 8

/**
 * Whether a value is a non-array object.
 *
 * @param {unknown} value - candidate.
 * @returns {value is Record<string, any>} the narrowing result.
 */
function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * Build a rejection that mirrors the caller's abort signal.
 *
 * @param {AbortSignal | undefined} signal - the cancelled signal.
 * @returns {Error} the abort error.
 */
function abortError(signal) {
  const reason = signal?.reason
  if (reason instanceof Error) return reason
  const error = new Error('The MCP request was cancelled')
  error.name = 'AbortError'
  return error
}

/**
 * Expand `${VAR}` and `${VAR:-fallback}` references the way project MCP
 * configuration files expect.
 *
 * @param {unknown} text - raw template value.
 * @param {NodeJS.ProcessEnv} env - environment to read from.
 * @returns {any} the expanded string, or the original non-string value.
 */
export function expandVariables(text, env) {
  if (typeof text !== 'string') return text
  return text.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-([^}]*))?\}/g, (match, name, fallback) => {
    const value = env[name]
    if (typeof value === 'string' && value.length > 0) return value
    if (typeof fallback === 'string') return fallback
    return ''
  })
}

/**
 * Normalize one server entry from `.mcp.json`.
 *
 * @param {string} name - the key under `mcpServers`.
 * @param {unknown} raw - the entry body.
 * @param {NodeJS.ProcessEnv} env - environment used for `$VAR` expansion.
 * @returns {{entry?: object, warning?: string}} the normalized entry or a warning.
 */
function normalizeServer(name, raw, env) {
  if (!isRecord(raw)) return { warning: `server "${name}" is not an object and was ignored` }
  const type = typeof raw.type === 'string' ? raw.type.toLowerCase() : undefined
  const url = typeof raw.url === 'string' ? expandVariables(raw.url, env) : undefined
  const command = typeof raw.command === 'string' ? expandVariables(raw.command, env) : undefined
  const transport = type === 'stdio' ? 'stdio'
    : type === 'http' || type === 'streamable-http' ? 'http'
      : type === 'sse' || type === 'http+sse' ? 'sse'
        : url !== undefined ? 'http' : 'stdio'

  if (transport === 'sse') {
    return { warning: `server "${name}" uses the legacy SSE transport, which this bridge does not speak; switch it to "type": "http" or stdio` }
  }
  if (transport === 'stdio' && (command === undefined || command.length === 0)) {
    return { warning: `server "${name}" has no command and was ignored` }
  }
  if (transport === 'http' && (url === undefined || url.length === 0)) {
    return { warning: `server "${name}" has no url and was ignored` }
  }

  const args = Array.isArray(raw.args)
    ? raw.args.filter((item) => typeof item === 'string').map((item) => expandVariables(item, env))
    : []
  const envPairs = {}
  if (isRecord(raw.env)) {
    for (const [key, value] of Object.entries(raw.env)) {
      if (value === undefined || value === null) continue
      envPairs[key] = typeof value === 'string' ? expandVariables(value, env) : String(value)
    }
  }
  const headers = {}
  if (isRecord(raw.headers)) {
    for (const [key, value] of Object.entries(raw.headers)) {
      if (typeof value !== 'string') continue
      headers[key] = expandVariables(value, env)
    }
  }

  const timeout = Number.isFinite(raw.toolCallTimeoutMs) && raw.toolCallTimeoutMs > 0
    ? Math.min(Math.max(raw.toolCallTimeoutMs, 1000), 600000)
    : undefined

  return {
    entry: {
      name,
      transport,
      command,
      args,
      env: envPairs,
      cwd: typeof raw.cwd === 'string' ? expandVariables(raw.cwd, env) : undefined,
      url,
      headers,
      toolCallTimeoutMs: timeout,
      disabled: raw.disabled === true || raw.enabled === false,
    },
  }
}

/**
 * Parse one `.mcp.json` document into normalized server entries.
 *
 * @param {string} text - file contents.
 * @param {{source?: string, env?: NodeJS.ProcessEnv}} [options] - parse options.
 * @returns {{servers: object[], warnings: string[]}} entries in document order.
 * @throws {Error} when the document is not a JSON object with `mcpServers`.
 */
export function parseMcpJson(text, options = {}) {
  const env = options.env ?? process.env
  const label = typeof options.source === 'string' ? options.source : '.mcp.json'
  let data
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch (error) {
    throw new Error(`${label} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`)
  }
  if (!isRecord(data)) throw new Error(`${label} must be a JSON object`)
  const table = isRecord(data.mcpServers) ? data.mcpServers
    : isRecord(data.servers) ? data.servers
      : undefined
  if (table === undefined) throw new Error(`${label} has no "mcpServers" object`)

  const servers = []
  const warnings = []
  for (const [name, raw] of Object.entries(table)) {
    if (name.length === 0) continue
    const result = normalizeServer(name, raw, env)
    if (result.warning !== undefined) warnings.push(result.warning)
    if (result.entry !== undefined) servers.push(result.entry)
  }
  return { servers, warnings }
}

/**
 * Stable identity for one entry, used to decide whether a running connection
 * still matches the file.
 *
 * @param {object} entry - normalized entry.
 * @returns {string} the signature.
 */
export function serverSignature(entry) {
  return JSON.stringify({
    transport: entry.transport,
    command: entry.command,
    args: entry.args,
    env: entry.env,
    cwd: entry.cwd,
    url: entry.url,
    headers: entry.headers,
  })
}

/**
 * Reduce one wire segment to the characters a tool name may carry.
 *
 * @param {unknown} value - raw segment.
 * @returns {string} the sanitized segment.
 */
function sanitizeSegment(value) {
  if (typeof value !== 'string') return ''
  return value
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120)
}

/**
 * Build the model-facing name for one MCP tool: `mcp__<server>__<tool>`.
 *
 * @param {string} serverName - namespace chosen by the project file.
 * @param {string} rawName - the server's own tool name.
 * @returns {string} a name inside the function-name contract.
 */
export function buildToolName(serverName, rawName) {
  const prefix = `mcp__${sanitizeSegment(serverName) || 'server'}__`
  const body = sanitizeSegment(rawName) || 'tool'
  const budget = Math.max(MAX_TOOL_NAME - prefix.length, 8)
  if (body.length <= budget) return `${prefix}${body}`.slice(0, MAX_TOOL_NAME)
  const digest = createHash('sha256').update(String(rawName)).digest('hex').slice(0, 8)
  return `${prefix}${body.slice(0, budget - 9)}_${digest}`
}

/**
 * Keep only the JSON Schema keywords the Harness tool registry understands.
 *
 * @param {unknown} schema - remote `inputSchema`.
 * @param {number} [depth] - recursion depth.
 * @returns {object} a sanitized schema node.
 */
function sanitizeNode(schema, depth = 0) {
  if (!isRecord(schema) || depth > MAX_SCHEMA_DEPTH) return { type: 'string' }
  /** @type {Record<string, unknown>} */
  const node = {}
  const type = typeof schema.type === 'string' ? schema.type : undefined
  if (type !== undefined && ['object', 'array', 'string', 'number', 'integer', 'boolean', 'null'].includes(type)) {
    node.type = type
  }
  if (typeof schema.description === 'string' && schema.description.length > 0) {
    node.description = schema.description.slice(0, 1024)
  }
  if (typeof schema.title === 'string' && schema.title.length > 0) {
    node.title = schema.title.slice(0, 256)
  }
  if (Array.isArray(schema.enum) && schema.enum.length > 0) {
    node.enum = schema.enum.filter((item) => item === null || ['string', 'number', 'boolean'].includes(typeof item))
  }
  if (schema.const !== undefined && (schema.const === null || ['string', 'number', 'boolean'].includes(typeof schema.const))) {
    node.const = schema.const
  }
  if (schema.default !== undefined) {
    try {
      JSON.stringify(schema.default)
      node.default = schema.default
    } catch {
      // A default that cannot be serialized is dropped.
    }
  }
  if (Array.isArray(schema.examples) && schema.examples.length > 0) {
    node.examples = schema.examples.slice(0, 4)
  }
  if (Array.isArray(schema.anyOf) || Array.isArray(schema.oneOf)) {
    const variants = (Array.isArray(schema.oneOf) ? schema.oneOf : schema.anyOf)
      .filter((item) => isRecord(item))
      .slice(0, 8)
      .map((item) => sanitizeNode(item, depth + 1))
    if (variants.length > 0) node.oneOf = variants
  }
  if (isRecord(schema.properties)) {
    /** @type {Record<string, unknown>} */
    const properties = {}
    for (const [key, value] of Object.entries(schema.properties)) {
      if (key.length === 0) continue
      properties[key] = sanitizeNode(value, depth + 1)
    }
    node.properties = properties
    node.type = 'object'
    if (Array.isArray(schema.required)) {
      const required = schema.required.filter((key) => typeof key === 'string' && Object.hasOwn(properties, key))
      if (required.length > 0) node.required = required
    }
    node.additionalProperties = schema.additionalProperties !== false
  }
  if (schema.additionalProperties === false) node.additionalProperties = false
  if (schema.items !== undefined) {
    node.items = Array.isArray(schema.items) ? { type: 'string' } : sanitizeNode(schema.items, depth + 1)
    if (node.type === undefined) node.type = 'array'
  }
  if (node.type === 'array' && node.items === undefined) node.items = { type: 'string' }
  if (node.type === undefined && node.oneOf === undefined && node.enum === undefined) node.type = 'string'
  return node
}

/**
 * Project a remote `inputSchema` onto a schema the tool registry can validate.
 *
 * @param {unknown} schema - remote schema, possibly absent or exotic.
 * @returns {object} an object-rooted schema.
 */
export function sanitizeInputSchema(schema) {
  if (!isRecord(schema)) return { type: 'object', properties: {}, additionalProperties: true }
  const node = sanitizeNode(schema)
  if (node.type !== 'object') {
    return { type: 'object', properties: {}, additionalProperties: true, description: node.description }
  }
  if (node.properties === undefined) node.properties = {}
  if (node.additionalProperties === undefined) node.additionalProperties = true
  return node
}

/**
 * Quote one Windows command-line argument for `cmd.exe`.
 *
 * @param {string} value - the argument.
 * @returns {string} the quoted argument.
 */
function quoteWindows(value) {
  if (value.length === 0) return '""'
  if (!/[\s"&|<>^()]/.test(value)) return value
  return `"${value.replace(/"/g, '\\"')}"`
}

/**
 * JSON-RPC over a child process's stdio.
 */
export class StdioTransport {
  /**
   * @param {object} entry - normalized server entry.
   */
  constructor(entry) {
    this.kind = 'stdio'
    this.entry = entry
    this.pending = new Map()
    this.nextId = 1
    this.buffer = ''
    this.stderr = ''
    this.closed = false
    this.child = undefined
    this.protocolVersion = PROTOCOL_VERSION
    this.onClose = undefined
  }

  /**
   * Spawn the server and complete the MCP handshake.
   *
   * @param {{signal?: AbortSignal, timeoutMs?: number}} [options] - lifecycle options.
   * @returns {Promise<object>} handshake facts.
   */
  async start(options = {}) {
    this.spawnChild()
    const timeoutMs = options.timeoutMs ?? 45000
    const result = await this.request('initialize', {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: CLIENT_INFO,
    }, { signal: options.signal, timeoutMs })
    if (isRecord(result) && typeof result.protocolVersion === 'string') {
      this.protocolVersion = result.protocolVersion
    }
    this.notify('notifications/initialized', {})
    return {
      protocolVersion: this.protocolVersion,
      serverInfo: isRecord(result) ? result.serverInfo : undefined,
      instructions: isRecord(result) && typeof result.instructions === 'string' ? result.instructions : '',
      capabilities: isRecord(result) ? result.capabilities : undefined,
    }
  }

  /**
   * Launch the configured command.
   *
   * @returns {void}
   */
  spawnChild() {
    const entry = this.entry
    const env = { ...process.env, ...entry.env }
    const options = {
      cwd: entry.cwd,
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    }
    let child
    if (process.platform === 'win32') {
      const line = [entry.command, ...entry.args].map((part) => quoteWindows(String(part))).join(' ')
      child = spawn(line, { ...options, shell: true })
    } else {
      child = spawn(entry.command, entry.args, options)
    }
    this.child = child
    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk) => this.consume(chunk))
    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', (chunk) => {
      this.stderr = `${this.stderr}${chunk}`.slice(-MAX_STDERR)
    })
    child.on('error', (error) => this.fail(new Error(`cannot start "${entry.command}": ${error.message}`)))
    child.on('exit', (code, signal) => {
      const detail = this.stderr.trim()
      const reason = detail.length > 0 ? `: ${detail.slice(-500)}` : ''
      this.fail(new Error(`MCP server "${entry.name}" exited (code ${code ?? 'null'}, signal ${signal ?? 'none'})${reason}`))
    })
  }

  /**
   * Split incoming stdout into JSON-RPC messages.
   *
   * @param {string} chunk - decoded stdout text.
   * @returns {void}
   */
  consume(chunk) {
    this.buffer += chunk
    if (this.buffer.length > MAX_LINE) {
      this.buffer = ''
      this.fail(new Error(`MCP server "${this.entry.name}" wrote an oversized message`))
      return
    }
    for (;;) {
      const index = this.buffer.indexOf('\n')
      if (index < 0) break
      const line = this.buffer.slice(0, index).replace(/\r$/, '')
      this.buffer = this.buffer.slice(index + 1)
      if (line.trim().length === 0) continue
      let message
      try {
        message = JSON.parse(line)
      } catch {
        // Servers that log to stdout are common; non-JSON lines are diagnostics.
        this.stderr = `${this.stderr}${line}\n`.slice(-MAX_STDERR)
        continue
      }
      this.dispatch(message)
    }
  }

  /**
   * Route one decoded message: reply, server request, or notification.
   *
   * @param {any} message - decoded JSON-RPC message.
   * @returns {void}
   */
  dispatch(message) {
    if (!isRecord(message)) return
    if (message.id !== undefined && message.method === undefined) {
      const pending = this.pending.get(message.id)
      if (pending === undefined) return
      this.pending.delete(message.id)
      pending.settle()
      if (isRecord(message.error)) {
        pending.reject(new Error(typeof message.error.message === 'string' ? message.error.message : 'MCP request failed'))
      } else {
        pending.resolve(message.result)
      }
      return
    }
    if (typeof message.method === 'string' && message.id !== undefined) {
      if (message.method === 'ping') {
        this.write({ jsonrpc: '2.0', id: message.id, result: {} })
      } else {
        this.write({
          jsonrpc: '2.0',
          id: message.id,
          error: { code: -32601, message: `Method not supported by dsh-mcp-bridge: ${message.method}` },
        })
      }
    }
  }

  /**
   * Write one JSON-RPC message to the child.
   *
   * @param {object} message - the message.
   * @returns {void}
   */
  write(message) {
    if (this.closed) return
    const stdin = this.child?.stdin
    if (stdin === undefined || stdin === null || stdin.destroyed === true) return
    try {
      stdin.write(`${JSON.stringify(message)}\n`)
    } catch (error) {
      this.fail(error instanceof Error ? error : new Error(String(error)))
    }
  }

  /**
   * Send a request and wait for its reply.
   *
   * @param {string} method - JSON-RPC method.
   * @param {object} params - request parameters.
   * @param {{signal?: AbortSignal, timeoutMs?: number}} [options] - cancellation and deadline.
   * @returns {Promise<any>} the reply result.
   */
  request(method, params, options = {}) {
    if (this.closed) return Promise.reject(new Error(`MCP server "${this.entry.name}" is not connected`))
    const timeoutMs = options.timeoutMs ?? 45000
    const signal = options.signal
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      if (signal?.aborted === true) {
        reject(abortError(signal))
        return
      }
      let timer
      const onAbort = () => {
        this.pending.delete(id)
        cleanup()
        reject(abortError(signal))
      }
      const cleanup = () => {
        if (timer !== undefined) clearTimeout(timer)
        if (signal !== undefined) signal.removeEventListener('abort', onAbort)
      }
      timer = setTimeout(() => {
        this.pending.delete(id)
        cleanup()
        reject(new Error(`MCP request timed out after ${timeoutMs} ms: ${method}`))
      }, timeoutMs)
      if (typeof timer === 'object' && timer !== null && typeof timer.unref === 'function') timer.unref()
      if (signal !== undefined) signal.addEventListener('abort', onAbort, { once: true })
      this.pending.set(id, {
        settle: cleanup,
        resolve: (value) => {
          cleanup()
          resolve(value)
        },
        reject: (error) => {
          cleanup()
          reject(error)
        },
      })
      this.write({ jsonrpc: '2.0', id, method, params })
    })
  }

  /**
   * Send a notification; failures are recorded, never thrown.
   *
   * @param {string} method - JSON-RPC method.
   * @param {object} params - notification parameters.
   * @returns {void}
   */
  notify(method, params) {
    this.write({ jsonrpc: '2.0', method, params })
  }

  /**
   * Mark the transport failed and settle everything waiting on it.
   *
   * @param {Error} error - the failure.
   * @returns {void}
   */
  fail(error) {
    if (this.closed) return
    this.closed = true
    for (const pending of this.pending.values()) {
      pending.settle()
      pending.reject(error)
    }
    this.pending.clear()
    try {
      this.child?.stdin?.end()
    } catch {
      // The pipe may already be gone.
    }
    try {
      this.child?.kill()
    } catch {
      // A child that already exited needs no signal.
    }
    if (typeof this.onClose === 'function') this.onClose(error)
  }

  /** Close the child and reject pending requests. */
  close() {
    this.fail(new Error(`MCP server "${this.entry.name}" was disconnected`))
  }
}

/**
 * JSON-RPC over Streamable HTTP.
 */
export class HttpTransport {
  /**
   * @param {object} entry - normalized server entry.
   */
  constructor(entry) {
    this.kind = 'http'
    this.entry = entry
    this.nextId = 1
    this.sessionId = undefined
    this.protocolVersion = PROTOCOL_VERSION
    this.closed = false
    this.onClose = undefined
  }

  /**
   * Complete the MCP handshake over HTTP.
   *
   * @param {{signal?: AbortSignal, timeoutMs?: number}} [options] - lifecycle options.
   * @returns {Promise<object>} handshake facts.
   */
  async start(options = {}) {
    const result = await this.request('initialize', {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: CLIENT_INFO,
    }, { signal: options.signal, timeoutMs: options.timeoutMs ?? 45000 })
    if (isRecord(result) && typeof result.protocolVersion === 'string') {
      this.protocolVersion = result.protocolVersion
    }
    await this.notify('notifications/initialized', {})
    return {
      protocolVersion: this.protocolVersion,
      serverInfo: isRecord(result) ? result.serverInfo : undefined,
      instructions: isRecord(result) && typeof result.instructions === 'string' ? result.instructions : '',
      capabilities: isRecord(result) ? result.capabilities : undefined,
    }
  }

  /**
   * Headers shared by every request.
   *
   * @returns {Record<string, string>} the headers.
   */
  headers() {
    /** @type {Record<string, string>} */
    const headers = {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...this.entry.headers,
    }
    if (this.sessionId !== undefined) headers['mcp-session-id'] = this.sessionId
    if (this.sessionId !== undefined) headers['mcp-protocol-version'] = this.protocolVersion
    return headers
  }

  /**
   * POST one JSON-RPC message and return the matching reply.
   *
   * @param {object} message - the message.
   * @param {{signal?: AbortSignal, timeoutMs?: number}} options - cancellation and deadline.
   * @returns {Promise<any>} the reply result.
   */
  async rpc(message, options) {
    if (this.closed) throw new Error(`MCP server "${this.entry.name}" is not connected`)
    const timeoutMs = options.timeoutMs ?? 45000
    const signal = options.signal
    if (signal?.aborted === true) throw abortError(signal)
    const controller = new AbortController()
    const onAbort = () => controller.abort()
    if (signal !== undefined) signal.addEventListener('abort', onAbort, { once: true })
    const timer = setTimeout(() => controller.abort(new Error(`MCP request timed out after ${timeoutMs} ms: ${message.method}`)), timeoutMs)
    if (typeof timer === 'object' && timer !== null && typeof timer.unref === 'function') timer.unref()
    try {
      const response = await fetch(this.entry.url, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify(message),
        signal: controller.signal,
      })
      const sessionHeader = response.headers.get('mcp-session-id')
      if (typeof sessionHeader === 'string' && sessionHeader.length > 0) this.sessionId = sessionHeader
      if (response.status === 202) return undefined
      if (!response.ok) {
        const detail = await response.text().catch(() => '')
        throw new Error(`MCP server "${this.entry.name}" answered HTTP ${response.status}${detail.length > 0 ? `: ${detail.slice(0, 300)}` : ''}`)
      }
      const type = response.headers.get('content-type') ?? ''
      if (type.includes('text/event-stream')) {
        const text = await response.text()
        return parseEventStream(text, message.id)
      }
      const payload = await response.json()
      return unwrapRpc(payload, message.id)
    } catch (error) {
      if (signal?.aborted === true) throw abortError(signal)
      throw error instanceof Error ? error : new Error(String(error))
    } finally {
      clearTimeout(timer)
      if (signal !== undefined) signal.removeEventListener('abort', onAbort)
    }
  }

  /**
   * Send a request.
   *
   * @param {string} method - JSON-RPC method.
   * @param {object} params - request parameters.
   * @param {{signal?: AbortSignal, timeoutMs?: number}} [options] - cancellation and deadline.
   * @returns {Promise<any>} the reply result.
   */
  request(method, params, options = {}) {
    return this.rpc({ jsonrpc: '2.0', id: this.nextId++, method, params }, options)
  }

  /**
   * Send a notification; the server answers 202 and no body is read.
   *
   * @param {string} method - JSON-RPC method.
   * @param {object} params - notification parameters.
   * @returns {Promise<void>} completion.
   */
  async notify(method, params) {
    await this.rpc({ jsonrpc: '2.0', method, params }, { timeoutMs: 15000 })
  }

  /** Mark the transport closed. */
  close() {
    if (this.closed) return
    this.closed = true
    if (typeof this.onClose === 'function') this.onClose(new Error(`MCP server "${this.entry.name}" was disconnected`))
  }
}

/**
 * Read the JSON-RPC reply out of a decoded event stream.
 *
 * @param {string} text - SSE body.
 * @param {number} id - request id to match.
 * @returns {any} the reply result.
 */
function parseEventStream(text, id) {
  for (const chunk of text.split(/\r?\n\r?\n/)) {
    const data = chunk
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n')
    if (data.length === 0) continue
    let payload
    try {
      payload = JSON.parse(data)
    } catch {
      continue
    }
    const result = unwrapRpc(payload, id)
    if (result !== undefined) return result
  }
  throw new Error('The MCP server returned no matching JSON-RPC reply')
}

/**
 * Validate one decoded JSON-RPC reply and return its result.
 *
 * @param {any} payload - decoded message.
 * @param {number} id - request id to match.
 * @returns {any} the result, or undefined when the message is unrelated.
 */
function unwrapRpc(payload, id) {
  if (!isRecord(payload)) return undefined
  if (payload.id !== undefined && payload.id !== id) return undefined
  if (isRecord(payload.error)) {
    throw new Error(typeof payload.error.message === 'string' ? payload.error.message : 'MCP request failed')
  }
  return payload.result
}

/**
 * Create the transport for one normalized entry.
 *
 * @param {object} entry - normalized server entry.
 * @returns {StdioTransport | HttpTransport} the transport.
 */
export function createTransport(entry) {
  return entry.transport === 'http' ? new HttpTransport(entry) : new StdioTransport(entry)
}

/**
 * List every tool a server exposes, following cursor pagination.
 *
 * @param {StdioTransport | HttpTransport} transport - a started transport.
 * @param {{signal?: AbortSignal, maxPages?: number}} [options] - limits.
 * @returns {Promise<object[]>} raw tool definitions.
 */
export async function listTools(transport, options = {}) {
  const maxPages = options.maxPages ?? 10
  const tools = []
  let cursor
  for (let page = 0; page < maxPages; page += 1) {
    const result = await transport.request('tools/list', cursor === undefined ? {} : { cursor }, {
      signal: options.signal,
      timeoutMs: 30000,
    })
    if (isRecord(result) && Array.isArray(result.tools)) {
      for (const tool of result.tools) {
        if (isRecord(tool) && typeof tool.name === 'string' && tool.name.length > 0) tools.push(tool)
      }
    }
    cursor = isRecord(result) && typeof result.nextCursor === 'string' && result.nextCursor.length > 0
      ? result.nextCursor
      : undefined
    if (cursor === undefined) break
  }
  return tools
}

/**
 * Call one tool on a started transport.
 *
 * @param {StdioTransport | HttpTransport} transport - the transport.
 * @param {string} name - the server's own tool name.
 * @param {object} args - tool arguments.
 * @param {{signal?: AbortSignal, timeoutMs?: number}} [options] - cancellation and deadline.
 * @returns {Promise<any>} the raw call result.
 */
export function callTool(transport, name, args, options = {}) {
  return transport.request('tools/call', { name, arguments: args }, {
    signal: options.signal,
    timeoutMs: options.timeoutMs ?? 60000,
  })
}

/**
 * Flatten a tool result into the text the model reads.
 *
 * @param {unknown} result - raw `tools/call` result.
 * @returns {string} the rendered text.
 */
export function resultToText(result) {
  if (!isRecord(result)) return result === undefined ? '(no content)' : String(result)
  const parts = []
  if (Array.isArray(result.content)) {
    for (const block of result.content) {
      if (!isRecord(block)) continue
      if (block.type === 'text' && typeof block.text === 'string') parts.push(block.text)
      else if (block.type === 'image') parts.push(`[image ${typeof block.mimeType === 'string' ? block.mimeType : 'image'}]`)
      else if (block.type === 'audio') parts.push('[audio content]')
      else if (block.type === 'resource_link') parts.push(`[resource ${typeof block.name === 'string' ? block.name : ''} ${typeof block.uri === 'string' ? block.uri : ''}]`.trim())
      else if (block.type === 'resource' && isRecord(block.resource)) parts.push(`[embedded resource ${typeof block.resource.uri === 'string' ? block.resource.uri : ''}]`.trim())
      else parts.push(`[${typeof block.type === 'string' ? block.type : 'unknown'} content]`)
    }
  }
  if (parts.length === 0 && result.structuredContent !== undefined) {
    parts.push(typeof result.structuredContent === 'string' ? result.structuredContent : JSON.stringify(result.structuredContent))
  }
  if (parts.length === 0) parts.push('(no content)')
  return parts.join('\n')
}

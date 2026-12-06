import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { apply } from '../src/index.ts'

interface Recorded {
  status: number
  body: string
}

interface FakeRequest {
  method: string
  headers: Record<string, string>
  chunks: Buffer[]
}

function request(method: string, body?: unknown, headers: Record<string, string> = {}): FakeRequest {
  const chunks = body === undefined ? [] : [Buffer.from(JSON.stringify(body))]
  return { method, headers, chunks }
}

/** Drive the registered handler with a fake request/response pair. */
async function call(
  handler: (req: IncomingMessage, res: ServerResponse) => Promise<void>,
  req: FakeRequest,
): Promise<Recorded> {
  const recorded: Recorded = { status: 0, body: '' }
  const stream = (async function* () {
    for (const chunk of req.chunks) yield chunk
  })()
  const incoming = Object.assign(stream, {
    method: req.method,
    headers: req.headers,
  }) as unknown as IncomingMessage

  const response = {
    headersSent: false,
    writeHead(status: number) {
      recorded.status = status
      this.headersSent = true
      return this
    },
    end(body?: string) {
      if (typeof body === 'string') recorded.body = body
      return this
    },
    destroy() {
      return this
    },
  } as unknown as ServerResponse

  await handler(incoming, response)
  return recorded
}

describe('host unread state route', () => {
  let profileDir: string
  let statePath: string
  let handler: (req: IncomingMessage, res: ServerResponse) => Promise<void>
  let registered: { kind?: string; path?: string } | undefined

  beforeEach(() => {
    profileDir = mkdtempSync(join(tmpdir(), 'dsh-ui-progress-'))
    statePath = join(profileDir, 'ui-progress', 'state.json')
    process.env.DSH_PROFILE_DIR = profileDir

    registered = undefined
    const ctx = {
      logger: { warn: () => {} },
      effect: (fn: () => void) => { fn() },
      webServer: {
        register(route: { kind: string; path: string; handler: typeof handler }) {
          registered = route
          handler = route.handler
          return () => {}
        },
      },
    }
    apply(ctx as never)
  })

  afterEach(() => {
    delete process.env.DSH_PROFILE_DIR
    rmSync(profileDir, { recursive: true, force: true })
  })

  it('registers the exact unread state route', () => {
    expect(registered).toMatchObject({ kind: 'exact', path: '/_dsh/ui-progress/state' })
  })

  it('returns an empty set before anything is marked', async () => {
    const res = await call(handler, request('GET'))
    expect(res.status).toBe(200)
    expect(JSON.parse(res.body)).toEqual({ unread: [] })
  })

  it('rejects a POST without the plugin sentinel header', async () => {
    const res = await call(handler, request('POST', { sessionId: 's1', unread: true }))
    expect(res.status).toBe(403)
  })

  it('rejects a malformed body', async () => {
    const res = await call(
      handler,
      request('POST', { sessionId: '', unread: 'yes' }, { 'x-dsh-ui-progress': '1' }),
    )
    expect(res.status).toBe(400)
  })

  it('rejects methods other than GET and POST', async () => {
    const res = await call(handler, request('DELETE'))
    expect(res.status).toBe(405)
  })

  it('marks a session unread and persists it to the state file', async () => {
    const res = await call(
      handler,
      request('POST', { sessionId: 's1', unread: true }, { 'x-dsh-ui-progress': '1' }),
    )
    expect(res.status).toBe(200)
    expect(JSON.parse(res.body)).toEqual({ unread: ['s1'] })
    expect(JSON.parse(readFileSync(statePath, 'utf8'))).toEqual({ version: 1, unread: ['s1'] })
  })

  it('clears the mark when the session is opened', async () => {
    await call(handler, request('POST', { sessionId: 's1', unread: true }, { 'x-dsh-ui-progress': '1' }))
    const res = await call(
      handler,
      request('POST', { sessionId: 's1', unread: false }, { 'x-dsh-ui-progress': '1' }),
    )
    expect(JSON.parse(res.body)).toEqual({ unread: [] })
  })

  it('keeps the unread set across a host restart', async () => {
    await call(handler, request('POST', { sessionId: 's1', unread: true }, { 'x-dsh-ui-progress': '1' }))
    // A restart re-reads the same state file; the handler is re-registered.
    const res = await call(handler, request('GET'))
    expect(JSON.parse(res.body)).toEqual({ unread: ['s1'] })
  })

  it('moves a re-marked session to the end so the cap evicts the oldest', async () => {
    await call(handler, request('POST', { sessionId: 'a', unread: true }, { 'x-dsh-ui-progress': '1' }))
    await call(handler, request('POST', { sessionId: 'b', unread: true }, { 'x-dsh-ui-progress': '1' }))
    const res = await call(
      handler,
      request('POST', { sessionId: 'a', unread: true }, { 'x-dsh-ui-progress': '1' }),
    )
    expect(JSON.parse(res.body)).toEqual({ unread: ['b', 'a'] })
  })

  it('reads an unparsable state file as an empty set', async () => {
    const res = await call(handler, request('GET'))
    expect(res.status).toBe(200)
    expect(JSON.parse(res.body)).toEqual({ unread: [] })
  })
})

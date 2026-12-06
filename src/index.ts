/**
 * Progress board plugin, node half. The empty apply keeps the
 * optional browser feature addressable from the host-owned Loader overlay.
 */

import type { Context } from '@deepseek-ai/cordis'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

const ROUTE_PATH = '/_dsh/ui-progress/state'
const SENTINEL_HEADER = 'x-dsh-ui-progress'
const MAX_IDS = 400
const MAX_BODY_BYTES = 8192

export const inject = ['webServer']

type HostContext = Context & {
  logger?: { warn?: (message: unknown) => void }
  webServer: {
    register(route: {
      kind: 'exact'
      path: string
      handler: (req: IncomingMessage, res: ServerResponse) => Promise<void>
    }): () => void
  }
}

function stateFile(): string {
  return join(process.env.DSH_PROFILE_DIR || join(homedir(), '.dsh'), 'ui-progress', 'state.json')
}

function readIds(): string[] {
  try {
    const parsed: unknown = JSON.parse(readFileSync(stateFile(), 'utf8'))
    const list = (parsed as { unread?: unknown } | null)?.unread
    return (Array.isArray(list) ? list : []).filter((id): id is string => typeof id === 'string' && id !== '').slice(-MAX_IDS)
  } catch {
    return []
  }
}

function writeIds(ids: string[]): void {
  const file = stateFile()
  mkdirSync(dirname(file), { recursive: true })
  const scratch = `${file}.writing`
  writeFileSync(scratch, JSON.stringify({ version: 1, unread: ids }, null, 2), 'utf8')
  renameSync(scratch, file)
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > MAX_BODY_BYTES) throw new Error('body too large')
    chunks.push(buffer)
  }
  if (size === 0) return undefined
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

/** Register the host route for persistent unread session IDs. */
export function apply(ctx: HostContext): void {
  const handler = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    try {
      if (req.method === 'GET') {
        sendJson(res, 200, { unread: readIds() })
        return
      }
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      if (req.headers[SENTINEL_HEADER] !== '1') {
        sendJson(res, 403, { error: 'missing plugin header' })
        return
      }
      const body = await readJsonBody(req) as { sessionId?: unknown; unread?: unknown } | null | undefined
      const sessionId = body?.sessionId
      const unread = body?.unread
      if (typeof sessionId !== 'string' || sessionId === '' || sessionId.length > 128) {
        sendJson(res, 400, { error: 'invalid sessionId' })
        return
      }
      if (typeof unread !== 'boolean') {
        sendJson(res, 400, { error: 'invalid unread flag' })
        return
      }
      // Re-marking an existing id moves it to the end, so the MAX_IDS cap
      // evicts the least recently marked entries first.
      const current = readIds().filter(id => id !== sessionId)
      if (unread) current.push(sessionId)
      writeIds(current.slice(-MAX_IDS))
      sendJson(res, 200, { unread: readIds() })
    } catch (error) {
      ctx.logger?.warn?.(error instanceof Error ? error : new Error(String(error)))
      if (!res.headersSent) sendJson(res, 400, { error: 'bad request' })
      else res.destroy()
    }
  }
  ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: ROUTE_PATH, handler }))
}

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

const ROUTE_PATH = '/_dsh/ui-progress/state'
const SENTINEL_HEADER = 'x-dsh-ui-progress'
const MAX_IDS = 400
const MAX_BODY_BYTES = 8192
const inject = ['webServer']

function stateFile() {
  return join(process.env.DSH_PROFILE_DIR || join(homedir(), '.dsh'), 'ui-progress', 'state.json')
}

function readIds() {
  try {
    const parsed = JSON.parse(readFileSync(stateFile(), 'utf8'))
    const list = Array.isArray(parsed?.unread) ? parsed.unread : []
    return list.filter((id) => typeof id === 'string' && id !== '').slice(-MAX_IDS)
  } catch {
    return []
  }
}

function writeIds(ids) {
  const file = stateFile()
  mkdirSync(dirname(file), { recursive: true })
  const scratch = `${file}.writing`
  writeFileSync(scratch, JSON.stringify({ version: 1, unread: ids }, null, 2), 'utf8')
  renameSync(scratch, file)
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

async function readJsonBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw new Error('body too large')
    chunks.push(chunk)
  }
  if (size === 0) return undefined
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function apply(ctx) {
  const handler = async (req, res) => {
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
      const body = await readJsonBody(req)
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
      const current = readIds().filter((id) => id !== sessionId)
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

export { apply, inject };

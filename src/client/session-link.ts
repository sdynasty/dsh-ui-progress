/**
 * Shareable session links for progress board cards.
 *
 * Cards render real `<a href>` elements carrying the same `?session=&title=`
 * query URLs as `dsh-session-title-link`: the session value drops the redundant
 * `session-` prefix and starts at four characters, growing only on collision.
 * Plain clicks are intercepted to open in place; modifier/middle clicks and
 * link-aware browser extensions follow the real `href`.
 */

import { BOARD_FILTER_PARAM, BOARD_TAB_PARAM } from './board-url.ts'

const SESSION_ID_MARKER_PREFIX = 'session-'
const MIN_SHORT_SESSION_ID_LENGTH = 4

/** Remove the redundant leading `session-` marker from a session id. */
export function sessionCore(sessionId: string): string {
  return sessionId.startsWith(SESSION_ID_MARKER_PREFIX)
    ? sessionId.slice(SESSION_ID_MARKER_PREFIX.length)
    : sessionId
}

/**
 * Shortest unique reference for one session: at least four characters of its
 * core id, extended only when another session shares the prefix. Falls back to
 * the full id if even the whole core is ambiguous.
 */
export function shortSessionRef(sessionId: string, allSessionIds: readonly string[]): string {
  const core = sessionCore(sessionId)
  if (core === '') return sessionId
  const ids: string[] = []
  for (const id of allSessionIds) {
    if (id !== '' && !ids.includes(id)) ids.push(id)
  }
  if (!ids.includes(sessionId)) ids.push(sessionId)
  const others = ids.filter(id => id !== sessionId).map(sessionCore)
  for (let length = Math.min(MIN_SHORT_SESSION_ID_LENGTH, core.length); length <= core.length; length += 1) {
    const candidate = core.slice(0, length)
    if (!others.some(other => other.startsWith(candidate))) return candidate
  }
  return sessionId
}

/**
 * Build the absolute share URL for a card, preserving unrelated query
 * parameters (such as `token`) and the fragment from `baseHref`.
 */
export function buildSessionHref(
  baseHref: string,
  sessionId: string,
  title: string,
  allSessionIds: readonly string[],
): string {
  const url = new URL(baseHref)
  url.searchParams.delete(BOARD_TAB_PARAM)
  url.searchParams.delete(BOARD_FILTER_PARAM)
  url.searchParams.set('session', shortSessionRef(sessionId, allSessionIds))
  const cleanTitle = title.replace(/\s+/gu, ' ').trim()
  if (cleanTitle !== '') url.searchParams.set('title', cleanTitle)
  else url.searchParams.delete('title')
  return url.toString()
}

/**
 * Resolve a `session` query value (short core prefix, full core, or full id)
 * back to one Session id; ambiguous or unknown references return undefined.
 */
export function resolveSessionRef(ref: string, allSessionIds: readonly string[]): string | undefined {
  const raw = ref.trim()
  if (raw === '') return undefined
  const ids: string[] = []
  for (const id of allSessionIds) {
    if (id !== '' && !ids.includes(id)) ids.push(id)
  }
  if (ids.length === 0) return undefined
  const idSet = new Set(ids)
  const tokens = new Set<string>([raw])
  if (raw.startsWith(SESSION_ID_MARKER_PREFIX) && raw.length > SESSION_ID_MARKER_PREFIX.length) {
    tokens.add(raw.slice(SESSION_ID_MARKER_PREFIX.length))
  }
  const coreCounts = new Map<string, number>()
  for (const id of ids) {
    const core = sessionCore(id)
    coreCounts.set(core, (coreCounts.get(core) ?? 0) + 1)
  }
  for (const token of tokens) {
    if (idSet.has(token)) return token
    if ((coreCounts.get(token) ?? 0) > 1) return undefined
  }
  for (const id of ids) {
    const core = sessionCore(id)
    if (tokens.has(core) && (coreCounts.get(core) ?? 0) === 1) return id
  }
  let match: string | undefined
  for (const token of tokens) {
    if (token === '') continue
    for (const id of ids) {
      if (!sessionCore(id).startsWith(token) && !id.startsWith(token)) continue
      if (match !== undefined && match !== id) return undefined
      match = id
    }
  }
  return match
}

/** Minimal click-event shape read by the session card link handler. */
export interface SessionLinkClickEvent {
  readonly defaultPrevented: boolean
  readonly button?: number
  readonly metaKey?: boolean
  readonly ctrlKey?: boolean
  readonly shiftKey?: boolean
  readonly altKey?: boolean
  preventDefault(): void
}

/**
 * Handle a click on a session card `<a>`: plain primary-button clicks (mouse or
 * keyboard Enter / synthetic `click()`) open the session in place through
 * `onOpenInPlace` and cancel full-page navigation; modifier clicks and other
 * mouse buttons keep their native browser link behavior (new tab/window).
 */
export function handleSessionLinkClick(
  event: SessionLinkClickEvent,
  onOpenInPlace: () => void,
): void {
  if (event.defaultPrevented || (event.button !== undefined && event.button !== 0)) return
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  onOpenInPlace()
}

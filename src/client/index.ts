/**
 * Cross-workspace Session progress board.
 *
 * The plugin contributes one sidebar panel entry whose badge counts every
 * Session needing attention — running work (interaction requests included)
 * plus completions nobody has opened — and one `main` panel with Running and
 * Done sections. Both project the same pure derivation over the root Session
 * list, the unified Session status map, and the Workspace registry, so the
 * badge and the page never disagree. The Done section.s recent history
 * comes from a completion log the registration feeds from root-snapshot
 * subscriptions, so completions are remembered even while the panel is closed.
 */

import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-session-status/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { HostObservable } from '@deepseek-ai/dsh-client-ui-slots'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { createCompletionLog } from './completion-log.ts'
import { createRunClock } from './run-clock.ts'
import { en, NS, zh, type ProgressKey } from './locales.ts'
import { ProgressBoardPage, type ProgressBoardInjected } from './ProgressBoardPage.tsx'
import { ProgressPanelIcon } from './ProgressPanelIcon.tsx'

const PANEL_ID = 'progress' as MainPanelId

/** Host route that persists the unread mark set (see the host `src/index.ts`). */
const UNREAD_STATE_URL = '/_dsh/ui-progress/state'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** Progress board page, panel entry, and completion-history copy. */
    progress: ProgressKey
  }
}

/** Required services: root snapshots, Workspace actions, dictionaries, and the Slot registry. */
export const inject = ['slots', 'locale', 'sessions', 'workspaces', 'uiWorkspace', 'uiSession', 'uiSession.sessionStatus']

/**
 * Register the sidebar entry, the board panel, and the completion observation.
 * @param ctx - browser services used by these contributions.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'ui-progress: dictionaries')
  const t = ctx.locale.bind(NS)
  const log = createCompletionLog()
  const runClock = createRunClock()

  // --- persisted unread marks -------------------------------------------
  // A completion is unread until its Session is opened. The mark set is
  // authoritative for the board and the badge (see deriveBoard) and survives
  // reloads through the host route, so an unread badge is not lost when the
  // browser process restarts or the completion flag clears.
  const unreadMarks = new Set<SessionId>()
  const unreadListeners = new Set<() => void>()
  let unreadSnapshot: ReadonlySet<SessionId> | undefined
  let unreadAvailable = false
  let unreadWarned = false
  // Optimistic local changes that must survive a racing host reload.
  const localChanges = new Map<SessionId, boolean>()
  const publishUnread = (): void => {
    unreadSnapshot = unreadAvailable ? new Set(unreadMarks) : undefined
    for (const listener of unreadListeners) listener()
  }
  const unreadSource: HostObservable<ReadonlySet<SessionId> | undefined> = {
    getSnapshot: () => unreadSnapshot,
    subscribe: (listener) => {
      unreadListeners.add(listener)
      return () => { unreadListeners.delete(listener) }
    },
  }
  const warnUnread = (error: unknown): void => {
    if (!unreadWarned) console.warn('ui-progress: could not access stored unread marks', error)
    unreadWarned = true
  }
  const loadUnreadMarks = async (): Promise<void> => {
    try {
      if (typeof fetch !== 'function') throw new Error('fetch is unavailable')
      const response = await fetch(UNREAD_STATE_URL, { headers: { accept: 'application/json' } })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const body: unknown = await response.json()
      const unread = (body as { unread?: unknown })?.unread
      if (!Array.isArray(unread)) throw new Error('invalid unread state')
      unreadMarks.clear()
      for (const id of unread) if (typeof id === 'string') unreadMarks.add(id as SessionId)
      for (const [id, unreadLocal] of localChanges) unreadLocal ? unreadMarks.add(id) : unreadMarks.delete(id)
      unreadAvailable = true
      publishUnread()
    } catch (error) {
      warnUnread(error)
    }
  }
  let unreadWrites: Promise<void> = loadUnreadMarks()
  const markUnread = (sessionId: SessionId, unread: boolean): void => {
    localChanges.set(sessionId, unread)
    unread ? unreadMarks.add(sessionId) : unreadMarks.delete(sessionId)
    publishUnread()
    unreadWrites = unreadWrites.then(async () => {
      try {
        if (typeof fetch !== 'function') throw new Error('fetch is unavailable')
        const response = await fetch(UNREAD_STATE_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-dsh-ui-progress': '1' },
          body: JSON.stringify({ sessionId, unread }),
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
      } catch (error) {
        warnUnread(error)
      }
    })
  }
  const previousRunning = new Map<SessionId, boolean>()
  const previousHostUnread = new Map<SessionId, boolean>()
  // Both observers fold every root-snapshot generation: a completion is
  // recorded even while the board panel is closed and even if the live unread
  // flag clears before the next panel mount, and a run keeps its start instant
  // across reloads.
  ctx.effect(() => {
    const sync = (): void => {
      const sessions = ctx.sessions.list.getSnapshot()
      const statuses = ctx.uiSession.sessionStatus.getSnapshot()
      for (const id of sessions.ids) {
        const summary = sessions.byId[id]
        if (summary === undefined || summary.blank || summary.origin === 'subagent') continue
        const status = statuses.get(id)
        const running = status?.running ?? summary.running
        const hostUnread = status?.completionUnread === true
        // A completion edge is a run that stopped or a host completion flag
        // that just appeared; an already-persisted mark is not re-marked.
        if (!running
          && (previousRunning.get(id) === true || hostUnread && previousHostUnread.get(id) !== true)
          && !unreadMarks.has(id)) {
          markUnread(id, true)
        }
        previousRunning.set(id, !!running)
        previousHostUnread.set(id, hostUnread)
      }
      log.observe(sessions, statuses, ctx.workspaces.list.getSnapshot(), unreadSnapshot)
      runClock.observe(sessions, statuses)
    }
    sync()
    let active = true
    // Re-sync once the persisted marks land so the board reflects them.
    unreadWrites.then(() => { if (active) sync() })
    const off = [
      ctx.sessions.list.subscribe(sync),
      ctx.uiSession.sessionStatus.subscribe(sync),
      ctx.workspaces.list.subscribe(sync),
    ]
    return () => {
      active = false
      for (const dispose of off) dispose()
    }
  }, 'ui-progress: completion observation')
  const onOpenSession = (id: SessionId): void => {
    // Opening a Session clears its persisted unread mark.
    if (unreadMarks.has(id)) markUnread(id, false)
    ctx.uiWorkspace.openSession(id)
  }
  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
    locale: NS,
    inject: (): ProgressBoardInjected => ({
      hooks: { completionLog: log.source, runClock: runClock.source },
      unreadSource,
      onOpenSession,
    }),
  }, ProgressBoardPage))
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: 20,
    locale: NS,
    label: () => t('panel.label'),
    inject: () => ({ unreadSource }),
  }, ProgressPanelIcon))
}

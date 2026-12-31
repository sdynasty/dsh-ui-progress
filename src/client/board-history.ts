/**
 * Browser URL and history synchronization for the progress board.
 *
 * DSH itself keeps main-panel selection and the selected Session in stores
 * without touching `location`, and `dsh-session-title-link` only rewrites
 * `?session=` with `replaceState`. This controller bridges the gap:
 *
 * - Opening the board (sidebar icon or shortcut) pushes `?progress=<tab>`.
 * - Switching tabs or the Workspace filter pushes the new board URL.
 * - Opening a Session (card link or sidebar row while the board is open) pushes
 *   the clean `?session=&title=` URL.
 * - Browser Back / Forward (including the mouse Back button) fires `popstate`,
 *   which restores the board with its encoded tab/filter or reopens the target
 *   Session and shows the Conversation.
 *
 * Coexistence with `dsh-session-title-link`: it may `replaceState` a `session`
 * parameter back onto an open board URL. `progress` always wins in
 * `parseBoardLocation`, so such rewrites are harmless and never push history.
 */

import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { HostObservable } from '@deepseek-ai/dsh-client-ui-slots'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { buildBoardHref, buildNonBoardHref, parseBoardLocation, type BoardViewState } from './board-url.ts'
import { buildSessionHref, resolveSessionRef } from './session-link.ts'

/** Browser APIs used by the controller, injectable for deterministic tests. */
export interface BoardHistoryEnv {
  getHref(): string
  pushState(url: string): void
  replaceState(url: string): void
  onPopState(listener: () => void): () => void
  setTimeout(callback: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
}

/** Live UI/session services observed and driven by the controller. */
export interface BoardHistoryDeps {
  /** Registered `main` slot key of the progress board (`'progress'`). */
  readonly panelId: string
  readonly getActivePanel: () => string | null
  readonly subscribePanel: (listener: () => void) => () => void
  readonly selectPanel: (id: string | null) => void
  readonly openSession: (id: SessionId) => void
  readonly beginNavigation?: () => void
  readonly getSessions: () => SessionListState
  readonly env: BoardHistoryEnv
}

/** Public controller face shared with slot registration and cleanup. */
export interface BoardHistory {
  /** Bare observable behind the page's `useBoardView` hook. */
  readonly source: HostObservable<BoardViewState>
  /** Start observing panel, popstate, and initial deep-link state. Idempotent. */
  start(): void
  /** User changed tab or Workspace filter on the board: update state and push URL. */
  selectView(next: BoardViewState): void
  /** User clicked a card in place: open the Session and push its clean URL. */
  openSessionFromBoard(id: SessionId): void
  /** Stop all listeners, timers, and subscriptions. */
  dispose(): void
}

/** Session summary shape fields read for URL and main-view comparison. */
interface SessionSummaryLike {
  readonly id: string
  readonly displayTitle: string
  readonly retainedBy?: Readonly<Partial<Record<string, number>>>
}

/** Find the Session retained by `mainView`, matching `dsh-session-title-link`. */
function findMainSession(list: SessionListState): SessionSummaryLike | undefined {
  const isMain = (summary: SessionSummaryLike | undefined): summary is SessionSummaryLike =>
    summary !== undefined && (summary.retainedBy?.mainView ?? 0) > 0
  for (const id of list.ids) {
    const summary = list.byId[id] as SessionSummaryLike | undefined
    if (isMain(summary)) return summary
  }
  for (const summary of Object.values(list.byId) as SessionSummaryLike[]) {
    if (isMain(summary)) return summary
  }
  return undefined
}

function relativeOf(href: string): string {
  const url = new URL(href, 'https://dsh.local/')
  return `${url.pathname}${url.search}${url.hash}`
}

function sameView(left: BoardViewState, right: BoardViewState): boolean {
  return left.tab === right.tab && left.filter === right.filter
}

/**
 * Create the board history controller.
 * @param deps - panel/session services and browser history environment.
 * @returns controller with its view observable and disposal.
 */
export function createBoardHistory(deps: BoardHistoryDeps): BoardHistory {
  const { env } = deps
  let view: BoardViewState = parseBoardLocation(env.getHref()).view
  const listeners = new Set<() => void>()
  let started = false
  let disposed = false
  let applyingUrl = false
  let initialBoardGuard = false
  let guardStartedAt = 0
  let guardTimer: unknown
  let reassertTimer: unknown
  let releaseApplyingTimer: unknown
  let disposePop: (() => void) | undefined
  let disposePanel: (() => void) | undefined

  const publish = (): void => {
    for (const listener of [...listeners]) listener()
  }

  const setView = (next: BoardViewState): void => {
    if (sameView(view, next)) return
    view = next
    publish()
  }

  const pushIfChanged = (absoluteHref: string): void => {
    const next = relativeOf(absoluteHref)
    if (next === relativeOf(env.getHref())) return
    env.pushState(next)
  }

  const replaceIfChanged = (absoluteHref: string): void => {
    const next = relativeOf(absoluteHref)
    if (next === relativeOf(env.getHref())) return
    env.replaceState(next)
  }

  const safeSelectPanel = (id: string | null): void => {
    const previous = applyingUrl
    applyingUrl = true
    try {
      deps.selectPanel(id)
    } catch {
      // The main slot key may not be registered during very early startup; the
      // deferred re-assert timers retry once slot registration has settled.
    } finally {
      applyingUrl = previous
    }
  }

  const scheduleReassert = (): void => {
    if (reassertTimer !== undefined || disposed) return
    reassertTimer = env.setTimeout(() => {
      reassertTimer = undefined
      if (disposed || !initialBoardGuard) return
      if (parseBoardLocation(env.getHref()).open && deps.getActivePanel() !== deps.panelId) {
        safeSelectPanel(deps.panelId)
      }
    }, 0)
  }

  const pushNonBoardUrl = (toConversation: boolean): void => {
    const currentHref = env.getHref()
    if (toConversation) {
      const list = deps.getSessions()
      const main = findMainSession(list)
      if (main !== undefined) {
        pushIfChanged(buildSessionHref(currentHref, main.id, main.displayTitle, list.ids))
        return
      }
    }
    pushIfChanged(buildNonBoardHref(currentHref))
  }

  const onPanelChange = (): void => {
    if (disposed || applyingUrl) return
    const active = deps.getActivePanel()
    if (active === deps.panelId) {
      // Sidebar icon / shortcut opened the board while URL named a Session or
      // another view: push the board URL so one Back returns to that prior view.
      if (!parseBoardLocation(env.getHref()).open) {
        pushIfChanged(buildBoardHref(env.getHref(), view))
      }
      return
    }
    if (!parseBoardLocation(env.getHref()).open) return
    if (initialBoardGuard) {
      scheduleReassert()
      return
    }
    // UI left the board while its URL marker was still present (sidebar session
    // click, close-panel shortcut, or another global panel): push the matching
    // URL so one Back returns to this exact board state.
    pushNonBoardUrl(active === null)
  }

  const applyUrlToUi = (): void => {
    const href = env.getHref()
    const parsed = parseBoardLocation(href)
    applyingUrl = true
    if (releaseApplyingTimer !== undefined) {
      env.clearTimeout(releaseApplyingTimer)
      releaseApplyingTimer = undefined
    }
    if (parsed.open) {
      setView(parsed.view)
      replaceIfChanged(buildBoardHref(href, parsed.view))
      safeSelectPanel(deps.panelId)
    } else {
      const ref = new URL(href, 'https://dsh.local/').searchParams.get('session')
      const list = deps.getSessions()
      const targetId = ref === null ? undefined : resolveSessionRef(ref, list.ids)
      if (targetId !== undefined) {
        const main = findMainSession(list)
        if (main?.id !== targetId) {
          try {
            deps.beginNavigation?.()
            deps.openSession(targetId as SessionId)
          } catch {
            // Fall through to selectPanel(null) so Conversation still shows.
          }
        }
      }
      safeSelectPanel(null)
    }
    // Keep `applyingUrl` set through queued microtask/store notifications from
    // the synchronous calls above, releasing on the next macrotask.
    releaseApplyingTimer = env.setTimeout(() => {
      releaseApplyingTimer = undefined
      applyingUrl = false
    }, 0)
  }

  const onPopState = (): void => {
    if (disposed) return
    initialBoardGuard = false
    if (guardTimer !== undefined) {
      env.clearTimeout(guardTimer)
      guardTimer = undefined
    }
    if (reassertTimer !== undefined) {
      env.clearTimeout(reassertTimer)
      reassertTimer = undefined
    }
    applyUrlToUi()
  }

  const settleInitialGuard = (): void => {
    if (disposed || !initialBoardGuard) return
    const elapsed = Date.now() - guardStartedAt
    if (deps.getSessions().phase === 'ready' || elapsed >= 10_000) {
      // One final check after the ready notification's own callbacks settle.
      guardTimer = env.setTimeout(() => {
        guardTimer = undefined
        if (disposed || !initialBoardGuard) return
        if (parseBoardLocation(env.getHref()).open && deps.getActivePanel() !== deps.panelId) {
          safeSelectPanel(deps.panelId)
        }
        initialBoardGuard = false
      }, 50)
      return
    }
    guardTimer = env.setTimeout(settleInitialGuard, 100)
  }

  return {
    source: {
      getSnapshot: () => view,
      subscribe: (listener) => {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    },
    start() {
      if (started || disposed) return
      started = true
      disposePop = env.onPopState(onPopState)
      disposePanel = deps.subscribePanel(onPanelChange)

      const initial = parseBoardLocation(env.getHref())
      if (initial.open) {
        view = initial.view
        replaceIfChanged(buildBoardHref(env.getHref(), view))
        initialBoardGuard = true
        guardStartedAt = Date.now()
        safeSelectPanel(deps.panelId)
        settleInitialGuard()
      }
    },
    selectView(next) {
      if (disposed) return
      // Explicit user interaction ends any startup deep-link guard immediately.
      initialBoardGuard = false
      applyingUrl = false
      if (sameView(view, next)) return
      if (deps.getActivePanel() === deps.panelId) pushIfChanged(buildBoardHref(env.getHref(), next))
      setView(next)
    },
    openSessionFromBoard(id) {
      if (disposed) return
      initialBoardGuard = false
      applyingUrl = false
      deps.openSession(id)
      // `openSession` normally flips `activePanelId` synchronously and
      // `onPanelChange` already pushed; this fallback covers implementations
      // that do not notify on an unchanged panel selection.
      if (!disposed && parseBoardLocation(env.getHref()).open && deps.getActivePanel() !== deps.panelId) {
        pushNonBoardUrl(deps.getActivePanel() === null)
      }
    },
    dispose() {
      if (disposed) return
      disposed = true
      disposePop?.()
      disposePanel?.()
      if (guardTimer !== undefined) env.clearTimeout(guardTimer)
      if (reassertTimer !== undefined) env.clearTimeout(reassertTimer)
      if (releaseApplyingTimer !== undefined) env.clearTimeout(releaseApplyingTimer)
      listeners.clear()
    },
  }
}

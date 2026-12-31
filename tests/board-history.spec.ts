import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { createBoardHistory, type BoardHistory, type BoardHistoryEnv } from '../src/client/board-history.ts'
import { parseBoardLocation } from '../src/client/board-url.ts'
import { sessionCore, shortSessionRef } from '../src/client/session-link.ts'

const idA = 'session-aaaa1111-0000-4000-8000-000000000001' as SessionId
const idB = 'session-bbbb2222-0000-4000-8000-000000000002' as SessionId
const idC = 'session-cccc3333-0000-4000-8000-000000000003' as SessionId
const ALL_IDS = [idA, idB, idC] as string[]

function sessionUrl(id: string, title = `title-${sessionCore(id).slice(0, 4)}`): string {
  const url = new URL('https://dsh.example/')
  url.searchParams.set('session', shortSessionRef(id, ALL_IDS))
  url.searchParams.set('title', title)
  return url.toString()
}

interface RigOptions {
  readonly installTitleLink?: boolean
}

function makeRig(initialHref: string, options: RigOptions = {}) {
  const stack = [new URL(initialHref).href]
  let index = 0
  const popListeners = new Set<() => void>()

  const getHref = (): string => stack[index] as string
  const pushState = (url: string): void => {
    const next = new URL(url, getHref()).href
    stack.splice(index + 1)
    stack.push(next)
    index = stack.length - 1
  }
  const replaceState = (url: string): void => {
    stack[index] = new URL(url, getHref()).href
  }

  const panelListeners = new Set<() => void>()
  let activePanel: string | null = null
  const selectPanel = (id: string | null): void => {
    if (activePanel === id) return
    activePanel = id
    for (const listener of [...panelListeners]) listener()
  }

  const titles: Record<string, string> = {
    [idA]: '会话 A',
    [idB]: '会话 B',
    [idC]: '会话 C',
  }
  const retained: Record<string, number> = { [idA]: 1, [idB]: 0, [idC]: 0 }
  const sessionListeners = new Set<() => void>()
  const sessionsList = {
    phase: 'ready',
    ids: ALL_IDS,
    byId: Object.fromEntries(ALL_IDS.map(id => [id, {
      id,
      displayTitle: titles[id],
      retainedBy: { mainView: retained[id] },
    }])),
  }

  const sessionSnapshot = (): SessionListState => {
    const byId = Object.fromEntries(ALL_IDS.map(id => [id, {
      id,
      displayTitle: titles[id],
      retainedBy: { mainView: retained[id] ?? 0 },
    }]))
    return { ...sessionsList, byId } as unknown as SessionListState
  }

  // Mirrors dsh-session-title-link: on session-list changes, replaceState the
  // mainView session onto the current URL without touching other params.
  let stopTitleLink: (() => void) | undefined
  if (options.installTitleLink) {
    const writeDisplayed = (): void => {
      const mainId = ALL_IDS.find(id => (retained[id] ?? 0) > 0)
      const url = new URL(getHref())
      if (mainId === undefined) {
        url.searchParams.delete('session')
        url.searchParams.delete('title')
      } else {
        url.searchParams.set('session', shortSessionRef(mainId, ALL_IDS))
        url.searchParams.set('title', titles[mainId] ?? mainId)
      }
      const next = url.toString()
      if (next !== getHref()) replaceState(next)
    }
    sessionListeners.add(writeDisplayed)
    stopTitleLink = () => { sessionListeners.delete(writeDisplayed) }
  }

  // Mirrors UiWorkspaceService.openSession/replaceMain: retain() publishes the
  // new mainView session before layout.selectPanel(null).
  const openSessionNative = (id: string): void => {
    for (const key of ALL_IDS) retained[key] = key === id ? 1 : 0
    for (const listener of [...sessionListeners]) listener()
    selectPanel(null)
  }

  const env: BoardHistoryEnv = {
    getHref,
    pushState,
    replaceState,
    onPopState: (listener) => {
      popListeners.add(listener)
      return () => { popListeners.delete(listener) }
    },
    setTimeout: (callback, ms) => setTimeout(callback, ms),
    clearTimeout: handle => { clearTimeout(handle as ReturnType<typeof setTimeout>) },
  }

  let beginNavigationCalls = 0
  const history: BoardHistory = createBoardHistory({
    panelId: 'progress',
    getActivePanel: () => activePanel,
    subscribePanel: (listener) => {
      panelListeners.add(listener)
      return () => { panelListeners.delete(listener) }
    },
    selectPanel,
    openSession: (id) => { openSessionNative(String(id)) },
    beginNavigation: () => { beginNavigationCalls += 1 },
    getSessions: sessionSnapshot,
    env,
  })

  return {
    history,
    stack,
    getHref,
    get activePanel() { return activePanel },
    get mainSessionId() { return ALL_IDS.find(id => (retained[id] ?? 0) > 0) },
    get beginNavigationCalls() { return beginNavigationCalls },
    getSessionParam: () => new URL(getHref()).searchParams.get('session'),
    openBoardNative: () => { selectPanel('progress') },
    selectPanelNative: (id: string | null) => { selectPanel(id) },
    openSessionNative: (id: SessionId) => { openSessionNative(String(id)) },
    replaceCurrentUrl: (href: string) => { replaceState(href) },
    back() {
      if (index === 0) return
      index -= 1
      for (const listener of [...popListeners]) listener()
      vi.advanceTimersByTime(1)
    },
    forward() {
      if (index >= stack.length - 1) return
      index += 1
      for (const listener of [...popListeners]) listener()
      vi.advanceTimersByTime(1)
    },
    dispose() {
      history.dispose()
      stopTitleLink?.()
    },
  }
}

describe('board browser history and URL sync', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('pushes board, tab, filter, and session URLs so mouse Back and Forward walk them exactly', () => {
    const rig = makeRig(sessionUrl(idA), { installTitleLink: true })
    rig.history.start()
    expect(rig.stack.length).toBe(1)

    // 1. Click the sidebar progress entry -> pushes ?progress=all.
    rig.openBoardNative()
    expect(rig.activePanel).toBe('progress')
    expect(rig.stack.length).toBe(2)
    expect(parseBoardLocation(rig.getHref())).toEqual({ open: true, view: { tab: 'all', filter: 'all' } })

    // 2. Click Running tab -> pushes ?progress=running.
    rig.history.selectView({ tab: 'running', filter: 'all' })
    expect(rig.stack.length).toBe(3)
    expect(new URL(rig.getHref()).searchParams.get('progress')).toBe('running')

    // 3. Choose a Workspace filter -> pushes ?progress=running&progressWs=ws-1.
    rig.history.selectView({ tab: 'running', filter: 'ws-1' })
    expect(rig.stack.length).toBe(4)
    expect(new URL(rig.getHref()).searchParams.get('progressWs')).toBe('ws-1')

    // 4. Click card B -> pushes clean session URL (exactly one new entry).
    rig.history.openSessionFromBoard(idB)
    expect(rig.activePanel).toBeNull()
    expect(rig.mainSessionId).toBe(idB)
    expect(rig.stack.length).toBe(5)
    expect(rig.getSessionParam()).toBe(shortSessionRef(idB, ALL_IDS))
    expect(parseBoardLocation(rig.getHref()).open).toBe(false)

    // 5. Mouse Back -> board on Running + ws-1, not on the session.
    rig.back()
    expect(rig.activePanel).toBe('progress')
    expect(rig.history.source.getSnapshot()).toEqual({ tab: 'running', filter: 'ws-1' })
    expect(parseBoardLocation(rig.getHref())).toEqual({
      open: true,
      view: { tab: 'running', filter: 'ws-1' },
    })
    expect(rig.getSessionParam()).toBeNull()

    // 6. Further Backs step back through earlier pushed board states, then Session A.
    rig.back()
    expect(rig.activePanel).toBe('progress')
    expect(rig.history.source.getSnapshot()).toEqual({ tab: 'running', filter: 'all' })
    rig.back()
    expect(rig.activePanel).toBe('progress')
    expect(rig.history.source.getSnapshot()).toEqual({ tab: 'all', filter: 'all' })
    rig.back()
    expect(rig.activePanel).toBeNull()
    expect(rig.mainSessionId).toBe(idA)
    expect(rig.getSessionParam()).toBe(shortSessionRef(idA, ALL_IDS))

    // 7. Forward walks all the way back to Session B.
    for (let step = 0; step < 4; step += 1) rig.forward()
    expect(rig.activePanel).toBeNull()
    expect(rig.mainSessionId).toBe(idB)
    expect(rig.getSessionParam()).toBe(shortSessionRef(idB, ALL_IDS))
    rig.dispose()
  })

  it('clicking a card for the already-retained background session still pushes a session entry', () => {
    const rig = makeRig(sessionUrl(idA))
    rig.history.start()
    rig.openBoardNative()
    rig.history.openSessionFromBoard(idA)
    expect(rig.activePanel).toBeNull()
    expect(rig.mainSessionId).toBe(idA)
    expect(parseBoardLocation(rig.getHref()).open).toBe(false)
    expect(rig.stack.length).toBe(3)

    rig.back()
    expect(rig.activePanel).toBe('progress')
    expect(parseBoardLocation(rig.getHref()).open).toBe(true)
    rig.dispose()
  })

  it('sidebar session click while board is open updates URL and Back reopens the board tab', () => {
    const rig = makeRig(sessionUrl(idA), { installTitleLink: true })
    rig.history.start()
    rig.openBoardNative()
    rig.history.selectView({ tab: 'done', filter: 'all' })
    const boardEntryCount = rig.stack.length

    // Native sidebar row calls uiWorkspace.openSession directly (not controller).
    rig.openSessionNative(idC)
    expect(rig.activePanel).toBeNull()
    expect(parseBoardLocation(rig.getHref()).open).toBe(false)
    expect(rig.getSessionParam()).toBe(shortSessionRef(idC, ALL_IDS))
    expect(rig.stack.length).toBe(boardEntryCount + 1)

    rig.back()
    expect(rig.activePanel).toBe('progress')
    expect(rig.history.source.getSnapshot()).toEqual({ tab: 'done', filter: 'all' })
    rig.dispose()
  })

  it('opening another global panel from the board strips the board marker and Back returns to board', () => {
    const rig = makeRig(sessionUrl(idA))
    rig.history.start()
    rig.openBoardNative()
    rig.history.selectView({ tab: 'running', filter: 'all' })

    rig.selectPanelNative('plugins')
    expect(rig.activePanel).toBe('plugins')
    expect(parseBoardLocation(rig.getHref()).open).toBe(false)

    rig.back()
    expect(rig.activePanel).toBe('progress')
    expect(rig.history.source.getSnapshot().tab).toBe('running')
    rig.dispose()
  })

  it('opens directly on a shared board URL without pushing extra entries or carrying session params', () => {
    const href = `https://dsh.example/?progress=done&progressWs=ungrouped&token=tok&session=${shortSessionRef(idB, ALL_IDS)}`
    const rig = makeRig(href)
    rig.history.start()
    expect(rig.activePanel).toBe('progress')
    expect(rig.history.source.getSnapshot()).toEqual({ tab: 'done', filter: 'ungrouped' })
    expect(rig.stack.length).toBe(1)
    const url = new URL(rig.getHref())
    expect(url.searchParams.get('progress')).toBe('done')
    expect(url.searchParams.get('progressWs')).toBe('ungrouped')
    expect(url.searchParams.get('token')).toBe('tok')
    expect(url.searchParams.has('session')).toBe(false)
    vi.advanceTimersByTime(20_000)
    expect(rig.activePanel).toBe('progress')
    expect(rig.stack.length).toBe(1)
    rig.dispose()
  })

  it('wins over dsh-session-title-link initial session deep-link when a board URL also carries session', () => {
    const href = `https://dsh.example/?progress=running&session=${shortSessionRef(idB, ALL_IDS)}&title=B`
    // Simulate dsh-session-title-link loading BEFORE us: it captured `session`
    // synchronously during its apply and will open it on a 0ms timer once ready.
    const initialRequested = new URL(href).searchParams.get('session')
    const rig = makeRig(href, { installTitleLink: true })

    let openedByTitleLink = false
    setTimeout(() => {
      if (initialRequested !== null) {
        openedByTitleLink = true
        // Call native openSession via a card-independent path: session B full id.
        rig.openSessionNative(idB)
      }
    }, 0)

    rig.history.start()
    vi.advanceTimersByTime(1)
    expect(openedByTitleLink).toBe(true)
    // Flush the re-assert timer and guard release timers.
    vi.advanceTimersByTime(200)
    expect(rig.activePanel).toBe('progress')
    expect(parseBoardLocation(rig.getHref()).open).toBe(true)
    expect(new URL(rig.getHref()).searchParams.get('progress')).toBe('running')
    expect(rig.stack.length).toBe(1)

    // After the initial guard settles, a real user sidebar session click works.
    vi.advanceTimersByTime(500)
    rig.openSessionNative(idA)
    expect(rig.activePanel).toBeNull()
    expect(rig.mainSessionId).toBe(idA)
    rig.dispose()
  })

  it('tolerates external replaceState adding session onto a board URL without pushing history', () => {
    const rig = makeRig(sessionUrl(idA), { installTitleLink: true })
    rig.history.start()
    rig.openBoardNative()
    expect(rig.stack.length).toBe(2)

    // Simulate dsh-session-title-link replacing the current board entry to add session/title.
    const polluted = new URL(rig.getHref())
    polluted.searchParams.set('session', shortSessionRef(idA, ALL_IDS))
    polluted.searchParams.set('title', '会话 A')
    rig.replaceCurrentUrl(polluted.toString())
    expect(rig.stack.length).toBe(2)
    expect(rig.activePanel).toBe('progress')

    // That entry still restores the board on popstate even with session present.
    rig.history.selectView({ tab: 'running', filter: 'all' })
    rig.history.openSessionFromBoard(idB)
    rig.back()
    expect(rig.activePanel).toBe('progress')
    expect(rig.history.source.getSnapshot()).toEqual({ tab: 'running', filter: 'all' })
    rig.dispose()
  })

  it('resolves a short session ref via openSession when popstate names a different session', () => {
    const rig = makeRig(sessionUrl(idA))
    rig.history.start()
    rig.openBoardNative()
    rig.history.selectView({ tab: 'done', filter: 'all' })
    rig.history.openSessionFromBoard(idB)

    rig.back() // back to board on Done
    expect(rig.activePanel).toBe('progress')
    rig.back() // back to board on All
    expect(rig.activePanel).toBe('progress')
    rig.back() // back to Session A (main session is still B underneath, so openSession runs)
    expect(rig.activePanel).toBeNull()
    expect(rig.mainSessionId).toBe(idA)
    expect(rig.beginNavigationCalls).toBeGreaterThan(0)
    rig.dispose()
  })

  it('stops reacting after dispose', () => {
    const rig = makeRig(sessionUrl(idA))
    rig.history.start()
    rig.openBoardNative()
    const before = rig.getHref()
    rig.dispose()

    rig.openBoardNative()
    expect(rig.getHref()).toBe(before)
    rig.back()
    // Back still moved the browser URL, but controller did not navigate UI.
    expect(rig.activePanel).toBe('progress')
  })
})

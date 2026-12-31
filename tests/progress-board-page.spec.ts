import { afterEach, describe, expect, it, vi } from 'vitest'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { ProgressBoardPage, type ProgressBoardPageProps } from '../src/client/ProgressBoardPage.tsx'
import type { BoardViewState } from '../src/client/board-url.ts'
import { zh } from '../src/client/locales.ts'

interface CapturedTabs {
  value: string
  onChange: (value: string) => void
  items: readonly { value: string }[]
}

let lastTabs: CapturedTabs | undefined

vi.mock('@deepseek-ai/dsh-client-ui-primitives', () => ({
  StateDot: () => null,
  SegmentedTabs: (props: CapturedTabs) => {
    lastTabs = props
    return createElement('div', { 'data-testid': 'tabs', 'data-value': props.value })
  },
  IconGaugeOutlineRegular: () => null,
}))

vi.mock('../src/client/relative-time.ts', () => ({
  elapsedPhrase: () => ({ kind: 'minutes', count: 5 }),
  relativePhrase: () => ({ kind: 'minutes', count: 3 }),
  useTickingNow: () => () => 1_700_000_000_000,
}))

const idRunning = 'session-run1111-0000-4000-8000-000000000001' as SessionId
const idDone = 'session-done222-0000-4000-8000-000000000002' as SessionId

const listSnapshot = {
  phase: 'ready',
  ids: [idRunning, idDone],
  byId: {
    [idRunning]: {
      id: idRunning,
      displayTitle: '正在跑的会话',
      running: true,
      updatedAt: 1_699_999_900_000,
      blank: false,
    },
    [idDone]: {
      id: idDone,
      displayTitle: '刚完成的会话',
      running: false,
      updatedAt: 1_699_999_800_000,
      blank: false,
    },
  },
}

const workspacesSnapshot = {
  phase: 'ready',
  items: [{ workspaceId: 'ws-1', title: '工作区一', sessionIds: [idRunning, idDone] }],
  archivedSessionIds: [],
}

function renderBoard(view: BoardViewState, onSelectBoardView = vi.fn(), onOpenSession = vi.fn()) {
  const t = (key: string, params?: Record<string, unknown>): string => {
    const template = (zh as Record<string, string>)[key] ?? key
    return template.replace('{count}', String(params?.count ?? ''))
  }
  const props = {
    useSessions: (sel: (s: unknown) => unknown) => sel(listSnapshot),
    useSessionStatus: (sel: (s: unknown) => unknown) => sel(new Map([
      [idDone, { completionUnread: true, running: false }],
    ])),
    useWorkspaces: (sel: (s: unknown) => unknown) => sel(workspacesSnapshot),
    useCompletionLog: (sel: (s: unknown) => unknown) => sel({ entries: [] }),
    useRunClock: (sel: (s: unknown) => unknown) => sel(new Map()),
    useBoardView: (sel: (s: BoardViewState) => unknown) => sel(view),
    onOpenSession,
    onSelectBoardView,
    t,
  } as unknown as ProgressBoardPageProps
  return renderToStaticMarkup(createElement(ProgressBoardPage, props) as ReactNode)
}

describe('ProgressBoardPage URL-linked view', () => {
  const originalWindow = globalThis.window
  afterEach(() => {
    if (originalWindow === undefined) delete (globalThis as { window?: unknown }).window
    else globalThis.window = originalWindow
  })

  it('renders the controlled tab from useBoardView and card hrefs without board params', () => {
    globalThis.window = { location: { href: 'https://dsh.example/?progress=running' } } as unknown as Window & typeof globalThis
    const html = renderBoard({ tab: 'running', filter: 'all' })
    expect(lastTabs?.value).toBe('running')
    expect(html).toContain('data-value="running"')
    // Only the running card is shown on the Running tab.
    expect(html).toContain(`data-session-id="${idRunning}"`)
    expect(html).not.toContain(`data-session-id="${idDone}"`)
    const hrefMatch = html.match(/href="([^"]+)"/)
    expect(hrefMatch).not.toBeNull()
    const cardUrl = new URL((hrefMatch?.[1] ?? '').replace(/&amp;/g, '&'))
    expect(cardUrl.searchParams.has('progress')).toBe(false)
    expect(cardUrl.searchParams.get('session')).toBeTruthy()
  })

  it('calls onSelectBoardView on tab switch with the current filter', () => {
    globalThis.window = { location: { href: 'https://dsh.example/?progress=all' } } as unknown as Window & typeof globalThis
    const onSelect = vi.fn()
    renderBoard({ tab: 'all', filter: 'ungrouped' }, onSelect)
    lastTabs?.onChange('done')
    expect(onSelect).toHaveBeenCalledWith({ tab: 'done', filter: 'ungrouped' })
  })

  it('degrades a stale Workspace filter to all once workspaces are loaded', () => {
    globalThis.window = { location: { href: 'https://dsh.example/?progress=all&progressWs=gone' } } as unknown as Window & typeof globalThis
    const html = renderBoard({ tab: 'all', filter: 'deleted-workspace' })
    // Stale filter no longer filters everything out: running row still renders.
    expect(html).toContain(`data-session-id="${idRunning}"`)
    expect(html).toContain('value="all" selected=""')
  })
})

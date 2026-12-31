import { describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { SessionCard, type SessionCardProps } from '../src/client/SessionCard.tsx'
import type { BoardSession } from '../src/client/board-model.ts'

// Stub the ticking clock so SessionCard renders without mounting React hooks.
vi.mock('../src/client/relative-time.ts', () => ({
  elapsedPhrase: () => ({ kind: 'minutes', count: 5 }),
  relativePhrase: () => ({ kind: 'minutes', count: 3 }),
  useTickingNow: () => () => 1_700_000_000_000,
}))

const t = (key: string, params?: Record<string, unknown>): string =>
  params?.title !== undefined ? `${key}:${String(params.title)}` : key

const row: BoardSession = {
  id: 'session-1234aa-0000-4000-8000-000000000001' as BoardSession['id'],
  title: '等待审批的会话',
  workspaceId: undefined,
  pendingKind: 'approval',
  running: true,
  runningSubagents: 1,
  unread: false,
  startedAt: undefined,
  updatedAt: 1_699_999_820_000,
}

function renderCardElement(overrides: Partial<SessionCardProps> = {}) {
  const props: SessionCardProps = {
    row,
    href: 'https://dsh.example/?session=1234&title=%E7%AD%89%E5%BE%85%E5%AE%A1%E6%89%B9%E7%9A%84%E4%BC%9A%E8%AF%9D',
    workspaceLabel: '工作区A',
    unread: false,
    timePrefix: 'lastActive',
    onOpenSession: () => {},
    t: t as SessionCardProps['t'],
    ...overrides,
  }
  return SessionCard(props) as unknown as { type: string; props: Record<string, unknown> }
}

describe('SessionCard as an anchor link', () => {
  it('renders a real <a> with href, aria-label and session id (not a <button>)', () => {
    const tree = renderCardElement()
    expect(tree.type).toBe('a')
    expect(tree.props.href).toBe('https://dsh.example/?session=1234&title=%E7%AD%89%E5%BE%85%E5%AE%A1%E6%89%B9%E7%9A%84%E4%BC%9A%E8%AF%9D')
    expect(tree.props['data-session-id']).toBe(row.id)
    expect(tree.props.type).toBeUndefined()
    expect(String(tree.props['aria-label'])).toContain(row.title)
  })

  it('keeps the title text inside the anchor content for link-text readers', () => {
    const tree = renderCardElement()
    const seen: string[] = []
    const walk = (node: unknown): void => {
      if (typeof node === 'string') { seen.push(node); return }
      if (Array.isArray(node)) { node.forEach(walk); return }
      if (!node || typeof node !== 'object') return
      const children = (node as { props?: { children?: unknown } }).props?.children
      if (children !== undefined) walk(children)
    }
    walk((tree.props as { children?: ReactNode }).children)
    expect(seen).toContain(row.title)
  })

  it('opens in place on plain click and leaves modifier clicks to the browser', () => {
    const opened: string[] = []
    const tree = renderCardElement({ onOpenSession: (id) => { opened.push(String(id)) } })
    const onClick = tree.props.onClick as (event: { button: number; metaKey?: boolean; defaultPrevented: boolean; preventDefault(): void }) => void

    let prevented = false
    onClick({ button: 0, defaultPrevented: false, preventDefault() { prevented = true } })
    expect(prevented).toBe(true)
    expect(opened).toEqual([String(row.id)])

    let modPrevented = false
    onClick({ button: 0, metaKey: true, defaultPrevented: false, preventDefault() { modPrevented = true } })
    expect(modPrevented).toBe(false)
    expect(opened).toEqual([String(row.id)])
  })
})

import { describe, expect, it } from 'vitest'
import {
  buildSessionHref,
  handleSessionLinkClick,
  resolveSessionRef,
  sessionCore,
  shortSessionRef,
  type SessionLinkClickEvent,
} from '../src/client/session-link.ts'

const idA = 'session-1234aa-0000-4000-8000-000000000001'
const idB = 'session-1234bb-0000-4000-8000-000000000002'

describe('short session refs', () => {
  it('drops the session- prefix and keeps at least four core characters', () => {
    expect(sessionCore(idA)).toBe('1234aa-0000-4000-8000-000000000001')
    expect(sessionCore('plain-id')).toBe('plain-id')
    expect(shortSessionRef(idA, [idA])).toBe('1234')
    expect(shortSessionRef('session-ab', ['session-ab'])).toBe('ab')
  })

  it('extends only far enough to avoid a collision with another session', () => {
    expect(shortSessionRef(idA, [idA, idB])).toBe('1234a')
    expect(shortSessionRef(idB, [idA, idB])).toBe('1234b')
  })
})

describe('buildSessionHref', () => {
  it('builds ?session=&title= while preserving token and hash parameters', () => {
    const href = buildSessionHref('https://dsh.example/?token=abc#frag', idA, '复盘  DSH\n看板', [idA])
    const url = new URL(href)
    expect(url.origin).toBe('https://dsh.example')
    expect(url.searchParams.get('session')).toBe('1234')
    expect(url.searchParams.get('title')).toBe('复盘 DSH 看板')
    expect(url.searchParams.get('token')).toBe('abc')
    expect(url.hash).toBe('#frag')
  })

  it('overrides a stale session/title pair in the current address bar URL', () => {
    const href = buildSessionHref('https://dsh.example/?session=abcd&title=旧标题&token=t', idB, '新标题', [idA, idB])
    const url = new URL(href)
    expect(url.searchParams.get('session')).toBe('1234b')
    expect(url.searchParams.get('title')).toBe('新标题')
    expect(url.searchParams.get('token')).toBe('t')
  })

  it('omits title when empty and uses a full id for non session- prefixed ids', () => {
    const href = new URL(buildSessionHref('https://dsh.example/', 'custom-session-id', '   ', []))
    expect(href.searchParams.get('session')).toBe('cust')
    expect(href.searchParams.has('title')).toBe(false)
  })

  it('strips progress board params so card hrefs open the Session rather than the board', () => {
    const base = 'https://dsh.example/?progress=running&progressWs=ws-1&session=abcd&token=t'
    const url = new URL(buildSessionHref(base, idB, '目标会话', [idA, idB]))
    expect(url.searchParams.has('progress')).toBe(false)
    expect(url.searchParams.has('progressWs')).toBe(false)
    expect(url.searchParams.get('session')).toBe('1234b')
    expect(url.searchParams.get('title')).toBe('目标会话')
    expect(url.searchParams.get('token')).toBe('t')
  })
})

describe('resolveSessionRef', () => {
  it('resolves short core prefixes, full ids, and session- prefixed forms', () => {
    const all = [idA, idB]
    expect(resolveSessionRef('1234a', all)).toBe(idA)
    expect(resolveSessionRef('session-1234b', all)).toBe(idB)
    expect(resolveSessionRef(idA, all)).toBe(idA)
    expect(resolveSessionRef(sessionCore(idB), all)).toBe(idB)
    expect(resolveSessionRef(' 1234b ', all)).toBe(idB)
  })

  it('returns undefined for ambiguous or unknown references', () => {
    expect(resolveSessionRef('1234', [idA, idB])).toBeUndefined()
    expect(resolveSessionRef('deadbeef', [idA, idB])).toBeUndefined()
    expect(resolveSessionRef('   ', [idA])).toBeUndefined()
    expect(resolveSessionRef('1234a', [])).toBeUndefined()
  })
})

describe('handleSessionLinkClick', () => {
  const makeEvent = (over: Partial<SessionLinkClickEvent> = {}) => {
    let prevented = false
    const event: SessionLinkClickEvent = {
      defaultPrevented: false,
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      ...over,
      preventDefault() { prevented = true },
    }
    return { event, wasPrevented: () => prevented }
  }

  it('opens plain primary-button clicks in place and cancels full-page navigation', () => {
    const { event, wasPrevented } = makeEvent()
    let opened = 0
    handleSessionLinkClick(event, () => { opened += 1 })
    expect(wasPrevented()).toBe(true)
    expect(opened).toBe(1)
  })

  it('leaves modifier clicks and non-primary buttons to native <a> behavior', () => {
    for (const over of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { button: 2 }]) {
      const { event, wasPrevented } = makeEvent(over)
      let opened = 0
      handleSessionLinkClick(event, () => { opened += 1 })
      expect(wasPrevented()).toBe(false)
      expect(opened).toBe(0)
    }
  })
})

import { describe, expect, it } from 'vitest'
import {
  buildBoardHref,
  buildNonBoardHref,
  parseBoardLocation,
} from '../src/client/board-url.ts'

describe('board URL encoding', () => {
  it('treats URLs without progress param as Conversation URLs', () => {
    const parsed = parseBoardLocation('https://dsh.example/?session=abcd&title=Hi&token=t')
    expect(parsed.open).toBe(false)
    expect(parsed.view).toEqual({ tab: 'all', filter: 'all' })
  })

  it('round-trips every tab with default and Workspace filters', () => {
    for (const tab of ['all', 'running', 'done'] as const) {
      for (const filter of ['all', 'ungrouped', 'ws-123']) {
        const href = buildBoardHref('https://dsh.example/', { tab, filter })
        const parsed = parseBoardLocation(href)
        expect(parsed).toEqual({ open: true, view: { tab, filter } })
      }
    }
  })

  it('drops session/title on board URLs while preserving token and hash', () => {
    const href = buildBoardHref('https://dsh.example/?session=abcd&title=Old&token=t#frag', {
      tab: 'done',
      filter: 'ungrouped',
    })
    const url = new URL(href)
    expect(url.searchParams.get('progress')).toBe('done')
    expect(url.searchParams.get('progressWs')).toBe('ungrouped')
    expect(url.searchParams.has('session')).toBe(false)
    expect(url.searchParams.has('title')).toBe(false)
    expect(url.searchParams.get('token')).toBe('t')
    expect(url.hash).toBe('#frag')
  })

  it('omits progressWs for the all filter and parses empty filter as all', () => {
    const href = buildBoardHref('https://dsh.example/', { tab: 'all', filter: 'all' })
    expect(new URL(href).searchParams.has('progressWs')).toBe(false)
    expect(parseBoardLocation('https://dsh.example/?progress=all&progressWs=').view.filter).toBe('all')
  })

  it('accepts legacy progress=1/true as all and rejects unrelated values', () => {
    expect(parseBoardLocation('https://dsh.example/?progress=1')).toEqual({
      open: true,
      view: { tab: 'all', filter: 'all' },
    })
    expect(parseBoardLocation('https://dsh.example/?progress=true').open).toBe(true)
    expect(parseBoardLocation('https://dsh.example/?progress=something-else').open).toBe(false)
  })

  it('strips only board params in buildNonBoardHref', () => {
    const out = buildNonBoardHref('https://dsh.example/?progress=running&progressWs=ws1&session=abcd&token=t')
    const url = new URL(out)
    expect(url.searchParams.has('progress')).toBe(false)
    expect(url.searchParams.has('progressWs')).toBe(false)
    expect(url.searchParams.get('session')).toBe('abcd')
    expect(url.searchParams.get('token')).toBe('t')
  })
})

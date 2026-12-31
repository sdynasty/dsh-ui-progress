/**
 * URL encoding for progress-board navigation and browser history.
 *
 * A board URL carries `progress=<all|running|done>` plus an optional
 * `progressWs=<workspaceId|ungrouped>` filter. Board URLs deliberately drop
 * `session` and `title` so the address bar names what is actually on screen and
 * `dsh-session-title-link` does not treat a reloaded board link as a session
 * deep link. Unrelated query parameters (such as `token`) and the fragment are
 * preserved.
 */

export type BoardTab = 'all' | 'running' | 'done'

/** Progress-board view selection persisted in the URL and history stack. */
export interface BoardViewState {
  readonly tab: BoardTab
  /** `'all'`, `'ungrouped'`, or a Workspace registry id. */
  readonly filter: string
}

/** Query parameter selecting an open progress board and its tab. */
export const BOARD_TAB_PARAM = 'progress'
/** Query parameter carrying a non-default Workspace filter. */
export const BOARD_FILTER_PARAM = 'progressWs'

const BOARD_TABS: readonly BoardTab[] = ['all', 'running', 'done']

/** Default board view when no tab/filter is encoded in the URL. */
export const DEFAULT_BOARD_VIEW: BoardViewState = { tab: 'all', filter: 'all' }

/** Parsed board state from one URL. */
export interface BoardLocation {
  /** Whether this URL addresses the progress board rather than the Conversation. */
  readonly open: boolean
  readonly view: BoardViewState
}

function isBoardTab(value: string): value is BoardTab {
  return (BOARD_TABS as readonly string[]).includes(value)
}

/**
 * Parse a URL into its progress-board state.
 * @param href - absolute or root-relative URL.
 * @returns `open: true` only for recognized board URLs (`progress=all|running|done`
 * or legacy `progress=1`/`progress=true`); `progress` with an unrelated value
 * leaves the Conversation untouched.
 */
export function parseBoardLocation(href: string): BoardLocation {
  const url = new URL(href, 'https://dsh.local/')
  const rawTab = url.searchParams.get(BOARD_TAB_PARAM)
  if (rawTab === null) return { open: false, view: DEFAULT_BOARD_VIEW }
  let tab: BoardTab
  if (rawTab === '1' || rawTab === 'true' || rawTab === '') tab = 'all'
  else if (isBoardTab(rawTab)) tab = rawTab
  else return { open: false, view: DEFAULT_BOARD_VIEW }
  const rawFilter = url.searchParams.get(BOARD_FILTER_PARAM)
  const filter = rawFilter === null || rawFilter.trim() === '' || rawFilter === 'all'
    ? 'all'
    : rawFilter
  return { open: true, view: { tab, filter } }
}

/**
 * Build a board URL dropping `session`/`title` and keeping unrelated parameters.
 * @param baseHref - URL to derive query parameters and fragment from.
 * @param view - tab and Workspace filter to encode.
 * @returns absolute URL string.
 */
export function buildBoardHref(baseHref: string, view: BoardViewState): string {
  const url = new URL(baseHref, 'https://dsh.local/')
  url.searchParams.set(BOARD_TAB_PARAM, view.tab)
  if (view.filter === 'all' || view.filter === '') url.searchParams.delete(BOARD_FILTER_PARAM)
  else url.searchParams.set(BOARD_FILTER_PARAM, view.filter)
  url.searchParams.delete('session')
  url.searchParams.delete('title')
  return url.toString()
}

/**
 * Remove board parameters from a URL without touching `session`/`title`.
 * @param baseHref - URL to strip board markers from.
 * @returns absolute URL string.
 */
export function buildNonBoardHref(baseHref: string): string {
  const url = new URL(baseHref, 'https://dsh.local/')
  url.searchParams.delete(BOARD_TAB_PARAM)
  url.searchParams.delete(BOARD_FILTER_PARAM)
  return url.toString()
}

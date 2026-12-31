# dsh-ui-progress — Session Progress Board for DeepSeek Harness

English · [简体中文](README.md)

[![npm](https://img.shields.io/npm/v/dsh-ui-progress)](https://www.npmjs.com/package/dsh-ui-progress)
[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)

A cross-workspace session progress board for the [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) web GUI. Adds a **Progress** entry to the sidebar — its badge counts sessions needing attention (running + unviewed completions) — opening a full-page board with **All** (default: running + unviewed completions only), **Running**, and **Done** sections, plus a workspace filter.

![The progress board: running sessions, one awaiting approval, and an unviewed completion](screenshots/board.png)

## What you get

- **Running** — every top-level session with live work. Sessions waiting on you (approval / question / plan review) sort first with an amber warning. Cards show the workspace chip, running-subagent count, and the elapsed run time (ticking live; runs already in progress when the plugin loads count from that load).
- **Done** — sessions that finished while unselected stay on top until viewed (green marker); everything else flows into **Recently completed** (newest first, 10 shown with a *Show more* toggle).
- **Three-tone badge** — blue: work running only; green: unviewed completions waiting; amber: a session is waiting on you (highest priority).
- **Workspace filter** — one dropdown filters every section (including an *Ungrouped* bucket). It is a filter, not a third tab: the native sidebar already owns workspace-grouped browsing.
- Each card is a real `<a href>` link (`?session=<short-session-id>&title=<title>`, matching the default `dsh-session-title-link` URL format with no board `progress` param): plain left-click opens the session in place (`ctx.uiWorkspace.openSession`, no page reload); middle-click, Ctrl/Cmd/Shift-click, the browser's "Open Link in New Tab" menu item, and link-aware browser extensions (such as Vimium hints) treat it as a native link.
- **URL & browser Back/Forward sync** — the sidebar Progress entry, tab switches, the Workspace filter, and session cards all update the address bar and push real browser history, so the mouse Back button works naturally (see below).

## URL and browser Back/Forward

| Action | Address bar | History |
|---|---|---|
| Click sidebar **Progress** entry | `?progress=<tab>` (e.g. `?progress=all`, or last selected tab) | `pushState` |
| Switch **All / Running / Done** | `progress` becomes `all` / `running` / `done` | `pushState` |
| Change Workspace filter | Writes `progressWs=<workspaceId\|ungrouped>` (omitted for `all`) | `pushState` |
| Left-click a card (or a sidebar session while on the board) | Clean `?session=<short-id>&title=<title>` (no `progress` params) | `pushState` |

- After opening a session from the board, pressing the **mouse Back button** (or browser Back / `Alt+←`) returns to the board with its exact tab and Workspace filter restored; further Backs step through earlier board states and back to the session you started from. Mouse Forward works symmetrically.
- Opening or refreshing `?progress=running` directly lands on the board at that tab — shareable and bookmarkable. Unrelated query params (`token`) and the hash are preserved.
- Coexists with `dsh-session-title-link`: its `replaceState` writes never create extra history entries, and a valid `progress` parameter always wins over `session` when deciding whether to show the board (on refresh and on Back/Forward).

Everything derives from root framework snapshots (`useSessions` / `useSessionStatus` / `useWorkspaces`) through a single pure projection (`deriveBoard`), so the badge and the page can never disagree. Completion history is viewing state persisted to `localStorage` (capped at 50 entries / 30 days), as are run-start instants so reloads keep elapsed times honest, pruned when a session is archived or forgotten by the host.

## Install

**From npm (recommended)** — search `dsh-ui-progress` in the DeepSeek Harness plugin market, or via CLI:

```sh
dsh plugin --profile desktop add dsh-ui-progress
```

**From source** — clone and link:

```sh
git clone https://github.com/sdynasty/dsh-ui-progress.git
dsh plugin --profile desktop add link:<absolute path of the clone>
```

Refresh the web UI after installing; the **Progress** icon appears in the sidebar.

## Known limitations

- No todo/goal progress bars on cards yet: those facts are session-scoped and need a new `SessionProjectionMap` member on the host to reach a root-scope panel — the intended follow-up seam.
- Completion history lives in the browser's `localStorage`: it does not follow you across devices, and completions that happen while the client is closed are backfilled as *unviewed* at next launch.
- Pending-interaction kinds beyond `approval` / `question` / `plan-review` fall back to a generic "Action needed" label.
- Card `href`s use `?session=...&title=...` query parameters (board `progress` params stripped). Opening in place (plain click) needs nothing else; opening a card link in a **new tab** and landing on that exact session requires [`dsh-session-title-link`](https://github.com/ramwin/dsh-session-title-link) to resolve the deep link (without it, a new tab opens the DSH home view without selecting that session). The board's own `?progress=...` links work without that plugin.

## Development

`src/` and `tests/` hold the full TypeScript + React sources, written to the dsh client-plugin conventions. `lib/` is the prebuilt artifact — no build is needed to install or use the plugin. To rebuild after changing the sources, see [BUILD.md](BUILD.md). The only externals of `lib/client.js` are host-baseline modules (`react`, `react/jsx-runtime`, `@deepseek-ai/dsh-client-ui-primitives`).

Issues and suggestions: [GitHub Issues](https://github.com/sdynasty/dsh-ui-progress/issues).

## License

[MIT](LICENSE) © sdynasty

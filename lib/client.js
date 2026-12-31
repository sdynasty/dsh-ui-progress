window.__ModuleLoader__.load({
	id: "dsh-ui-progress",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.ts
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);

// src/client/board-url.ts
var BOARD_TAB_PARAM = "progress";
var BOARD_FILTER_PARAM = "progressWs";
var BOARD_TABS = ["all", "running", "done"];
var DEFAULT_BOARD_VIEW = { tab: "all", filter: "all" };
function isBoardTab(value) {
  return BOARD_TABS.includes(value);
}
function parseBoardLocation(href) {
  const url = new URL(href, "https://dsh.local/");
  const rawTab = url.searchParams.get(BOARD_TAB_PARAM);
  if (rawTab === null) return { open: false, view: DEFAULT_BOARD_VIEW };
  let tab;
  if (rawTab === "1" || rawTab === "true" || rawTab === "") tab = "all";
  else if (isBoardTab(rawTab)) tab = rawTab;
  else return { open: false, view: DEFAULT_BOARD_VIEW };
  const rawFilter = url.searchParams.get(BOARD_FILTER_PARAM);
  const filter = rawFilter === null || rawFilter.trim() === "" || rawFilter === "all" ? "all" : rawFilter;
  return { open: true, view: { tab, filter } };
}
function buildBoardHref(baseHref, view) {
  const url = new URL(baseHref, "https://dsh.local/");
  url.searchParams.set(BOARD_TAB_PARAM, view.tab);
  if (view.filter === "all" || view.filter === "") url.searchParams.delete(BOARD_FILTER_PARAM);
  else url.searchParams.set(BOARD_FILTER_PARAM, view.filter);
  url.searchParams.delete("session");
  url.searchParams.delete("title");
  return url.toString();
}
function buildNonBoardHref(baseHref) {
  const url = new URL(baseHref, "https://dsh.local/");
  url.searchParams.delete(BOARD_TAB_PARAM);
  url.searchParams.delete(BOARD_FILTER_PARAM);
  return url.toString();
}

// src/client/session-link.ts
var SESSION_ID_MARKER_PREFIX = "session-";
var MIN_SHORT_SESSION_ID_LENGTH = 4;
function sessionCore(sessionId) {
  return sessionId.startsWith(SESSION_ID_MARKER_PREFIX) ? sessionId.slice(SESSION_ID_MARKER_PREFIX.length) : sessionId;
}
function shortSessionRef(sessionId, allSessionIds) {
  const core = sessionCore(sessionId);
  if (core === "") return sessionId;
  const ids = [];
  for (const id of allSessionIds) {
    if (id !== "" && !ids.includes(id)) ids.push(id);
  }
  if (!ids.includes(sessionId)) ids.push(sessionId);
  const others = ids.filter((id) => id !== sessionId).map(sessionCore);
  for (let length = Math.min(MIN_SHORT_SESSION_ID_LENGTH, core.length); length <= core.length; length += 1) {
    const candidate = core.slice(0, length);
    if (!others.some((other) => other.startsWith(candidate))) return candidate;
  }
  return sessionId;
}
function buildSessionHref(baseHref, sessionId, title, allSessionIds) {
  const url = new URL(baseHref);
  url.searchParams.delete(BOARD_TAB_PARAM);
  url.searchParams.delete(BOARD_FILTER_PARAM);
  url.searchParams.set("session", shortSessionRef(sessionId, allSessionIds));
  const cleanTitle = title.replace(/\s+/gu, " ").trim();
  if (cleanTitle !== "") url.searchParams.set("title", cleanTitle);
  else url.searchParams.delete("title");
  return url.toString();
}
function resolveSessionRef(ref, allSessionIds) {
  const raw = ref.trim();
  if (raw === "") return void 0;
  const ids = [];
  for (const id of allSessionIds) {
    if (id !== "" && !ids.includes(id)) ids.push(id);
  }
  if (ids.length === 0) return void 0;
  const idSet = new Set(ids);
  const tokens = /* @__PURE__ */ new Set([raw]);
  if (raw.startsWith(SESSION_ID_MARKER_PREFIX) && raw.length > SESSION_ID_MARKER_PREFIX.length) {
    tokens.add(raw.slice(SESSION_ID_MARKER_PREFIX.length));
  }
  const coreCounts = /* @__PURE__ */ new Map();
  for (const id of ids) {
    const core = sessionCore(id);
    coreCounts.set(core, (coreCounts.get(core) ?? 0) + 1);
  }
  for (const token of tokens) {
    if (idSet.has(token)) return token;
    if ((coreCounts.get(token) ?? 0) > 1) return void 0;
  }
  for (const id of ids) {
    const core = sessionCore(id);
    if (tokens.has(core) && (coreCounts.get(core) ?? 0) === 1) return id;
  }
  let match;
  for (const token of tokens) {
    if (token === "") continue;
    for (const id of ids) {
      if (!sessionCore(id).startsWith(token) && !id.startsWith(token)) continue;
      if (match !== void 0 && match !== id) return void 0;
      match = id;
    }
  }
  return match;
}
function handleSessionLinkClick(event, onOpenInPlace) {
  if (event.defaultPrevented || event.button !== void 0 && event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  onOpenInPlace();
}

// src/client/board-history.ts
function findMainSession(list) {
  const isMain = (summary) => summary !== void 0 && (summary.retainedBy?.mainView ?? 0) > 0;
  for (const id of list.ids) {
    const summary = list.byId[id];
    if (isMain(summary)) return summary;
  }
  for (const summary of Object.values(list.byId)) {
    if (isMain(summary)) return summary;
  }
  return void 0;
}
function relativeOf(href) {
  const url = new URL(href, "https://dsh.local/");
  return `${url.pathname}${url.search}${url.hash}`;
}
function sameView(left, right) {
  return left.tab === right.tab && left.filter === right.filter;
}
function createBoardHistory(deps) {
  const { env } = deps;
  let view = parseBoardLocation(env.getHref()).view;
  const listeners = /* @__PURE__ */ new Set();
  let started = false;
  let disposed = false;
  let applyingUrl = false;
  let initialBoardGuard = false;
  let guardStartedAt = 0;
  let guardTimer;
  let reassertTimer;
  let releaseApplyingTimer;
  let disposePop;
  let disposePanel;
  const publish = () => {
    for (const listener of [...listeners]) listener();
  };
  const setView = (next) => {
    if (sameView(view, next)) return;
    view = next;
    publish();
  };
  const pushIfChanged = (absoluteHref) => {
    const next = relativeOf(absoluteHref);
    if (next === relativeOf(env.getHref())) return;
    env.pushState(next);
  };
  const replaceIfChanged = (absoluteHref) => {
    const next = relativeOf(absoluteHref);
    if (next === relativeOf(env.getHref())) return;
    env.replaceState(next);
  };
  const safeSelectPanel = (id) => {
    const previous = applyingUrl;
    applyingUrl = true;
    try {
      deps.selectPanel(id);
    } catch {
    } finally {
      applyingUrl = previous;
    }
  };
  const scheduleReassert = () => {
    if (reassertTimer !== void 0 || disposed) return;
    reassertTimer = env.setTimeout(() => {
      reassertTimer = void 0;
      if (disposed || !initialBoardGuard) return;
      if (parseBoardLocation(env.getHref()).open && deps.getActivePanel() !== deps.panelId) {
        safeSelectPanel(deps.panelId);
      }
    }, 0);
  };
  const pushNonBoardUrl = (toConversation) => {
    const currentHref = env.getHref();
    if (toConversation) {
      const list = deps.getSessions();
      const main = findMainSession(list);
      if (main !== void 0) {
        pushIfChanged(buildSessionHref(currentHref, main.id, main.displayTitle, list.ids));
        return;
      }
    }
    pushIfChanged(buildNonBoardHref(currentHref));
  };
  const onPanelChange = () => {
    if (disposed || applyingUrl) return;
    const active = deps.getActivePanel();
    if (active === deps.panelId) {
      if (!parseBoardLocation(env.getHref()).open) {
        pushIfChanged(buildBoardHref(env.getHref(), view));
      }
      return;
    }
    if (!parseBoardLocation(env.getHref()).open) return;
    if (initialBoardGuard) {
      scheduleReassert();
      return;
    }
    pushNonBoardUrl(active === null);
  };
  const applyUrlToUi = () => {
    const href = env.getHref();
    const parsed = parseBoardLocation(href);
    applyingUrl = true;
    if (releaseApplyingTimer !== void 0) {
      env.clearTimeout(releaseApplyingTimer);
      releaseApplyingTimer = void 0;
    }
    if (parsed.open) {
      setView(parsed.view);
      replaceIfChanged(buildBoardHref(href, parsed.view));
      safeSelectPanel(deps.panelId);
    } else {
      const ref = new URL(href, "https://dsh.local/").searchParams.get("session");
      const list = deps.getSessions();
      const targetId = ref === null ? void 0 : resolveSessionRef(ref, list.ids);
      if (targetId !== void 0) {
        const main = findMainSession(list);
        if (main?.id !== targetId) {
          try {
            deps.beginNavigation?.();
            deps.openSession(targetId);
          } catch {
          }
        }
      }
      safeSelectPanel(null);
    }
    releaseApplyingTimer = env.setTimeout(() => {
      releaseApplyingTimer = void 0;
      applyingUrl = false;
    }, 0);
  };
  const onPopState = () => {
    if (disposed) return;
    initialBoardGuard = false;
    if (guardTimer !== void 0) {
      env.clearTimeout(guardTimer);
      guardTimer = void 0;
    }
    if (reassertTimer !== void 0) {
      env.clearTimeout(reassertTimer);
      reassertTimer = void 0;
    }
    applyUrlToUi();
  };
  const settleInitialGuard = () => {
    if (disposed || !initialBoardGuard) return;
    const elapsed = Date.now() - guardStartedAt;
    if (deps.getSessions().phase === "ready" || elapsed >= 1e4) {
      guardTimer = env.setTimeout(() => {
        guardTimer = void 0;
        if (disposed || !initialBoardGuard) return;
        if (parseBoardLocation(env.getHref()).open && deps.getActivePanel() !== deps.panelId) {
          safeSelectPanel(deps.panelId);
        }
        initialBoardGuard = false;
      }, 50);
      return;
    }
    guardTimer = env.setTimeout(settleInitialGuard, 100);
  };
  return {
    source: {
      getSnapshot: () => view,
      subscribe: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      }
    },
    start() {
      if (started || disposed) return;
      started = true;
      disposePop = env.onPopState(onPopState);
      disposePanel = deps.subscribePanel(onPanelChange);
      const initial = parseBoardLocation(env.getHref());
      if (initial.open) {
        view = initial.view;
        replaceIfChanged(buildBoardHref(env.getHref(), view));
        initialBoardGuard = true;
        guardStartedAt = Date.now();
        safeSelectPanel(deps.panelId);
        settleInitialGuard();
      }
    },
    selectView(next) {
      if (disposed) return;
      initialBoardGuard = false;
      applyingUrl = false;
      if (sameView(view, next)) return;
      if (deps.getActivePanel() === deps.panelId) pushIfChanged(buildBoardHref(env.getHref(), next));
      setView(next);
    },
    openSessionFromBoard(id) {
      if (disposed) return;
      initialBoardGuard = false;
      applyingUrl = false;
      deps.openSession(id);
      if (!disposed && parseBoardLocation(env.getHref()).open && deps.getActivePanel() !== deps.panelId) {
        pushNonBoardUrl(deps.getActivePanel() === null);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      disposePop?.();
      disposePanel?.();
      if (guardTimer !== void 0) env.clearTimeout(guardTimer);
      if (reassertTimer !== void 0) env.clearTimeout(reassertTimer);
      if (releaseApplyingTimer !== void 0) env.clearTimeout(releaseApplyingTimer);
      listeners.clear();
    }
  };
}

// src/client/board-model.ts
function workspaceOfSession(items, sessionId) {
  return items.find((workspace) => workspace.sessionIds.includes(sessionId))?.workspaceId;
}
function deriveBoard(list, statuses, workspaces, runStarts) {
  const archived = new Set(workspaces.archivedSessionIds);
  const runningChildren = /* @__PURE__ */ new Map();
  for (const summary of Object.values(list.byId)) {
    if (summary.parentId === void 0) continue;
    const childRunning = statuses.get(summary.id)?.running ?? summary.running;
    if (childRunning) {
      runningChildren.set(summary.parentId, (runningChildren.get(summary.parentId) ?? 0) + 1);
    }
  }
  const rows = [];
  for (const id of list.ids) {
    const summary = list.byId[id];
    if (summary === void 0 || summary.blank || summary.origin === "subagent") continue;
    if (archived.has(id)) continue;
    const status = statuses.get(id);
    const pendingKind = status?.pendingInteraction?.kind;
    const running2 = pendingKind !== void 0 || (status?.running ?? summary.running);
    const unread = status?.completionUnread === true;
    if (!running2 && !unread) continue;
    rows.push({
      id,
      title: summary.displayTitle,
      workspaceId: workspaceOfSession(workspaces.items, id),
      pendingKind,
      running: running2,
      runningSubagents: runningChildren.get(id) ?? 0,
      unread,
      startedAt: running2 ? runStarts?.get(id) : void 0,
      updatedAt: summary.updatedAt
    });
  }
  const running = rows.filter((row) => row.running).sort((left, right) => {
    const pendingDelta = Number(right.pendingKind !== void 0) - Number(left.pendingKind !== void 0);
    return pendingDelta !== 0 ? pendingDelta : right.updatedAt - left.updatedAt;
  });
  const unreadDone = rows.filter((row) => !row.running && row.unread).sort((left, right) => right.updatedAt - left.updatedAt);
  const pending = running.filter((row) => row.pendingKind !== void 0).length;
  return {
    running,
    unreadDone,
    counts: {
      running: running.length,
      pending,
      unreadDone: unreadDone.length,
      badge: running.length + unreadDone.length
    }
  };
}

// src/client/completion-log.ts
var COMPLETION_LOG_STORAGE_KEY = "dsh.ui-progress.completion-log.v1";
var MAX_ENTRIES = 50;
var MAX_AGE_MS = 30 * 24 * 60 * 60 * 1e3;
function isEntry(value) {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value;
  return typeof candidate.sessionId === "string" && typeof candidate.completedAt === "number" && typeof candidate.title === "string";
}
function readPersisted(storage) {
  if (storage === void 0) return [];
  try {
    const parsed = JSON.parse(storage.getItem(COMPLETION_LOG_STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isEntry) : [];
  } catch (error) {
    console.warn("ui-progress: ignoring unreadable completion log", error);
    return [];
  }
}
function createCompletionLog(storage = typeof localStorage === "undefined" ? void 0 : localStorage, now = () => Date.now()) {
  let entries = readPersisted(storage);
  let snapshot = { entries };
  const listeners = /* @__PURE__ */ new Set();
  const publish = (next) => {
    entries = next;
    snapshot = { entries };
    if (storage !== void 0) {
      try {
        storage.setItem(COMPLETION_LOG_STORAGE_KEY, JSON.stringify(entries));
      } catch (error) {
        console.warn("ui-progress: could not persist the completion log", error);
      }
    }
    for (const listener of listeners) listener();
  };
  return {
    source: {
      getSnapshot: () => snapshot,
      subscribe: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      }
    },
    observe(list, statuses, workspaces) {
      const archived = new Set(workspaces.archivedSessionIds);
      const cutoff = now() - MAX_AGE_MS;
      let next = entries.filter((entry) => entry.completedAt >= cutoff && !archived.has(entry.sessionId) && (list.phase !== "ready" || list.byId[entry.sessionId] !== void 0));
      let changed = next.length !== entries.length;
      const fresh = [];
      for (const id of list.ids) {
        if (archived.has(id)) continue;
        if (statuses.get(id)?.completionUnread !== true) continue;
        const summary = list.byId[id];
        if (summary === void 0 || summary.origin === "subagent") continue;
        const existing = next.find((entry) => entry.sessionId === id);
        if (existing !== void 0 && summary.updatedAt <= existing.completedAt) continue;
        if (existing !== void 0) {
          next = next.filter((entry) => entry.sessionId !== id);
          changed = true;
        }
        fresh.push({
          sessionId: id,
          completedAt: now(),
          title: summary.displayTitle,
          workspaceId: workspaceOfSession(workspaces.items, id)
        });
      }
      if (fresh.length > 0) {
        fresh.sort((left, right) => (list.byId[right.sessionId]?.updatedAt ?? 0) - (list.byId[left.sessionId]?.updatedAt ?? 0));
        next = [...fresh, ...next];
        changed = true;
      }
      if (!changed) return;
      publish(next.slice(0, MAX_ENTRIES));
    }
  };
}

// src/client/run-clock.ts
var RUN_CLOCK_STORAGE_KEY = "dsh.ui-progress.run-clock.v1";
function isEntry2(value) {
  return Array.isArray(value) && value.length === 2 && typeof value[0] === "string" && typeof value[1] === "number";
}
function readPersisted2(storage) {
  if (storage === void 0) return [];
  try {
    const parsed = JSON.parse(storage.getItem(RUN_CLOCK_STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isEntry2) : [];
  } catch (error) {
    console.warn("ui-progress: ignoring unreadable run clock", error);
    return [];
  }
}
function createRunClock(storage = typeof localStorage === "undefined" ? void 0 : localStorage, now = () => Date.now()) {
  let entries = new Map(readPersisted2(storage));
  const listeners = /* @__PURE__ */ new Set();
  const publish = (next) => {
    entries = next;
    if (storage !== void 0) {
      try {
        storage.setItem(RUN_CLOCK_STORAGE_KEY, JSON.stringify([...next]));
      } catch (error) {
        console.warn("ui-progress: could not persist the run clock", error);
      }
    }
    for (const listener of listeners) listener();
  };
  return {
    source: {
      getSnapshot: () => entries,
      subscribe: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      }
    },
    observe(list, statuses) {
      let next;
      const edit = () => {
        next ??= new Map(entries);
        return next;
      };
      for (const id of list.ids) {
        const summary = list.byId[id];
        if (summary === void 0 || summary.blank || summary.origin === "subagent") continue;
        const status = statuses.get(id);
        const running = status?.pendingInteraction !== void 0 || (status?.running ?? summary.running);
        if (running && !entries.has(id) && !next?.has(id)) {
          edit().set(id, now());
        } else if (!running && (entries.has(id) || next?.has(id) === true)) {
          edit().delete(id);
        }
      }
      if (list.phase === "ready") {
        for (const id of (next ?? entries).keys()) {
          if (list.byId[id] === void 0) edit().delete(id);
        }
      }
      if (next !== void 0) publish(next);
    }
  };
}

// src/client/locales.ts
var NS = "progress";
var zh = {
  "panel.label": "\u8FDB\u5EA6\u770B\u677F",
  "panel.badge.one": "{count} \u4E2A\u4F1A\u8BDD\u9700\u8981\u5173\u6CE8",
  "panel.badge.other": "{count} \u4E2A\u4F1A\u8BDD\u9700\u8981\u5173\u6CE8",
  "page.title": "\u8FDB\u5EA6\u770B\u677F",
  "page.hint": "\u6240\u6709\u5DE5\u4F5C\u7A7A\u95F4\u7684\u4F1A\u8BDD\u8FDB\u5EA6\u4E00\u89C8",
  "tabs.aria": "\u4F1A\u8BDD\u72B6\u6001\u5206\u680F",
  "tabs.all": "\u5168\u90E8",
  "tabs.running": "\u8FDB\u884C\u4E2D",
  "tabs.done": "\u5DF2\u5B8C\u6210",
  "group.running": "\u8FDB\u884C\u4E2D",
  "filter.aria": "\u6309\u5DE5\u4F5C\u7A7A\u95F4\u7B5B\u9009",
  "filter.all": "\u5168\u90E8\u5DE5\u4F5C\u7A7A\u95F4",
  "filter.ungrouped": "\u672A\u5206\u7EC4",
  "status.pending.approval": "\u7B49\u5F85\u5BA1\u6279",
  "status.pending.question": "\u7B49\u5F85\u56DE\u7B54",
  "status.pending.plan-review": "\u7B49\u5F85\u8BA1\u5212\u8BC4\u5BA1",
  "status.pending.other": "\u7B49\u5F85\u5904\u7406",
  "meta.subagents.one": "{count} \u4E2A\u5B50\u4EE3\u7406\u8FD0\u884C\u4E2D",
  "meta.subagents.other": "{count} \u4E2A\u5B50\u4EE3\u7406\u8FD0\u884C\u4E2D",
  "meta.lastActive.justNow": "\u521A\u521A\u6D3B\u8DC3",
  "meta.lastActive.minutes": "{count} \u5206\u949F\u524D\u6D3B\u8DC3",
  "meta.lastActive.hours": "{count} \u5C0F\u65F6\u524D\u6D3B\u8DC3",
  "meta.lastActive.days": "{count} \u5929\u524D\u6D3B\u8DC3",
  "meta.completedAt.justNow": "\u521A\u521A\u5B8C\u6210",
  "meta.elapsed.justNow": "\u521A\u521A\u542F\u52A8",
  "meta.elapsed.minutes": "\u5DF2\u8FD0\u884C {count} \u5206\u949F",
  "meta.elapsed.hours": "\u5DF2\u8FD0\u884C {count} \u5C0F\u65F6",
  "meta.elapsed.hoursMinutes": "\u5DF2\u8FD0\u884C {hours} \u5C0F\u65F6 {minutes} \u5206",
  "meta.elapsed.days": "\u5DF2\u8FD0\u884C {count} \u5929",
  "meta.elapsed.daysHours": "\u5DF2\u8FD0\u884C {days} \u5929 {hours} \u5C0F\u65F6",
  "meta.completedAt.minutes": "{count} \u5206\u949F\u524D\u5B8C\u6210",
  "meta.completedAt.hours": "{count} \u5C0F\u65F6\u524D\u5B8C\u6210",
  "meta.completedAt.days": "{count} \u5929\u524D\u5B8C\u6210",
  "group.unread": "\u672A\u67E5\u770B",
  "group.recent": "\u6700\u8FD1\u5B8C\u6210",
  "done.showMore": "\u663E\u793A\u66F4\u591A\uFF08{count}\uFF09",
  "done.showLess": "\u6536\u8D77",
  "empty.running": "\u5F53\u524D\u6CA1\u6709\u8FDB\u884C\u4E2D\u7684\u4F1A\u8BDD",
  "empty.done": "\u8FD8\u6CA1\u6709\u5DF2\u5B8C\u6210\u7684\u4F1A\u8BDD",
  "empty.all": "\u6682\u65E0\u8FDB\u884C\u4E2D\u6216\u672A\u67E5\u770B\u7684\u5DF2\u5B8C\u6210\u4F1A\u8BDD",
  "card.open": "\u6253\u5F00\u4F1A\u8BDD\uFF1A{title}"
};
var en = {
  "panel.label": "Progress",
  "panel.badge.one": "{count} session needs attention",
  "panel.badge.other": "{count} sessions need attention",
  "page.title": "Progress Board",
  "page.hint": "Session progress across every workspace",
  "tabs.aria": "Session status sections",
  "tabs.running": "Running",
  "tabs.done": "Done",
  "tabs.all": "All",
  "group.running": "Running",
  "filter.aria": "Filter by workspace",
  "filter.all": "All workspaces",
  "filter.ungrouped": "Ungrouped",
  "status.pending.approval": "Approval needed",
  "status.pending.question": "Question pending",
  "status.pending.plan-review": "Plan review pending",
  "status.pending.other": "Action needed",
  "meta.subagents.one": "{count} subagent running",
  "meta.subagents.other": "{count} subagents running",
  "meta.lastActive.justNow": "active just now",
  "meta.lastActive.minutes": "active {count}m ago",
  "meta.lastActive.hours": "active {count}h ago",
  "meta.lastActive.days": "active {count}d ago",
  "meta.completedAt.justNow": "completed just now",
  "meta.elapsed.justNow": "just started",
  "meta.elapsed.minutes": "running for {count}m",
  "meta.elapsed.hours": "running for {count}h",
  "meta.elapsed.hoursMinutes": "running for {hours}h {minutes}m",
  "meta.elapsed.days": "running for {count}d",
  "meta.elapsed.daysHours": "running for {days}d {hours}h",
  "meta.completedAt.minutes": "completed {count}m ago",
  "meta.completedAt.hours": "completed {count}h ago",
  "meta.completedAt.days": "completed {count}d ago",
  "group.unread": "Unviewed",
  "group.recent": "Recently completed",
  "done.showMore": "Show more ({count})",
  "done.showLess": "Show less",
  "empty.running": "No sessions are running right now",
  "empty.done": "No completed sessions yet",
  "empty.all": "No running sessions or unviewed completions",
  "card.open": "Open session: {title}"
};

// src/client/ProgressBoardPage.tsx
var import_react2 = require("react");
var import_dsh_client_ui_primitives2 = require("@deepseek-ai/dsh-client-ui-primitives");

// ../../../node_modules/.pnpm/clsx@2.1.1/node_modules/clsx/dist/clsx.mjs
function r(e) {
  var t, f, n = "";
  if ("string" == typeof e || "number" == typeof e) n += e;
  else if ("object" == typeof e) if (Array.isArray(e)) {
    var o = e.length;
    for (t = 0; t < o; t++) e[t] && (f = r(e[t])) && (n && (n += " "), n += f);
  } else for (f in e) e[f] && (n && (n += " "), n += f);
  return n;
}
function clsx() {
  for (var e, t, f = 0, n = "", o = arguments.length; f < o; f++) (e = arguments[f]) && (t = r(e)) && (n && (n += " "), n += t);
  return n;
}
var clsx_default = clsx;

// src/client/SessionCard.tsx
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");

// src/client/relative-time.ts
var import_react = require("react");
function useTickingNow(intervalMs = 3e4) {
  const [, bump] = (0, import_react.useReducer)((tick) => tick + 1, 0);
  (0, import_react.useEffect)(() => {
    const timer = setInterval(bump, intervalMs);
    return () => {
      clearInterval(timer);
    };
  }, [intervalMs]);
  return () => Date.now();
}
function relativePhrase(then, now) {
  const elapsed = Math.max(0, now - then);
  const minutes = Math.floor(elapsed / 6e4);
  if (minutes < 1) return { kind: "justNow" };
  if (minutes < 60) return { kind: "minutes", count: minutes };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { kind: "hours", count: hours };
  return { kind: "days", count: Math.floor(hours / 24) };
}
function elapsedPhrase(then, now) {
  const totalMinutes = Math.floor(Math.max(0, now - then) / 6e4);
  if (totalMinutes < 1) return { kind: "justNow" };
  if (totalMinutes < 60) return { kind: "minutes", count: totalMinutes };
  const hours = Math.floor(totalMinutes / 60);
  if (hours < 24) return { kind: "hours", hours, minutes: totalMinutes % 60 };
  return { kind: "days", days: Math.floor(hours / 24), hours: hours % 24 };
}

// src/client/SessionCard.module.css
var css = ".uwumdl_card {box-sizing: border-box;display: flex;flex-direction: column;gap: 6px;width: 100%;padding: 10px 12px;border: 1px solid var(--dsw-alias-border-l1);border-radius: var(--dsw-radius-sm);background: var(--dsw-alias-bg-layer-1);color: var(--dsw-alias-label-primary);font: inherit;text-decoration: none;text-align: left;cursor: pointer}.uwumdl_card:hover {background: var(--dsw-alias-interactive-bg-hover)}.uwumdl_card:focus-visible {outline: 2px solid var(--dsw-focus-ring-color);outline-offset: 1px}.uwumdl_unread {border-left: 3px solid var(--dsw-alias-state-success-primary)}.uwumdl_head {display: flex;align-items: center;gap: 8px;min-width: 0}.uwumdl_dot {flex: 0 0 auto}.uwumdl_title {flex: 1;min-width: 0;overflow: hidden;text-overflow: ellipsis;white-space: nowrap;font-weight: 500}.uwumdl_workspace {flex: 0 0 auto;max-width: 40%;overflow: hidden;text-overflow: ellipsis;white-space: nowrap;font-size: 11px;color: var(--dsw-alias-label-tertiary)}.uwumdl_meta {display: flex;align-items: center;gap: 12px;font-size: 11px;color: var(--dsw-alias-label-tertiary)}.uwumdl_pending {color: var(--dsw-alias-state-warn-label);font-weight: 500}.uwumdl_time {margin-left: auto}";
var tagId = "dsh-ui-progress/SessionCard.module.css";
if (typeof document !== "undefined" && document.head !== null) {
  const staleTag = document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]");
  if (staleTag !== null) staleTag.remove();
  const tag = document.createElement("style");
  tag.dataset.plugin = "dsh-ui-progress";
  tag.dataset.pluginCss = tagId;
  tag.textContent = css;
  document.head.appendChild(tag);
}
var SessionCard_default = { "card": "uwumdl_card", "dot": "uwumdl_dot", "head": "uwumdl_head", "meta": "uwumdl_meta", "pending": "uwumdl_pending", "time": "uwumdl_time", "title": "uwumdl_title", "unread": "uwumdl_unread", "workspace": "uwumdl_workspace" };

// src/client/SessionCard.tsx
var import_jsx_runtime = require("react/jsx-runtime");
function SessionCard({
  row,
  href,
  workspaceLabel,
  unread,
  timePrefix,
  onOpenSession,
  t
}) {
  const now = useTickingNow();
  const dot = row.pendingKind !== void 0 ? "warning" : row.running ? "ongoing" : unread ? "done" : "idle";
  const pendingKey = row.pendingKind === "approval" || row.pendingKind === "question" || row.pendingKind === "plan-review" ? `status.pending.${row.pendingKind}` : "status.pending.other";
  const elapsed = row.running && row.startedAt !== void 0;
  let timeLabel;
  if (elapsed) {
    const parts = elapsedPhrase(row.startedAt, now());
    timeLabel = parts.kind === "justNow" ? t("meta.elapsed.justNow") : parts.kind === "minutes" ? t("meta.elapsed.minutes", { count: parts.count }) : parts.kind === "hours" ? parts.minutes === 0 ? t("meta.elapsed.hours", { count: parts.hours }) : t("meta.elapsed.hoursMinutes", { hours: parts.hours, minutes: parts.minutes }) : parts.hours === 0 ? t("meta.elapsed.days", { count: parts.days }) : t("meta.elapsed.daysHours", { days: parts.days, hours: parts.hours });
  } else {
    const phrase = relativePhrase(row.updatedAt, now());
    timeLabel = phrase.kind === "justNow" ? t(`meta.${timePrefix}.justNow`) : t(`meta.${timePrefix}.${phrase.kind}`, { count: phrase.count });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
    "a",
    {
      href,
      className: clsx_default(SessionCard_default.card, unread && SessionCard_default.unread),
      onClick: (event) => {
        handleSessionLinkClick(event, () => {
          onOpenSession(row.id);
        });
      },
      "aria-label": t("card.open", { title: row.title }),
      "data-session-id": row.id,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: SessionCard_default.head, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.StateDot, { state: dot, size: 10, className: SessionCard_default.dot }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: SessionCard_default.title, children: row.title }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: SessionCard_default.workspace, children: workspaceLabel })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: SessionCard_default.meta, children: [
          row.pendingKind !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: SessionCard_default.pending, children: t(pendingKey) }),
          row.runningSubagents > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t(row.runningSubagents === 1 ? "meta.subagents.one" : "meta.subagents.other", { count: row.runningSubagents }) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: SessionCard_default.time, children: timeLabel })
        ] })
      ]
    }
  );
}

// src/client/ProgressBoardPage.module.css
var css2 = ".umc0vE_page {display: flex;flex-direction: column;height: 100%;min-height: 0;overflow: hidden}.umc0vE_header {display: flex;align-items: baseline;gap: 12px;padding: 18px 24px 0}.umc0vE_title {font-size: 16px;font-weight: 600;color: var(--dsw-alias-label-primary)}.umc0vE_hint {font-size: 12px;color: var(--dsw-alias-label-tertiary)}.umc0vE_controls {display: flex;align-items: center;gap: 12px;padding: 14px 24px 12px;border-bottom: 1px solid var(--dsw-alias-border-l1)}.umc0vE_count {margin-left: 6px;padding: 1px 6px;border-radius: 8px;background: var(--dsw-alias-bg-layer-1);color: var(--dsw-alias-label-secondary);font-size: 10px;font-weight: 600}.umc0vE_filter {margin-left: auto;padding: 4px 8px;border: 1px solid var(--dsw-alias-border-l2);border-radius: var(--dsw-radius-sm);background: var(--dsw-alias-bg-layer-1);color: var(--dsw-alias-label-secondary);font: inherit;font-size: 12px;cursor: pointer}.umc0vE_filter:hover {color: var(--dsw-alias-label-primary)}.umc0vE_filter:focus-visible {outline: 2px solid var(--dsw-focus-ring-color);outline-offset: 1px}.umc0vE_board {flex: 1;min-height: 0;overflow-y: auto;padding: 16px 24px 24px}.umc0vE_list {display: flex;flex-direction: column;gap: 8px;max-width: 720px}.umc0vE_group {margin-bottom: 18px}.umc0vE_groupTitle {display: flex;align-items: center;gap: 6px;margin: 0 0 8px;font-size: 11px;font-weight: 500;letter-spacing: .04em;color: var(--dsw-alias-label-tertiary)}.umc0vE_groupCount {font-weight: 600}.umc0vE_empty {padding: 48px 0;text-align: center;font-size: 12px;color: var(--dsw-alias-label-tertiary)}.umc0vE_showMore {margin-top: 8px;padding: 4px 10px;border: 1px solid var(--dsw-alias-border-l2);border-radius: var(--dsw-radius-sm);background: transparent;color: var(--dsw-alias-label-secondary);font: inherit;font-size: 12px;cursor: pointer}.umc0vE_showMore:hover {background: var(--dsw-alias-interactive-bg-hover);color: var(--dsw-alias-label-primary)}";
var tagId2 = "dsh-ui-progress/ProgressBoardPage.module.css";
if (typeof document !== "undefined" && document.head !== null) {
  const staleTag = document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId2) + "]");
  if (staleTag !== null) staleTag.remove();
  const tag = document.createElement("style");
  tag.dataset.plugin = "dsh-ui-progress";
  tag.dataset.pluginCss = tagId2;
  tag.textContent = css2;
  document.head.appendChild(tag);
}
var ProgressBoardPage_default = { "board": "umc0vE_board", "controls": "umc0vE_controls", "count": "umc0vE_count", "empty": "umc0vE_empty", "filter": "umc0vE_filter", "group": "umc0vE_group", "groupCount": "umc0vE_groupCount", "groupTitle": "umc0vE_groupTitle", "header": "umc0vE_header", "hint": "umc0vE_hint", "list": "umc0vE_list", "page": "umc0vE_page", "showMore": "umc0vE_showMore", "title": "umc0vE_title" };

// src/client/ProgressBoardPage.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
var RECENT_DEFAULT_COUNT = 10;
function ProgressBoardPage(props) {
  const { useSessions, useSessionStatus, useWorkspaces, useCompletionLog, useRunClock, useBoardView, onOpenSession, onSelectBoardView, t } = props;
  const list = useSessions((snapshot) => snapshot);
  const statuses = useSessionStatus((snapshot) => snapshot);
  const workspaces = useWorkspaces((snapshot) => snapshot);
  const log = useCompletionLog((snapshot) => snapshot);
  const runStarts = useRunClock((snapshot) => snapshot);
  const boardView = useBoardView((snapshot) => snapshot);
  const { tab } = boardView;
  const filter = boardView.filter !== "all" && boardView.filter !== "ungrouped" && workspaces.items.length > 0 && !workspaces.items.some((item) => item.workspaceId === boardView.filter) ? "all" : boardView.filter;
  const allSessionIds = list.ids;
  const baseHref = typeof window !== "undefined" ? window.location.href : "https://dsh.local/";
  const board = (0, import_react2.useMemo)(
    () => deriveBoard(list, statuses, workspaces, runStarts),
    [list, statuses, workspaces, runStarts]
  );
  const inFilter = (workspaceId) => filter === "all" || (filter === "ungrouped" ? workspaceId === void 0 : workspaceId === filter);
  const workspaceTitle = (id) => id === void 0 ? t("filter.ungrouped") : workspaces.items.find((item) => item.workspaceId === id)?.title ?? t("filter.ungrouped");
  const running = board.running.filter((row) => inFilter(row.workspaceId));
  const unreadDone = board.unreadDone.filter((row) => inFilter(row.workspaceId));
  const unreadIds = new Set(board.unreadDone.map((row) => row.id));
  const recent = (0, import_react2.useMemo)(() => {
    const rows = [];
    for (const entry of log.entries) {
      if (unreadIds.has(entry.sessionId) || !inFilter(entry.workspaceId)) continue;
      rows.push({
        id: entry.sessionId,
        title: entry.title,
        workspaceId: entry.workspaceId,
        pendingKind: void 0,
        running: false,
        runningSubagents: 0,
        unread: false,
        startedAt: void 0,
        updatedAt: entry.completedAt
      });
    }
    return rows;
  }, [log, filter, board.unreadDone]);
  const [recentExpanded, setRecentExpanded] = (0, import_react2.useState)(false);
  const recentVisible = recentExpanded ? recent : recent.slice(0, RECENT_DEFAULT_COUNT);
  const renderCard = (row, opts) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
    SessionCard,
    {
      row,
      href: buildSessionHref(baseHref, row.id, row.title, allSessionIds),
      workspaceLabel: workspaceTitle(row.workspaceId),
      unread: opts.unread,
      timePrefix: opts.timePrefix,
      onOpenSession,
      t
    },
    row.id
  );
  const runningCards = /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: ProgressBoardPage_default.list, children: running.map((row) => renderCard(row, { unread: false, timePrefix: "lastActive" })) });
  const unreadSection = unreadDone.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: ProgressBoardPage_default.group, children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("h2", { className: ProgressBoardPage_default.groupTitle, children: [
      t("group.unread"),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: ProgressBoardPage_default.groupCount, children: unreadDone.length })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: ProgressBoardPage_default.list, children: unreadDone.map((row) => renderCard(row, { unread: true, timePrefix: "completedAt" })) })
  ] });
  const recentSection = recent.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: ProgressBoardPage_default.group, children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("h2", { className: ProgressBoardPage_default.groupTitle, children: [
      t("group.recent"),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: ProgressBoardPage_default.groupCount, children: recent.length })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: ProgressBoardPage_default.list, children: recentVisible.map((row) => renderCard(row, { unread: false, timePrefix: "completedAt" })) }),
    recent.length > RECENT_DEFAULT_COUNT && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
      "button",
      {
        type: "button",
        className: ProgressBoardPage_default.showMore,
        onClick: () => {
          setRecentExpanded((expanded) => !expanded);
        },
        children: recentExpanded ? t("done.showLess") : t("done.showMore", { count: recent.length - RECENT_DEFAULT_COUNT })
      }
    )
  ] });
  const doneSections = /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
    unreadSection,
    recentSection
  ] });
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: ProgressBoardPage_default.page, children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("header", { className: ProgressBoardPage_default.header, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h1", { className: ProgressBoardPage_default.title, children: t("page.title") }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: ProgressBoardPage_default.hint, children: t("page.hint") })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: ProgressBoardPage_default.controls, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        import_dsh_client_ui_primitives2.SegmentedTabs,
        {
          label: t("tabs.aria"),
          value: tab,
          onChange: (nextTab) => {
            onSelectBoardView({ tab: nextTab, filter: boardView.filter });
          },
          items: [
            {
              value: "all",
              id: "progress-tab-all",
              panelId: "progress-panel-all",
              label: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
                t("tabs.all"),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: ProgressBoardPage_default.count, children: board.counts.running + board.counts.unreadDone })
              ] })
            },
            {
              value: "running",
              id: "progress-tab-running",
              panelId: "progress-panel-running",
              label: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
                t("tabs.running"),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: ProgressBoardPage_default.count, children: board.counts.running })
              ] })
            },
            {
              value: "done",
              id: "progress-tab-done",
              panelId: "progress-panel-done",
              label: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
                t("tabs.done"),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: ProgressBoardPage_default.count, children: board.counts.unreadDone })
              ] })
            }
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
        "select",
        {
          className: ProgressBoardPage_default.filter,
          "aria-label": t("filter.aria"),
          value: filter,
          onChange: (event) => {
            onSelectBoardView({ tab, filter: event.target.value });
          },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "all", children: t("filter.all") }),
            workspaces.items.map((item) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: item.workspaceId, children: item.title }, item.workspaceId)),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "ungrouped", children: t("filter.ungrouped") })
          ]
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
      "div",
      {
        className: ProgressBoardPage_default.board,
        role: "tabpanel",
        id: `progress-panel-${tab}`,
        "aria-labelledby": `progress-tab-${tab}`,
        children: [
          tab === "all" && (running.length === 0 && unreadDone.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: ProgressBoardPage_default.empty, children: t("empty.all") }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
            running.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("section", { className: ProgressBoardPage_default.group, children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("h2", { className: ProgressBoardPage_default.groupTitle, children: [
                t("group.running"),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: ProgressBoardPage_default.groupCount, children: running.length })
              ] }),
              runningCards
            ] }),
            unreadSection
          ] })),
          tab === "running" && (running.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: ProgressBoardPage_default.empty, children: t("empty.running") }) : runningCards),
          tab === "done" && (unreadDone.length === 0 && recent.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: ProgressBoardPage_default.empty, children: t("empty.done") }) : doneSections)
        ]
      }
    )
  ] });
}

// src/client/ProgressPanelIcon.tsx
var import_dsh_client_ui_primitives3 = require("@deepseek-ai/dsh-client-ui-primitives");

// src/client/ProgressPanelIcon.module.css
var css3 = ".u5bm7D_wrap {display: inline-flex;line-height: 0}.u5bm7D_badge {position: absolute;top: 50%;right: 10px;transform: translateY(-50%);min-width: 16px;height: 16px;padding: 0 5px;border-radius: 8px;background: var(--dsw-alias-state-business-primary);color: var(--dsw-static-neutral-50);font-size: 10px;font-weight: 600;line-height: 16px;text-align: center;pointer-events: none}[data-sidebar-collapsed='true'] .u5bm7D_badge {top: 1px;right: 1px;transform: none;min-width: 14px;height: 14px;padding: 0 4px;border-radius: 7px;font-size: 9px;line-height: 14px}.u5bm7D_badgePending {background: var(--dsw-alias-state-warn-label)}.u5bm7D_badgeUnread {background: var(--dsw-alias-state-success-primary)}";
var tagId3 = "dsh-ui-progress/ProgressPanelIcon.module.css";
if (typeof document !== "undefined" && document.head !== null) {
  const staleTag = document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId3) + "]");
  if (staleTag !== null) staleTag.remove();
  const tag = document.createElement("style");
  tag.dataset.plugin = "dsh-ui-progress";
  tag.dataset.pluginCss = tagId3;
  tag.textContent = css3;
  document.head.appendChild(tag);
}
var ProgressPanelIcon_default = { "badge": "u5bm7D_badge", "badgePending": "u5bm7D_badgePending", "badgeUnread": "u5bm7D_badgeUnread", "wrap": "u5bm7D_wrap" };

// src/client/row-badge.css
var css4 = "button:has([data-dsh-ui-progress-badge]) {position: relative}";
var tagId4 = "dsh-ui-progress/row-badge.css";
if (typeof document !== "undefined" && document.head !== null) {
  const staleTag = document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId4) + "]");
  if (staleTag !== null) staleTag.remove();
  const tag = document.createElement("style");
  tag.dataset.plugin = "dsh-ui-progress";
  tag.dataset.pluginCss = tagId4;
  tag.textContent = css4;
  document.head.appendChild(tag);
}

// src/client/ProgressPanelIcon.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
function ProgressPanelIcon({
  size,
  useSessions,
  useSessionStatus,
  useWorkspaces,
  t
}) {
  const badge = useSessions((list) => list);
  const statuses = useSessionStatus((snapshot) => snapshot);
  const workspaces = useWorkspaces((snapshot) => snapshot);
  const { counts } = deriveBoard(badge, statuses, workspaces);
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: ProgressPanelIcon_default.wrap, children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconGaugeOutlineRegular, { size }),
    counts.badge > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
      "span",
      {
        className: clsx_default(
          ProgressPanelIcon_default.badge,
          counts.pending > 0 ? ProgressPanelIcon_default.badgePending : counts.unreadDone > 0 && ProgressPanelIcon_default.badgeUnread
        ),
        "data-dsh-ui-progress-badge": "",
        "aria-label": t(counts.badge === 1 ? "panel.badge.one" : "panel.badge.other", { count: counts.badge }),
        children: counts.badge > 99 ? "99+" : counts.badge
      }
    )
  ] });
}

// src/client/index.ts
var PANEL_ID = "progress";
var inject = ["slots", "locale", "sessions", "workspaces", "uiWorkspace", "uiSession", "uiSession.sessionStatus", "layout"];
function apply(ctx) {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), "ui-progress: dictionaries");
  const t = ctx.locale.bind(NS);
  const log = createCompletionLog();
  const runClock = createRunClock();
  ctx.effect(() => {
    const sync = () => {
      const sessions = ctx.sessions.list.getSnapshot();
      const statuses = ctx.uiSession.sessionStatus.getSnapshot();
      log.observe(sessions, statuses, ctx.workspaces.list.getSnapshot());
      runClock.observe(sessions, statuses);
    };
    sync();
    const off = [
      ctx.sessions.list.subscribe(sync),
      ctx.uiSession.sessionStatus.subscribe(sync),
      ctx.workspaces.list.subscribe(sync)
    ];
    return () => {
      for (const dispose of off) dispose();
    };
  }, "ui-progress: completion observation");
  const historyEnv = {
    getHref: () => window.location.href,
    pushState: (url) => {
      window.history.pushState(window.history.state, "", url);
    },
    replaceState: (url) => {
      window.history.replaceState(window.history.state, "", url);
    },
    onPopState: (listener) => {
      window.addEventListener("popstate", listener);
      return () => {
        window.removeEventListener("popstate", listener);
      };
    },
    setTimeout: (callback, ms) => window.setTimeout(callback, ms),
    clearTimeout: (handle) => {
      window.clearTimeout(handle);
    }
  };
  const boardHistory = createBoardHistory({
    panelId: PANEL_ID,
    getActivePanel: () => ctx.layout.panelInfo.getSnapshot().activePanelId,
    subscribePanel: (listener) => ctx.layout.panelInfo.subscribe(listener),
    selectPanel: (id) => {
      ctx.layout.selectPanel(id);
    },
    openSession: (id) => {
      ctx.uiWorkspace.openSession(id);
    },
    beginNavigation: () => {
      ctx.layout.beginNavigation();
    },
    getSessions: () => ctx.sessions.list.getSnapshot(),
    env: historyEnv
  });
  ctx.slots.inject("main", () => ctx.slots.register({
    name: "main",
    key: PANEL_ID,
    locale: NS,
    inject: () => ({
      hooks: { completionLog: log.source, runClock: runClock.source, boardView: boardHistory.source },
      onOpenSession: boardHistory.openSessionFromBoard,
      onSelectBoardView: boardHistory.selectView
    })
  }, ProgressBoardPage));
  ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
    name: "sidebar.panellist",
    id: PANEL_ID,
    order: 20,
    locale: NS,
    label: () => t("panel.label")
  }, ProgressPanelIcon));
  ctx.effect(() => {
    boardHistory.start();
    return () => {
      boardHistory.dispose();
    };
  }, "ui-progress: board URL history");
}
		return module.exports;
	}
});
//# sourceMappingURL=client.js.map

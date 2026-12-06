# dsh-ui-progress 未读跨重启持久化 —— 开发坑点记录

- 日期：2026-12-06
- 状态：已实现并验证（本地补丁）
- 涉及文件：`lib/index.js`（宿主侧路由）、`lib/client.js`（客户端集合）、`README.md`
- 本文是未读持久化专题；fork 开发全过程的坑点（构建、语法、运行时、同步、协议、流程）见 [`DEV-PITFALLS.md`](./DEV-PITFALLS.md)

## 一、目标与架构结论

进度看板的「未查看」绿点和角标应跨 DSH 重启保留，打开会话即清除。未读集合持久化在**宿主侧文件** `$DSH_PROFILE_DIR/ui-progress/state.json`，`DSH_PROFILE_DIR` 默认是 `~/.dsh`；不使用浏览器 localStorage，原因见坑点 ⑤。

宿主注册路由 `/_dsh/ui-progress/state`：GET 返回 `{ unread: string[] }`；POST 携带 `x-dsh-ui-progress: 1` 头，body 为 `{ sessionId, unread }`。客户端用 `useSyncExternalStore` 订阅，`deriveBoard` 优先读取持久化集合。

接口契约包括：支持 GET 和 POST；POST 缺少哨兵头时返回 403，body 非法时返回 400，其他方法返回 405；响应设置 `cache-control: no-store`。状态文件格式为 `{ version: 1, unread: [] }`，最多保存 400 条，并采用原子写。

## 二、踩坑清单（现象→根因→规避）

1. **npm 包无源码**：安装的 `dsh-ui-progress@0.1.2` 只有 `lib/` 构建产物和 `.map`，没有 `src/` 与构建脚本 → 直接修改产物可用于本地补丁 → 上游 PR 只收源码改动，产物 PR 会被拒，提交前须移植源码。
2. **上游只收源码**：安装包的 `package.json` 没有 `scripts`，`files` 只包含 `lib` 等 → 安装包不足以直接形成上游接受的源码改动 → 提 PR 时移植回 `src/`，并用 `tsdown` 重建 `lib/`。
3. **改动生效需重启 DSH**：修改 `lib/` 后刷新 Web 页面，新宿主路由仍不生效 → `dsh-client-hmr` 只覆盖开发 bundle 重建热重载，不加载已安装 node_modules 插件的宿主侧新路由；`webServer.register` 须在宿主启动时执行 → 完全退出并重启 DSH。
4. **sourcemap 失配**：直接修改产物后断点和栈映射错位 → `lib/client.js.map` 仍对应修改前的代码 → 调试时忽略 `.map` 或用源码映射；正式提 PR 时通过重建同步。
5. **localStorage 不跨重启**：未读状态在重启后无法稳定读回 → Web GUI 每次启动绑定不同端口，浏览器存储随 origin 变化 → 必须使用宿主文件作为跨重启持久层。
6. **useSyncExternalStore 引用抖动**：`available` 翻转时多发生一次重渲染 → `getSnapshot` 未加载时返回 `void 0`，已加载时返回 `new Set()`，引用不同 → 认识到这是功能无损的额外渲染，不是 bug。
7. **ctx.effect 是 Cordis 生命周期 API**：单测调用 `apply` 曾抛出 `TypeError: ctx.effect is not a function` → mock 的 `ctx` 缺少 Cordis 生命周期方法 → 提供 `effect: (fn) => fn()`。
8. **状态文件原子写**：直接写入时若中途崩溃，状态文件可能被截断 → `writeFileSync` 直接覆盖目标文件 → 先写 `.writing` 暂存文件，再用 `renameSync` 原子替换。
9. **DSH_PROFILE_DIR 隔离**：不同 profile 可能串写，测试也可能污染真实状态 → 状态路径没有纳入 profile 或测试沿用真实 profile → 路径使用 `DSH_PROFILE_DIR`，默认回退 `~/.dsh`；临时测试使用独立的 `DSH_PROFILE_DIR`。
10. **哨兵 header 防伪造**：任意页面可能写入未读状态 → POST 未校验请求的哨兵头 → 必须校验 `x-dsh-ui-progress: '1'`，缺头返回 403。
11. **上限截断**：未读状态可能无限膨胀 → 集合没有数量限制 → cap 为 400 条，超出时丢弃最旧记录。
12. **不撞车**：提 PR 前需要确认已有工作 → 上游仓库 `sdynasty/dsh-ui-progress` 当时没有任何 unread/persist 相关 issue 或 PR → 可放心提 PR。

## 三、验证结论（已实测）

- 宿主路由单测：GET 空、POST 缺头返回 403、非法 body 返回 400、其他方法返回 405、正常写入和状态文件格式，全部通过。
- 客户端状态机模拟：running→done 产生未读、打开即清、消费后不重标记、subagent 跳过、宿主回填，五类场景全部通过。
- 跨进程持久化：进程 A 写入未读，进程 B 模拟重启后读回 `["s1"]`，确认保留。
- 语法：两个文件均通过 `node --check`。
- 回归：已核对 diff 范围，既有 completion-log、run-clock、locales、SessionCard 均未触碰，`inject` 依赖未新增。

## 四、后续 PR 移植清单（供上游协作参考，非已执行）

- `src/client/board-model.ts`：为 `deriveBoard` 增加第 5 个参数 `unreadMarks`，未读判定使用 `unreadMarks?.has(id) ?? status?.completionUnread === true`。
- `src/client/completion-log.ts`：为 `observe` 增加 `unreadMarks` 参数，回填 gate 使用持久化集合。
- `src/client/index.ts`：新增 unread store，包括 `useSyncExternalStore` 源、`loadUnreadMarks`、`markUnread`、`onOpenSession` 消费和串行写；处理 `inject` 依赖（`webServer` 仅在宿主侧 `src/index.ts`）；两处 `deriveBoard` 均传参。
- `src/client/ProgressBoardPage.tsx` / `ProgressPanelIcon.tsx`：注入 `unreadSource` 并订阅。
- `tests/`：补充未读状态机和消费场景用例。

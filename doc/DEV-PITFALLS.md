# dsh-ui-progress fork 开发坑点大全

- 日期：2026-12-07
- 状态：fork 已发布（`kkkpc:main` = `85ce792`）；上游 PR `sdynasty/dsh-ui-progress#1` 处于 `OPEN` / `mergeStateStatus: CLEAN`；本地插件已以 `link:` 装进 DSH profile 并实测通过。
- 分工：本文覆盖 fork 开发**全过程**（环境、语法、运行时、同步、协议、流程）。**未读持久化**特性的 12 条细节见 [`DEV-NOTES-unread-persistence.md`](./DEV-NOTES-unread-persistence.md)，本文不重复抄录。
- 标注：`✅ 实测` = 本轮在本机复现或实测；`🔁 历史记录` = 来自本会话开发过程中的错误信息，本轮未复现，按规避建议保守处理。

## 一、环境与构建

### ① tsdown 是 monorepo 内部模块，fork 无法构建 ✅ 实测

- 现象：在 fork standalone 目录跑构建 → `ERR_MODULE_NOT_FOUND`。
- 根因：`tsdown.config.ts` 导入 `../tsdown.client.ts`（父包 `@deepseek-ai/dsh-plugin-sdk`）；fork 是独立仓库，父包路径不可解析，且 `tsdown` 不在 npm registry。
- 规避：fork 的 `lib/` 只能**手动同步**（从已验证 bundle 移植）；上游 CI 以 `src/` 为准，PR 只提交 `src/` + 测试 + 文档，`lib/` 仅作发布兜底。

### ② `DSH_PLUGIN_WEB_BASE` 缺失 → `import.meta.env` 解析失败 🔁 历史记录

- 现象：client 构建/加载阶段 `import.meta.env` 解析失败。
- 根因：monorepo 构建链注入 `DSH_PLUGIN_WEB_BASE`；fork 没有该环境变量，也没有构建链。
- 规避：不在 fork 里跑 client 构建，`src/client/*` 交给上游 CI。

### ③ fork 无 `node_modules` → `vitest` / `tsc` 跑不了 ✅ 实测

- 现象：`vitest`、`tsc` 均不可用（fork 无 lockfile、无 workspace）。
- 根因：standalone fork 不含 DSH monorepo 的工具链与依赖。
- 规避：最低门槛用 `node --check lib/index.js`、`node --check lib/client.js`；类型检查与用例交给上游 CI。

## 二、ESM/CJS 语法陷阱（node 侧 `lib/index.js`）

### ④ 无 cjs 互操作垫片：禁止 `require` 解构 ✅ 实测

- 现象：`const { readFileSync } = require('node:fs');` → `ReferenceError: require is not defined`（node exit 1）。
- 根因：插件在 ESM 上下文加载，没有 cjs 互操作垫片。
- 规避：顶层 `await import('node:fs')` 后解构；或使用裸 `import` 标识符、动态 `import()`。

### ⑤ `await import()` 必须位于顶层或 async 函数体 ✅ 实测

- 现象：`function f() { return await import('foo'); }` → `SyntaxError: Unexpected reserved word`（exit 1）；而 `import(await import('foo'))` 语法**通过**（exit 0）——两种形态结论不同，别只记一半。
- 根因：`await` 只允许出现在模块顶层或 `async` 函数内。
- 规避：顶层 `const m = await import('node:fs');`，或把外层函数改成 `async`。

### ⑥ `String.split` 返回数组，不是 Map/Set 🔁 历史记录

- 现象：对 `split` 结果做集合语义的展开 → `TypeError`。
- 根因：`split` 返回 `Array`，误当成集合处理。
- 规避：显式 `new Set(s.split('->'))` 或用数组方法。

### ⑦ `??` / `?.` 在 tsdown CJS 产物报 `SyntaxError at 42` 🔁 历史记录（本轮未复现）

- 现象：`s??f` → `SyntaxError`（列位置 42）。
- 根因：历史推断为 tsdown CJS 产物解析问题；**本机没有 tsdown，本轮无法复现**。
- 规避（保守）：host 侧 `lib/index.js` 少用 `??` / `?.`，改三元或显式判断；依赖（`node_modules/cjs`）里出现也会触发 tsdown 解析失败。

## 三、DSH 插件加载与运行时

### ⑧ 改 host 插件前先验证可加载 ✅ 实测

- 现象：插件加载失败会拖垮甚至重启 DSH。
- 根因：`webServer` 路由注册发生在宿主启动阶段，任何解析/运行时报错都在启动路径上。
- 规避：改完先 `node --input-type=module -e "import('<pkg>/lib/index.js')"`；本次输出 `HOST-EXPORTS apply,inject`。

### ⑨ `dsh-client-hmr` 不重注册已安装插件的 host 路由 ✅ 实测

- 现象：改 `lib/index.js` 后刷新 Web 页面，路由不生效。
- 根因：HMR 只覆盖开发 bundle 重建热重载，不加载 `node_modules` 里已安装插件的宿主侧路由。
- 规避：**完整重启**（⌘Q）。本次重启后 `GET /_dsh/ui-progress/state` → `200`。

### ⑩ 状态文件路径易查错 ✅ 实测

- 现象：`~/.dsh/profiles/desktop/ui-progress/` 不存在，一度以为持久化没写。
- 根因：真实路径是 `$DSH_PROFILE_DIR/ui-progress/state.json`，`DSH_PROFILE_DIR` 由宿主注入，不是 profile 目录。
- 规避：用宿主注入的 env 变量定位，不要硬编码 profile 路径。

## 四、src ↔ lib 同步纪律

### ⑪ `lib/` 是手动同步产物，两边必须一起改 ✅ 实测

- 现象：只改 `src/` 不同步 `lib/` → 本地插件行为与 PR 不一致；只改 `lib/` 不改 `src/` → CI 与本地不一致。
- 根因：fork 无构建链（见 ①），`lib/` 是「0.1.2 + 补丁」的手动同步结果。
- 规避：一次改动两边都改；PR 以 `src/` 为准，`lib/` 作发布兜底。

### ⑫ 重复 `import` 块会让 CJS 解析失败 🔁 历史记录

- 现象：`lib/client/index.js` 顶部重复 `import` → CJS 解析失败。
- 根因：同步时手工拼接产生重复声明块。
- 规避：同步后必须 `node --check`；重复块要整块删除，不是删单行。

## 五、语义与协议

### ⑬ 未读集合「权威 / 回退」两级语义

- 现象：集合存在 → 含 id = 未读、不含 = 已读；集合为 `undefined` → 回退宿主 `completionUnread`。
- 规避：`deriveBoard` 用 `unreadMarks?.has(id) ?? status?.completionUnread === true`。

### ⑭ completion-log 的 gate 极性与未读 store **相反** 🔁 历史记录（本轮 3 处写反）

- 现象：曾写成「集合含 id → 跳过」，与 bundle 语义相反。
- 根因：completion-log 的 gate 是「**集合含 id → 记录**」；未读 store 是「集合含 id → 未读」。两处语义相反，极易照抄。
- 规避：改一处 gate 必须复查另一处；以已验证 bundle 为准。

### ⑮ POST 的 `unread` 必须严格 boolean

- 现象：宽松判断（真值）会让 `'false'` 之类误删。
- 规避：`unread === true`。

### ⑯ `state.json` 损坏或缺失必须静默

- 现象：抛错会崩插件加载（见 ⑧）。
- 规避：解析失败 / 文件缺失 → 返回 `[]`，不 throw。

### ⑰ 写入与请求约束

- 上限 `MAX_STATE_ENTRIES` = 400 条；`.writing` 暂存 + `renameSync` 原子替换。
- POST body 上限 8192 字节；必须校验哨兵头 `x-dsh-ui-progress: 1`（缺 → 403）；非法 body → 400；其他方法 → 405；响应带 `cache-control: no-store`。

## 六、流程与协作

### ⑱ 子智能体写码后必须 lead 复核语义极性 🔁 历史记录

- 现象：completion-log gate 极性写反；host 用 `console.warn` 未对齐 bundle 的 logger 对齐方式。
- 规避：子智能体产物逐行对照已验证 bundle，lead 复核语义极性后再提交。

### ⑲ 子智能体可能误报完成 🔁 历史记录

- 现象：报告「已完成」但实际 0 token、未写文件。
- 规避：产物存在性 + 语法检查双重确认，不轻信完成报告。

### ⑳ fork → 上游 PR 的固定路径

- 现象：直接向上游 push 常被拒（无写权限）。
- 规避：先 push fork `main`，再 `gh pr create --repo sdynasty/dsh-ui-progress --base main --head kkkpc:main`；提交后看 `mergeStateStatus`。

### ㉑ 本地插件安装与回滚 ✅ 实测

- 安装：profile `package.json` 写 `link:<abs-path>` + `node_modules/<pkg>` symlink + 完整重启。
- 回滚：恢复备份目录 + 还原版本声明（本次备份 `dsh-ui-progress.bak-20261206-191053`）。

## 七、本轮实测记录

| 项 | 命令 | 结果 |
|----|------|------|
| host 模块可加载 | `node --input-type=module -e "import('.../node_modules/dsh-ui-progress/lib/index.js')"` | 导出 `apply,inject` |
| `main` / `client` 解析 | `createRequire(...).resolve('dsh-ui-progress')` / `.../client` | `lib/index.js` / `lib/client.js` |
| host 路由（重启后） | `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:51814/_dsh/ui-progress/state` | `200` |
| 跨重启持久化 | 同上，读取未读数组 | 重启前后均返回 13 个 sessionId |
| POST/GET 往返 | POST `unread:true` → GET → POST `unread:false` → GET | 临时 id 出现后消失，无残留 |
| `await import()` 在非 async 函数体 | `node --check` | `SyntaxError: Unexpected reserved word`，exit 1 |
| `require(...)` 在 ESM | `node -e "import('/tmp/t_b.mjs')"` | `ReferenceError`，exit 1 |
| `import(await import(...))` | `node --check` | 语法通过，exit 0（与 ⑤ 形态不同，见 ⑤） |

## 八、本轮追加的坑点

### ㉒ `node --check` 只查语法，不查运行 ✅ 实测

- 现象：`lib/client.js` 是浏览器 bundle（`window`、`history`、DOM API），`node --check` 通过但 node 里跑不起来。
- 根因：`--check` 只做语法解析，不解析运行期标识符。
- 规避：`lib/client.js` 只用 `node --check` 做语法门槛；运行语义靠与已验证 bundle 逐行对齐，最终由 DSH 客户端验证。

### ㉓ 双入口：host 走 `lib/index.js`，client 走 `lib/client.js` ✅ 实测

- 现象：只同步 host 入口，客户端未读订阅不生效。
- 根因：`package.json` 的 `main` 指向 `lib/index.js`（宿主侧 `apply` / `inject`），`exports["./client"]` 指向 `lib/client.js`；两条加载链彼此独立。
- 规避：`createRequire(...).resolve('dsh-ui-progress')` 与 `resolve('dsh-ui-progress/client')` 两个都验，再同步两个文件。

### ㉔ `gh pr view --json` 字段名写错会整体失败 ✅ 实测

- 现象：`gh pr view 1 --json ...bodyIsDraft` → `Unknown JSON field: "bodyIsDraft"`，整条命令 exit 1，后面的验证步骤一起中断。
- 根因：GitHub CLI 的 PR 字段是 `isDraft`（不是 `bodyIsDraft`）；一个字段错，全部 JSON 解析失败。
- 规避：字段名不确定时先跑 `gh pr view 1 --json state` 验证，再逐步加字段；命令里别用会失败的字段。

### ㉕ README 双语同步 🔁 历史记录

- 现象：只改 `README.md`，`README.en.md` 落后，上游 reviewer 指出 diff 不完整。
- 根因：仓库 README 中英双份，内容需一致。
- 规避：改任一 README 时同步另一份；本次未读持久化的 README 改动已含双语段落。

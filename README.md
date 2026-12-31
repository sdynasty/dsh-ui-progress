# dsh-ui-progress —— DSH 会话进度看板

[English](README.en.md) · 简体中文

[![npm](https://img.shields.io/npm/v/dsh-ui-progress)](https://www.npmjs.com/package/dsh-ui-progress)
[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)

跨工作空间的会话进度看板：侧边栏新增「进度看板」入口，图标角标 = **进行中 + 已完成未查看**；点开为整页看板：「全部」（默认，仅进行中 + 已完成未查看，已确认的历史会话只留在「已完成」栏）、「进行中」、「已完成」三个分栏，加一个工作空间筛选器。

![进度看板：进行中、等待审批与未查看的会话一览](screenshots/board.png)

## 界面

- **进行中**：所有正在运行的顶层会话，等待交互（审批 / 提问 / 计划评审）的排在最前并以橙色警示标记；卡片含工作空间标签、运行中子代理数、**已运行时长**（实时走动；插件加载前开始的运行从加载时刻起算）。
- **已完成**：跑完且尚未查看的会话置顶（绿色标记）；其余汇入「最近完成」（最新在前，默认显示 10 条，可「显示更多」展开）。
- **角标颜色三级**：仅有运行中 = 蓝色；有已完成未读 = 绿色；有会话等待你处理 = 橙色（最高优先）。
- **工作空间筛选器**：一个下拉同时过滤所有分栏（含「未分组」）。它是筛选器而非第三个分栏——原生侧边栏已经负责按工作空间分组浏览。
- 卡片本身是真实 `<a href>` 链接（`?session=<短会话ID>&title=<标题>`，与 `dsh-session-title-link` 默认短链接格式一致，且不携带看板 `progress` 参数）：普通左键点击在页内打开对应会话（`ctx.uiWorkspace.openSession`，不整页刷新）；中键点击、Ctrl/Cmd/Shift 点击、右键「在新标签页打开」以及浏览器链接扩展（如 Vimium 链接提示）都能直接把卡片识别为链接。
- **URL 与浏览器前进/后退联动**：侧边栏「进度看板」入口、分栏切换、工作空间筛选、卡片链接都会真实修改地址栏并写入浏览器历史，鼠标返回键 / 浏览器 Back 可按原路退回（详见下节）。

## URL 与浏览器前进/后退

| 操作 | 地址栏变化 | 历史行为 |
|---|---|---|
| 点侧边栏「进度看板」图标 | `?progress=<tab>`（如 `?progress=all`，或上次选中的分栏） | `pushState` 新增一条历史 |
| 点「全部 / 进行中 / 已完成」分栏 | `progress` 参数分别变为 `all` / `running` / `done` | `pushState` |
| 切换工作空间筛选 | 非「全部」时写入 `progressWs=<workspaceId\|ungrouped>`，「全部」时省略 | `pushState` |
| 左键点卡片（或在看板上从左侧栏点某个会话） | 干净的 `?session=<短ID>&title=<标题>`（不含 `progress` 参数） | `pushState` |

- 在看板上点开一个会话后按**鼠标返回键**（或浏览器 Back、`Alt+←`）：立即回到刚才的看板，并恢复当时的分栏与工作空间筛选；再按返回会继续沿历史退回（例如退回上一个分栏、进入看板前的会话）。鼠标前进键同样按历史前进。
- 直接打开或刷新 `https://<你的DSH>/?progress=running` 这样的链接会直达进度看板对应分栏，可收藏或分享；`token` 等无关查询参数与 `#fragment` 原样保留。
- 与 [`dsh-session-title-link`](https://github.com/ramwin/dsh-session-title-link) 共存：它用 `replaceState` 往看板 URL 里补写 `session`/`title` 时不会触发额外历史记录；只要 URL 里带有有效的 `progress` 参数，打开看板（包括刷新与 Back/Forward）就始终优先于 `session` 参数。

看板全部数据推导自 root 框架快照（`useSessions` / `useSessionStatus` / `useWorkspaces`），角标与页面共用同一纯函数 `deriveBoard`，两者永不失配。完成历史是会话查看状态，持久化在浏览器 `localStorage`（上限 50 条 / 30 天）；运行起点同样本地持久化，刷新页面时长不丢，会话被归档或被宿主遗忘时自动修剪。

## 安装

**npm（推荐）**——在 DeepSeek Harness 的插件市场搜索 `dsh-ui-progress`，或命令行：

```sh
dsh plugin --profile desktop add dsh-ui-progress
```

**源码安装**——克隆本仓库后以本地链接挂接：

```sh
git clone https://github.com/sdynasty/dsh-ui-progress.git
dsh plugin --profile desktop add link:<克隆目录的绝对路径>
```

安装后刷新 Web 界面，侧边栏出现「进度看板」图标即可使用。

## 已知限制

- 卡片暂无 todo / 目标进度条：这些数据是会话级的，需要宿主新增 `SessionProjectionMap` 成员才能暴露给 root 级面板，是后续的最佳接缝。
- 完成历史保存在本机 `localStorage`，不随账户跨设备；客户端未打开期间完成的会话，会在下次启动时按「未查看」补记。
- `approval` / `question` / `plan-review` 之外的等待类型显示通用「等待处理」。
- 卡片 `href` 使用 `?session=...&title=...` 查询参数（已剥离 `progress` 看板参数）：普通左键在页内打开不依赖其他插件；若要在**新标签页**中通过链接打开并自动定位到目标会话，需要同时安装会话链接插件 [`dsh-session-title-link`](https://github.com/ramwin/dsh-session-title-link) 来解析该深链（未安装时新标签只会打开 DSH 首页，不会选中对应会话）。看板自身的 `?progress=...` 深链不依赖该插件。

## 参与开发

`src/` 与 `tests/` 是完整源码（TypeScript + React，遵循 dsh client 插件规范）。`lib/` 是已构建产物，无需构建即可直接安装使用；修改源码后的重建流程见 [BUILD.md](BUILD.md)。`lib/client.js` 的外部依赖仅为宿主基线模块（`react`、`react/jsx-runtime`、`@deepseek-ai/dsh-client-ui-primitives`）。

问题与建议请提 [Issue](https://github.com/sdynasty/dsh-ui-progress/issues)。

## 许可证

[MIT](LICENSE) © sdynasty

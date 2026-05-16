# 首版实现后的补齐与验收计划

- Task ID: `202605170415-phase1-followups`
- Created At: `2026-05-17T04:19:13+08:00`
- Updated At: `2026-05-17T04:51:55+08:00`
- Status: `handoff-ready`

## 目标

- 要解决的问题：
  - 让首版从“骨架可跑”推进到“接口可写、页面读真数据、安装可复验、扫描误判已压住”的状态。
  - 把本轮真实完成项、剩余缺口和验证证据固定到仓库里，避免下个会话重新盘点。
- 完成后的可见结果：
  - REST 详情和写接口已补齐到可以支撑当前三页前端。
  - `Hosts`、`Groups`、`Agent Services` 页面不再继续扩大 mock，已改成真实 API 驱动并带基础状态处理。
  - `npm pack`、隔离式全局安装、安装后的 `lsm doctor` / `lsm serve` / `lsm-mcp` 已可自动复验。
  - 本项目面板不再被扫描识别误判成 `spring-boot`。

## 范围

- 本轮已包含：
  - `src/server/` / `src/db/` 里的 REST 聚合层补齐。
  - `src/web/` 里的真实数据接入、基础加载/空/失败态与降级展示。
  - `src/scanners/` 的误判修复与回归测试。
  - npm 打包安装验收链和仓库内证据。
- 本轮未完成：
  - `Groups` / `Agent Services` 的 visual QA。
  - favicon 本地缓存、`arp` / `dns-sd` 辅助发现、刷新模式与更细粒度取消。
  - 围绕前端真实交互的更完整手工业务验收。

## 事实源

- docs/implementation-plan.md
- docs/data-model.md
- docs/scanning-design.md
- docs/agent-mcp-design.md
- docs/api-cli-design.md
- docs/web-ui-design.md
- docs/verification-plan.md
- src
- tests

## 关键决策

- 决策：先把 REST 缺口补齐，再让前端切真实 API，然后再继续视觉验收和更深的扫描链路。
- 原因：当前最直接的主线阻塞就是前端一直停在 mock 上。
- 决策：扫描这轮只先修误判，不把 favicon 本地缓存硬塞进同一批改动。
- 原因：favicon 本地化会牵涉下载、哈希、清理、引用回填和数据模型事实源，改动面明显更大。
- 决策：安装期优先先做“可自动复验”，单一事实源改造后置。
- 原因：当前更急的是 `npm install -g <tgz>` 真实失败，需要先修发布链。

## 验收标准

- npm test
- npm run typecheck
- npm run build
- node dist/cli/bin/lsm.js doctor
- lsm-mcp initialize / tools/list
- npm run verify:package-install

## 当前状态

- 已完成：
  - REST 聚合层：
    - `GET /api/config`
    - `PATCH /api/config`
    - `GET /api/hosts/:address`
    - `PATCH /api/services/:id`
    - `POST /api/services/:id/open`
    - group CRUD 与成员写接口
    - `GET /api/managed-services/:id`
    - `GET /api/managed-services/:id/logs`
    - managed service 的 start / stop / restart / claim / release REST 路由
    - `POST /api/agents/install-rules`
  - 前端：
    - 顶栏接入真实 runtime / scan 状态。
    - `Hosts`、`Groups`、`Agent Services` 改成真实 API 驱动。
    - 补了基础加载态、空态、失败态、选择态和降级提示。
    - 已同步更新三页 `ui-spec`。
  - 扫描识别：
    - 不再把本项目面板误判成 `spring-boot`。
    - 不再把前端回退路由返回的 `/v2/` 误判成 `docker-registry`。
    - 已补单测和半真实回归测试。
  - 安装打包：
    - 修复 tarball 缺少 `scripts/postinstall.mjs` 导致的全局安装失败。
    - 新增 `verify-package-install` 自动验收脚本。
    - 已实测 `npm pack`、隔离式全局安装、安装后的 `lsm doctor`、`lsm serve`、`lsm-mcp`。
- 未完成：
  - `Groups` / `Agent Services` 还没有 visual QA。
  - favicon 仍只记录远程 URL，没有本地缓存。
  - `arp` / `dns-sd` 辅助发现、刷新模式深化、更细粒度取消仍未做。
  - 还没有对前端真实交互跑完整手工业务验收。
- 阻塞：
  - 当前没有硬阻塞。

## 下一步

1. 跑 `Groups` / `Agent Services` 的 visual QA，并根据真实 API 结果修正页面细节。
2. 跑一轮真实手工链路，至少覆盖服务编辑、分组编辑、managed service 启停/重启/解除管理。
3. 实现 favicon 本地缓存与引用回填。
4. 再继续 `arp`、`dns-sd`、刷新模式和更细粒度取消。

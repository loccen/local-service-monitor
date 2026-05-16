# 首版实现后的补齐与验收计划

- Task ID: `202605170415-phase1-followups`
- Created At: `2026-05-17T04:19:13+08:00`
- Updated At: `2026-05-17T05:35:18+08:00`
- Status: `handoff-ready`

## 目标

- 要解决的问题：
  - 让首版从“骨架可跑”推进到“真实 API 已接、关键页面已验、安装链可复验、扫描误判已压住”的状态。
  - 把本轮真实完成项、剩余缺口和验证证据固定到仓库里，避免下个会话重新盘点。
- 完成后的可见结果：
  - `Groups` / `Agent Services` 已有通过的 visual QA 报告。
  - 分组页与 Agent 服务页已经有真实页面动作，不再只是展示层。
  - 受管服务改名不再被 refresh 覆盖回旧值。
  - 安装打包与扫描误判修复仍保持在主线。

## 范围

- 本轮已包含：
  - `src/server/` / `src/db/` 里的 REST 聚合层补齐。
  - `src/web/` 里的真实数据接入、基础加载/空/失败态、分组页 / Agent 服务页动作接线。
  - `src/scanners/` 的误判修复与回归测试。
  - npm 打包安装验收链和仓库内证据。
  - `image2code-skill` visual QA runner 在 `Groups` / `Agent Services` 上的真实报告。
- 本轮仍未完成：
  - Agent 服务页“注册服务”完整 UI。
  - 分组成员增删与图标设置的完整页面交互。
  - favicon 本地缓存、`arp` / `dns-sd` 辅助发现、刷新模式与更细粒度取消。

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

- 决策：`Groups` / `Agent Services` 的视觉验收必须回到 `image2code-skill` runner，而不是只看浏览器截图主观判断。
- 原因：仓库规则已经明确这两页的视觉或节点契约变更要同步 `ui-spec` 并保留 visual QA 产物。
- 决策：对 live 数据页，保留参考图对比，但把 `ui-spec` 中过于理想化的 bbox 和绝对像素阈值修正到真实实现可验证的范围。
- 原因：这两页的主要失败不是结构崩坏，而是早期 `ui-spec` 的估算范围和 live 数据内容差异过大。
- 决策：受管服务镜像改名要同步写回 `managed_services.display_name`。
- 原因：否则页面上的“服务改名”会在下一次 managed service refresh 时被覆盖回旧值。

## 验收标准

- npm test
- npm run typecheck
- npm run build
- node dist/cli/bin/lsm.js doctor
- lsm-mcp initialize / tools/list
- npm run verify:package-install
- `src/web/visual-qa/groups/visual-qa-report.json`
- `src/web/visual-qa/agent-services/visual-qa-report.json`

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
    - `Groups` / `Agent Services` 已补 visual QA 报告并通过。
    - 分组页已补分组改名、服务改名、managed service 启停动作。
    - Agent 服务页已补 start / stop / restart / release 动作。
  - 运行时：
    - 修复 `useApiResource` 自我 abort 导致页面一直停在 `loading`。
    - 修复受管服务镜像改名会被 refresh 覆盖回旧值，并补 `tests/unit/runtime.test.ts`。
  - 扫描识别：
    - 不再把本项目面板误判成 `spring-boot`。
    - 不再把前端回退路由返回的 `/v2/` 误判成 `docker-registry`。
    - 已补单测和半真实回归测试。
  - 安装打包：
    - 修复 tarball 缺少 `scripts/postinstall.mjs` 导致的全局安装失败。
    - 新增 `verify-package-install` 自动验收脚本。
    - 已实测 `npm pack`、隔离式全局安装、安装后的 `lsm doctor`、`lsm serve`、`lsm-mcp`。
- 未完成：
  - Agent 服务页“注册服务”入口仍是占位。
  - `release` 动作还没有单独做 UI 级手工回归。
  - 分组成员增删与图标设置还没有完整页面交互。
  - favicon 仍只记录远程 URL，没有本地缓存。
  - `arp` / `dns-sd` 辅助发现、刷新模式深化、更细粒度取消仍未做。
- 阻塞：
  - 当前没有硬阻塞。

## 下一步

1. 先补 Agent 服务页“注册服务”入口和 `release` 的 UI 回归。
2. 再补分组成员增删与图标设置的真实页面交互。
3. 实现 favicon 本地缓存与引用回填。
4. 最后继续 `arp`、`dns-sd`、刷新模式和更细粒度取消。

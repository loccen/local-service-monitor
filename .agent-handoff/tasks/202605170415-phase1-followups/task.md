# 首版实现后的补齐与验收计划

- Task ID: `202605170415-phase1-followups`
- Created At: `2026-05-17T04:19:13+08:00`
- Updated At: `2026-05-17T06:10:00+08:00`
- Status: `handoff-ready`

## 目标

- 要解决的问题：
  - 让首版从“骨架可跑”推进到“真实 API 已接、关键页面已验、安装链可复验、扫描误判已压住”的状态。
  - 把本轮真实完成项、剩余缺口和验证证据固定到仓库里，避免下个会话重新盘点。
- 完成后的可见结果：
  - `Groups` / `Agent Services` 已有通过的 visual QA 报告。
  - 分组页与 Agent 服务页已经具备真实页面动作，不再只是展示层。
  - Agent 服务页已经有登记表单和 `release` 回归。
  - 分组页已经具备成员增删与图标设置交互。

## 范围

- 本轮已包含：
  - `src/server/` / `src/db/` 里的 REST 聚合层补齐。
  - `src/web/` 里的真实数据接入、基础加载/空/失败态、分组页 / Agent 服务页动作接线。
  - `src/scanners/` 的误判修复与回归测试。
  - npm 打包安装验收链和仓库内证据。
  - `image2code-skill` visual QA runner 在 `Groups` / `Agent Services` 上的真实报告。
- 本轮仍未完成：
  - 图标正式落盘链路（`IconAsset` + 本地文件）。
  - 未登记扫描服务手动纳入管理的页面级链路。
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
- 决策：Agent 服务页登记表单改为浮层，而不是继续放在主内容流里。
- 原因：表单在主内容流中会压住表格和日志区，连提交按钮都容易被下方内容遮挡。
- 决策：分组页图标设置这轮先把页面交互打通，但不伪装成 `IconAsset` 正式链路已经完成。
- 原因：当前仍只是 `Service.iconUrl` / `iconSource` 级别，和真正的本地文件落盘不是一回事。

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
    - 分组页已补：
      - 分组改名
      - 服务改名
      - 成员添加 / 移除
      - managed service 启停
      - 自定义图标 URL / 本地图标上传入口
    - Agent 服务页已补：
      - 登记表单
      - start / stop / restart / release
      - MCP 调用记录与结构化返回预览
  - 运行时：
    - 修复 `useApiResource` 自我 abort 导致页面一直停在 `loading`
    - 修复受管服务镜像改名会被 refresh 覆盖回旧值，并补 `tests/unit/runtime.test.ts`
  - 扫描识别：
    - 不再把本项目面板误判成 `spring-boot`
    - 不再把前端回退路由返回的 `/v2/` 误判成 `docker-registry`
    - 已补单测和半真实回归测试
  - 安装打包：
    - 修复 tarball 缺少 `scripts/postinstall.mjs` 导致的全局安装失败
    - 新增 `verify-package-install` 自动验收脚本
    - 已实测 `npm pack`、隔离式全局安装、安装后的 `lsm doctor`、`lsm serve`、`lsm-mcp`
- 未完成：
  - 本地图标上传当前仍是 data URL 直存，没有走 `IconAsset` + 本地文件落盘链路
  - Agent 服务页还没有“未登记扫描服务手动纳入管理”的页面级链路
  - `arp` / `dns-sd` 辅助发现、刷新模式深化、更细粒度取消仍未做
- 阻塞：
  - 当前没有硬阻塞

## 下一步

1. 先把图标正式链路补成 `IconAsset` + 本地文件落盘，而不是继续停在 data URL
2. 再补“未登记扫描服务手动纳入管理”与 `claim existing service` 的页面级链路
3. 之后继续 `arp`、`dns-sd`、刷新模式和更细粒度取消

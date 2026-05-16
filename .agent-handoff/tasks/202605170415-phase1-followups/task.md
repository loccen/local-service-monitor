# 首版实现后的补齐与验收计划

- Task ID: `202605170415-phase1-followups`
- Created At: `2026-05-17T04:19:13+08:00`
- Updated At: `2026-05-17T04:21:52+08:00`
- Status: `handoff-ready`

## 目标

- 要解决的问题：
  - 当前 `main` 已有首批实现，但前端仍主要依赖 mock 数据，REST 写接口和详情接口不完整，扫描与安装体验也还有一批缺口。
  - 需要把“已实现什么、还差什么、下一步应从哪里开始”固定到仓库里，避免下个会话重新盘点。
- 完成后的可见结果：
  - 下一个 agent 只读仓库内事实源，就能知道当前基线、剩余工作顺序、优先做哪一组接口和页面。
  - 仓库具备稳定的 `.agent-handoff/` 协议，后续状态变化只需要在同一任务 bundle 里继续维护。

## 范围

- 包含：
  - 盘点 `docs/implementation-plan.md` 与当前代码之间的差距。
  - 明确下一阶段的优先顺序、验收基线和风险。
  - 建立仓库级 `AGENTS.md` 与 `.agent-handoff/`，作为后续会话的第一入口。
- 不包含：
  - 本轮不继续补业务功能，不新增 REST 写接口，也不继续改前端实现。
  - 本轮不改动 skill 本身，只在消费仓库内建立 handoff 协议。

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

- 决策：后续工作从 `main` 继续，不再拆回“重建骨架”或“重做前端原型”。
- 原因：`main` 已通过测试、构建和真实命令 smoke，骨架阶段已经结束。
- 决策：后续优先补 REST/CLI 暴露层缺口和前端真实数据接入，再处理扫描识别精度、安装打包和更完整验收。
- 原因：现在最直接的缺口是“页面已成形但主要还是 mock”，不先补接口，前端无法进入真实使用。
- 决策：凡是前端结构或视觉再调整，继续走 `image2code-skill`，并保持 `src/web/ui-spec/` 与 `src/web/visual-qa/` 同步。
- 原因：当前页面来源于原型图，后续如果只改代码不维护这些事实源，很容易让视觉基线失真。

## 验收标准

- npm test
- npm run build
- node dist/cli/bin/lsm.js doctor

## 当前状态

- 已完成：
  - 数据层：SQLite schema、迁移、仓储和统一配置入口已经存在，核心在 `src/db/`。
  - 扫描：`lsm scan`、`BuiltinScanner`、`NmapScanner`、HTTP/HTTPS 探测、结果写库已经可用。
  - MCP：`lsm-mcp` 的 stdio JSON-RPC、受管服务启动/停止/重启/claim/release、agent 规则检测与写入基础已经可用。
  - 聚合层：`lsm serve`、`lsm doctor`、`lsm mcp`、`lsm agents *`、`lsm service *` 和首批 REST API 已接到同一套运行时能力。
  - 前端：主机页、分组页、Agent 服务页的静态原型已经进入代码；主机页有 visual QA 报告。
  - 收尾热修：已兼容旧 `environment-checks.json` 缺少 `id` 的导入；已修正扫描本机监听 IPv6 地址时的 URL 拼接问题。
- 未完成：
  - REST 缺口：`GET /api/hosts/:address`、`PATCH /api/services/:id`、`POST /api/services/:id/open`、group CRUD 与成员写接口、`GET /api/managed-services/:id`、`GET /api/managed-services/:id/logs`、claim/release/start/stop/restart 的 REST 路由、配置读写接口都还没补齐。
  - 前端缺口：页面仍主要读 `src/web/src/mockData.ts`；还没有真实数据加载、空态/失败态、服务编辑、分组编辑、图标设置、managed service 详情/日志联动。
  - 视觉验收缺口：只有主机页做过 visual QA；分组页和 Agent 服务页没有自动视觉验收产物，主机页也还用了部分 mask。
  - 扫描缺口：`serviceType` 规则存在误判；还没有 `arp`、`dns-sd`、favicon 文件落盘、刷新模式强化、细粒度进度和更强的取消能力。
  - 安装与发布缺口：`postinstall` 仍是“写 JSON，再由运行时导入 SQLite”；不过本地 `npm pack`、隔离式全局安装、`lsm doctor`、`lsm serve` 和 `lsm-mcp initialize/tools/list` 的基础 smoke 已补齐，并有自动验收脚本与证据。更完整的业务手工验收仍未做。
- 阻塞：
  - 当前没有硬阻塞。
  - 后续需要先定一条主线，否则很容易同时碰 API、前端、扫描和打包，导致上下文再次膨胀。

## 下一步

- 第一阶段：补 REST 详情和写接口，最小目标是 `hosts/:address`、`services/:id` 编辑、group CRUD 与成员写接口、managed-service 详情与日志。
- 第二阶段：把 `src/web/src/mockData.ts` 逐步替换成真实 API 读取，补加载态、空态、失败态和编辑动作。
- 第三阶段：补 `Groups`、`Agent Services` 的 visual QA，并收紧 `Hosts` 页面现有 mask。
- 第四阶段：处理扫描识别精度、favicon 落盘、安装打包与更完整手工验收。

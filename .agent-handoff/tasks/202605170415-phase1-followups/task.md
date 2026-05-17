# 首版实现后的补齐与验收计划

- Task ID: `202605170415-phase1-followups`
- Created At: `2026-05-17T04:19:13+08:00`
- Updated At: `2026-05-17T12:10:00+08:00`
- Status: `handoff-ready`

## 目标

- 要解决的问题：
  - 让首版从“骨架可跑”推进到“真实 API 已接、关键页面已验、安装链可复验、扫描误判已压住”的状态。
  - 把本轮真实完成项、剩余缺口和验证证据固定到仓库里，避免下个会话重新盘点。
- 完成后的可见结果：
  - 扫描页已经改成真实 API 驱动，并补了 `image2code-skill` 回归基线与 visual QA 报告。
  - 扫描页已经有刷新扫描入口和队列级取消入口。
  - 设置页已经上线，并接通顶部“配置”入口。
  - CLI 已补 `lsm hosts`、`lsm services`、`lsm export --format json/csv`。
  - `lsm serve` 已开始按 `quickScanIntervalSeconds` 触发后台扫描调度。
  - Web 轮询已经开始按 `uiRefreshIntervalSeconds` 生效，不再写死 30 秒。
  - Agent 服务页“暂停刷新”已经从禁用占位改成纯前端可切换状态。
  - 当前子网 `quick` 扫描已经有真实现场证据。
  - `refresh` 未再探测到的发现服务会回写成 `offline` 并保留最近在线时间。
  - `postinstall` 的交互式 `nmap` 提示已经有真实现场证据。
  - `Groups` / `Agent Services` 已有通过的 visual QA 报告。
  - 分组页与 Agent 服务页已经具备真实页面动作，不再只是展示层。
  - 图标已经进入正式 `IconAsset` + 本地内容路由链路。
  - `lsm serve` 启动时会主动执行图标治理和轻量检测，不再依赖首个 `/api/runtime/status` 请求。
  - Agent 服务页已经有 `claim existing service` 与“登记后自动启动再 release”页面级链路。
  - 主机发现已补 `arp -a` 与 `dns-sd` 两条辅助来源，并把 mDNS 类型扩到 `_http-alt._tcp` 和 `_services._dns-sd._udp` 枚举筛选。

## 范围

- 本轮已包含：
  - `src/server/` / `src/db/` 里的 REST 聚合层补齐。
  - `src/web/` 里的真实数据接入、基础加载/空/失败态、分组页 / Agent 服务页 / 扫描页 / 设置页动作接线。
  - `src/scanners/` 的误判修复、`arp` / `dns-sd` 辅助发现与回归测试。
  - npm 打包安装验收链和仓库内证据。
  - `image2code-skill` visual QA runner 在 `Groups` / `Agent Services` / `Scans` / `Settings` 上的真实报告。
  - 扫描页真实 API 接入与 `GET /api/scans` 聚合接口。
  - 设置页真实 API 接入与 `/settings` 路由。
  - CLI 的 `hosts` / `services` / `export --format json|csv`。
  - `lsm serve` 的后台扫描调度。
  - 前端轮询对 `uiRefreshIntervalSeconds` 的实际生效。
  - `IconAsset` 本地文件保存、内容路由、自定义上传和自动 favicon 回填。
  - `claim existing service` 页面链路与组合回归。
- 本轮仍未完成：
  - 还需要按 docs 做一轮最终完成度审计结论输出，明确强证据项和弱证据项。
  - 当前最主要的弱证据仍集中在 `full` 扫描面板完成态和 `uiRefreshIntervalSeconds` 浏览器侧节奏测量。
  - 当前最可能仍需实现的真实功能点是完全不带 `http/web` 语义的自定义 mDNS 面板类型纳入策略。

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

- 决策：图标正式链路要落到后端 `IconAsset` 和本地文件，不再允许前端继续把 `data:` URL 直接当最终方案。
- 原因：数据模型和扫描设计都要求自动 / 自定义图标进入本地数据目录，且可被后续缓存、去重和回填。
- 决策：`claim existing service` 要求先登记不占端口的受管记录，再执行 claim。
- 原因：如果先带端口做“登记服务意图”，会被端口冲突前置挡住，根本进不到 claim。
- 决策：主机发现先补 `arp -a`，再补 `dns-sd`。
- 原因：`arp` 成本更低、与现有主机记录模型更贴合，也更容易先形成可验证增量；`dns-sd` 再进一步补充 mDNS 场景。

## 验收标准

- npm test
- npm run typecheck
- npm run build
- node dist/cli/bin/lsm.js doctor
- lsm-mcp initialize / tools/list
- npm run verify:package-install
- `src/web/visual-qa/groups/visual-qa-report.json`
- `src/web/visual-qa/agent-services/visual-qa-report.json`
- `src/web/visual-qa/scans/visual-qa-report.json`
- `src/web/visual-qa/settings/visual-qa-report.json`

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
    - `Hosts`、`Groups`、`Agent Services`、`Scans`、`Settings` 改成真实 API 驱动。
    - `Groups` / `Agent Services` / `Scans` / `Settings` 已补 visual QA 报告并通过。
    - 扫描页已补：
      - `GET /api/scans` 当前任务 / 队列 / 最近任务聚合读取
      - 当前任务摘要、失败原因、主机数 / 服务数、队列展示
      - 轻量扫描 / 刷新扫描 / 全端口扫描 / 取消当前任务按钮接线
      - 队列级取消按钮
      - `src/web/ui-spec/scans.ui-spec.json`
      - 基于当前实现的回归基线图与 visual QA 报告
    - 设置页已补：
      - 顶栏“配置”按钮进入 `/settings`
      - `GET /api/config` 表单读取
      - `PATCH /api/config` 保存
    - `GET /api/runtime/status` 中 `environmentChecks` 展示
    - `nmap` 可用性 / 版本 / 检测时间 / 重新检测按钮
      - `uiRefreshIntervalSeconds` 保存后会影响页面轮询间隔
      - `src/web/ui-spec/settings.ui-spec.json`
      - 基于当前实现的回归基线图与 visual QA 报告
    - Agent 服务页已补：
      - “自动轮询”暂停开关改为纯前端可切换状态
    - 分组页已补：
      - 分组改名
      - 服务改名
      - 成员添加 / 移除
      - managed service 启停
      - 自定义图标 URL / 本地图标上传
      - 自动 favicon 切回
    - Agent 服务页已补：
      - 登记表单
      - start / stop / restart / release
      - claim existing service
      - 登记后自动启动再 `release`
      - MCP 调用记录与结构化返回预览
  - 图标链路：
    - 自定义上传进入 `IconAsset` + 本地文件
    - 自动 favicon 回填到 `/api/icon-assets/<id>/content`
    - 扫描新写入的服务图标也会尝试本地缓存
    - `buildRuntimeStatus` / 顶栏状态读取已能顺带触发图标 reconcile
    - `lsm serve` 启动成功后会后台触发一次图标治理 / 轻量检测
    - 安装后的 `lsm serve` 也会把历史 remote icon 服务回写成 `/api/icon-assets/<id>/content`
    - 新安装包的 `postinstall` 已直接写入 SQLite，不再残留旧 `environment-checks.json`
    - 交互 TTY 下检测不到 `nmap` 时，`postinstall` 会提示是否安装；拒绝后写入 `installDecision=declined`
  - 运行时：
    - 修复 `useApiResource` 自我 abort 导致页面一直停在 `loading`
    - 修复受管服务镜像改名会被 refresh 覆盖回旧值，并补 `tests/unit/runtime.test.ts`
    - 修复 `claimExistingService` 只给端口时对 `::1` / 本机现有进程的定位问题
    - 新增 `GET /api/scans` 聚合接口与 `listScans` 运行时分组逻辑，并补 `tests/unit/runtime.test.ts` / `tests/integration/server-api.test.ts`
    - `lsm serve` 启动成功后会创建后台扫描调度器，并在服务关闭时停止
    - 调度器会按 `quickScanIntervalSeconds` 触发后台扫描；空库时跑 `quick`，有历史服务时跑 `refresh`
    - 已有 `running` 扫描时，后台调度会跳过，不继续堆积任务
    - 遇到没有对应活跃任务的遗留 `pending` 记录时，会先清理为 `cancelled`
    - 配置更新后会触发后台调度 timer 立即重排
  - CLI：
    - 新增 `lsm hosts`
    - 新增 `lsm services`
    - 新增 `lsm export --format json`
    - 新增 `lsm export --format csv`
    - 补 `tests/unit/cli-program.test.ts`
  - 扫描识别与发现：
    - 不再把本项目面板误判成 `spring-boot`
    - 不再把前端回退路由返回的 `/v2/` 误判成 `docker-registry`
    - 已补 `arp -a` 解析与主机来源合并
    - 已补 `dns-sd` 浏览 `_http._tcp` / `_https._tcp` / `_http-alt._tcp` / `_webdav._tcp` / `_webdavs._tcp`
    - 已补 `_services._dns-sd._udp` 枚举，并用保守规则筛入明显偏 Web 的 TCP service type
    - 已能利用 TXT `path` 回填服务 URL
    - `refresh` 未再探测到的发现服务会回写成 `offline` 并保留最近在线时间
  - 安装打包：
    - 修复 tarball 缺少 `scripts/postinstall.mjs` 导致的全局安装失败
    - 新增 `verify-package-install` 自动验收脚本
    - 已实测 `npm pack`、隔离式全局安装、安装后的 `lsm doctor`、`lsm serve`、`lsm-mcp`
    - 安装验收已覆盖“服务启动后历史 remote icon 回写到 `/api/icon-assets/<id>/content` 且可读取内容”
    - 已确认安装包目录 `sqlitePresent=true`、`legacyChecksPresent=false`
- 未完成：
  - 尚未完成一轮按 docs 的最终完成度审计结论输出
  - `full` 扫描面板侧当前只有进入队列 / 待执行截图，还缺完成态留档
  - `uiRefreshIntervalSeconds` 还缺浏览器侧节奏测量证据
  - 完全不带 `http/web` 语义的自定义 mDNS 面板类型仍不会自动纳入
- 阻塞：
  - 当前没有硬阻塞

## 下一步

1. 先按 docs 做最终完成度审计，优先补强仍属弱证据的项
2. 再针对审计后仍成立的真实缺口继续实现，优先评估完全自定义的 mDNS 面板类型纳入策略

# 当前已验证基线

以下内容已经在当前 `main` 上实际跑过。

## 构建与测试

- `npm test`
  - 结果：通过，当前为 `17` 个测试文件、`66` 个用例。
- `npm run typecheck`
  - 结果：通过。
- `npm run build`
  - 结果：通过。

## CLI 与运行时

- `node dist/cli/bin/lsm.js doctor`
  - 结果：通过，能返回 `node`、`npm`、`data-dir`、`nmap` 的实时环境状态。
- `node dist/cli/bin/lsm.js hosts`
  - 结果：通过，能输出当前发现主机 JSON。
- `node dist/cli/bin/lsm.js services`
  - 结果：通过，能输出当前发现服务 JSON。
- `node dist/cli/bin/lsm.js export --format json`
  - 结果：通过，能同时导出 `hosts` 与 `services`。
- `node dist/cli/bin/lsm.js export --format csv`
  - 结果：通过，能输出服务维度 CSV 表头和记录行。
- `node dist/cli/bin/lsm.js agents install-rules --project-path <temp> --target codex-project --create-if-missing --yes`
  - 结果：通过，首次执行会创建临时项目 `AGENTS.md` 并写入 LSM 管理块；再次执行返回 `unchanged`，内容保持不变。
- 交互 TTY 下的 `node scripts/postinstall.mjs`
  - 结果：在检测不到 `nmap` 时会提示是否安装；输入 `n` 后不会中断执行，并会把 `installDecision=declined` 写入 SQLite。
- `npm run verify:package-install -- --report .agent-handoff/tasks/202605170415-phase1-followups/evidence/package-install-report.json`
  - 结果：通过，覆盖 `npm pack`、隔离式全局安装、安装后的 `lsm doctor`、`lsm serve`、`lsm-mcp` smoke。
  - 额外确认：安装后的包目录 `sqlitePresent=true`、`legacyChecksPresent=false`。
  - 额外确认：安装后的 `lsm serve` 启动即可把历史 remote icon 服务回写为 `/api/icon-assets/install-existing-auto-icon/content`，且内容接口返回 `installed-icon-asset`。
- `buildRuntimeStatus`
  - 结果：已具备顺带触发图标 reconcile 的入口；单个历史 remote icon 拉取失败不会再让整体状态读取失败。
- `lsm serve`
  - 结果：启动成功后会后台执行一次图标治理 / 轻量检测，不再依赖首个 `/api/runtime/status` 请求。
  - 结果：已具备后台扫描调度；在隔离 root 下把 `quickScanIntervalSeconds=1` 后，`lsm serve` 会生成后台 `quick` 扫描记录，并在已有 `running` 扫描时跳过下一轮。
  - 结果：配置更新后，后台调度 timer 会立即重排；遇到没有对应活跃任务的遗留 `pending` 记录时，会先清成 `cancelled`。

## MCP

- `lsm-mcp` 的 `initialize`
  - 结果：通过。
- `lsm-mcp` 的 `tools/list`
  - 结果：通过，当前工具列表返回 `11` 个工具。
- 真实 MCP 记录写入
  - 结果：通过，`get_service_status` 与 `list_services` 已写入当前数据库，Agent 服务页可显示调用记录与结构化预览。

## Web / REST

- `lsm serve --host 127.0.0.1 --port 4312`
  - 结果：服务能启动。
- `GET /api/scans`
  - 结果：通过，可返回 `currentScan`、`queue`、`recentScans` 三段数据，扫描页不再依赖本地 mock。
- `PATCH /api/services/:id`
  - 结果：通过，受管服务镜像改名不会再被下一次 refresh 覆盖回旧值。
- `POST /api/services/:id/icon-upload`
  - 结果：通过，上传图标会进入 `icon_assets` 与本地文件。
- `POST /api/services/:id/icon-sync-auto`
  - 结果：通过，自动 favicon 能回填成本地 `/api/icon-assets/<id>/content`。
- `GET /api/icon-assets/:id/content`
  - 结果：通过，返回本地图标内容。
- `POST /api/managed-services/:id/claim`
  - 结果：通过，先登记无端口记录再 claim 到现有运行进程可以成功。
- 分组页真实链路
  - 结果：通过页面完成服务改名、停止、重新启动、成员添加 / 移除、图标上传 / 自动图标切回。
- Agent 服务页真实链路
  - 结果：通过页面完成登记表单提交、`release`、`claim existing service`、登记后自动启动再 `release`。
  - 结果：Agent 服务页“自动轮询”按钮已从禁用占位改成可切换的纯前端暂停状态。
- 设置页真实链路
  - 结果：通过，顶栏“配置”按钮可进入 `/settings`，页面可展示并保存当前扫描配置与 `nmap` 检测状态。
  - 说明：`uiRefreshIntervalSeconds` 已有浏览器侧现场证据，设置成 `1` 秒后页面会自动吃到轮询结果变更。

## 扫描识别与发现

- `node dist/cli/bin/lsm.js scan --mode quick --target 127.0.0.1/32 --ports 4310`
  - 结果：通过，实际返回 `backendUsed=nmap`，并生成 `scanRunId=scan-20260517-024722288`。
- `node dist/cli/bin/lsm.js scan --mode quick --target 192.168.31.0/24`
  - 结果：通过，实际返回 `backendUsed=nmap`，`hostsDiscovered=7`、`servicesDiscovered=38`，`scanRunId=scan-20260517-035915121`。
- `node dist/cli/bin/lsm.js hosts`
  - 结果：通过，当前主机分组输出 `hostCount=11`，其中 `127.0.0.1`、`192.168.31.1`、`192.168.31.105` 等主机已按地址聚合。
- `node dist/cli/bin/lsm.js scan --mode full --target 127.0.0.1/32`
  - 结果：通过，实际返回 `backendUsed=nmap`，并生成 `scanRunId=scan-20260517-032317356`。
- `tests/integration/service-detection-regression.test.ts`
  - 结果：通过；本项目面板不会再误判成 `spring-boot`，跨站 `link rel="icon"` 也不会被自动图标跟随。
- 半真实探测 `createServerApp + probeServiceEndpoint`
  - 结果：本项目面板识别为 `unknown-web-service`，不再误判成 `spring-boot`。
- `tests/integration/scan-service.test.ts`
  - 结果：通过，扫描写库后自动图标会改成 `/api/icon-assets/<id>/content`，同时会合并 `arp` 与 `mdns` 的来源；枚举出的 `_http-alt._tcp` 也会带着 `path hint` 进入最终 URL；`refresh` 未再探测到的发现服务会回写成 `offline` 并保留最近在线时间。
- `tests/unit/scanners-network.test.ts`
  - 结果：通过，已覆盖 `arp -a` 输出解析与 CIDR 过滤。
- `tests/unit/mdns-discovery.test.ts`
  - 结果：通过，已覆盖 `dns-sd` 浏览输出解析、TXT `path` 解析、`_services._dns-sd._udp` 枚举筛选和超时结束子进程。

## 前端视觉验收

- `src/web/visual-qa/hosts/visual-qa-report.json`
  - 结果：`passed=true`。
- `src/web/visual-qa/groups/visual-qa-report.json`
  - 结果：`passed=true`。
- `src/web/visual-qa/agent-services/visual-qa-report.json`
  - 结果：`passed=true`。
- `src/web/visual-qa/scans/visual-qa-report.json`
  - 结果：`passed=true`，当前实现基线与目标页 `diffPixels=0`。
- `src/web/visual-qa/scans/manual-flow-full-scan-pending.png`
  - 结果：已记录真实 `full` 扫描任务在面板中进入队列 / 待执行状态。
- `src/web/visual-qa/scans/manual-flow-full-scan-ui-pending.png`
  - 结果：已记录受控 `mode=full` 任务的面板队列态。
- `src/web/visual-qa/scans/manual-flow-full-scan-ui-completed.png`
  - 结果：已记录受控 `mode=full` 任务的面板完成态，`progress.percent=100`。
- `src/web/visual-qa/settings/visual-qa-report.json`
  - 结果：`passed=true`。
- `src/web/visual-qa/hosts/manual-flow-ui-refresh-interval.png`
  - 结果：已记录 `uiRefreshIntervalSeconds=1` 时页面在不手动刷新的情况下自动显示新服务名。
- `src/web/visual-qa/hosts/manual-flow-ui-refresh-interval.png`
  - 结果：已记录 `uiRefreshIntervalSeconds=1` 时，页面在不手动刷新的情况下自动显示新服务名。

## 已知限制

- 完全不带 `http/web` 语义的自定义 mDNS 面板类型仍不会自动纳入。
- `export --format csv` 当前只导出服务维度，不含 hosts 维度 CSV。
- 还没做一轮按 docs 的最终完成度审计。

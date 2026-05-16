# 当前已验证基线

以下内容已经在当前 `main` 上实际跑过。

## 构建与测试

- `npm test`
  - 结果：通过，当前为 `13` 个测试文件、`31` 个用例。
- `npm run typecheck`
  - 结果：通过。
- `npm run build`
  - 结果：通过。

## CLI 与运行时

- `node dist/cli/bin/lsm.js doctor`
  - 结果：通过，能返回 `node`、`npm`、`data-dir`、`nmap` 的实时环境状态。
- `npm run verify:package-install -- --report .agent-handoff/tasks/202605170415-phase1-followups/evidence/package-install-report.json`
  - 结果：通过，覆盖 `npm pack`、隔离式全局安装、安装后的 `lsm doctor`、`lsm serve`、`lsm-mcp` smoke。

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
- `PATCH /api/services/:id`
  - 结果：通过，受管服务镜像改名不会再被下一次 refresh 覆盖回旧值。
- 分组页真实链路
  - 结果：通过页面完成服务改名、停止、重新启动、成员添加 / 移除、自定义图标 URL 设置。
- Agent 服务页真实链路
  - 结果：通过页面完成登记表单提交与 `release`。

## 扫描识别

- `tests/integration/service-detection-regression.test.ts`
  - 结果：通过。
- 半真实探测 `createServerApp + probeServiceEndpoint`
  - 结果：本项目面板识别为 `unknown-web-service`，不再误判成 `spring-boot`。

## 前端视觉验收

- `src/web/visual-qa/hosts/visual-qa-report.json`
  - 结果：`passed=true`。
- `src/web/visual-qa/groups/visual-qa-report.json`
  - 结果：`passed=true`。
- `src/web/visual-qa/agent-services/visual-qa-report.json`
  - 结果：`passed=true`。

## 已知限制

- 本地图标上传当前直接写 data URL，还没有走 `IconAsset` + 本地文件落盘链路。
- Agent 服务页还没有“未登记扫描服务手动纳入管理”的页面级链路。
- `postinstall` 仍是“写 JSON，运行时再导入 SQLite”的旧思路。

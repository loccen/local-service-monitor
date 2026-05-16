# 当前已验证基线

以下内容已经在合并后的 `main` 上实际跑过。

## 构建与测试

- `npm test`
  - 结果：通过，当前为 `12` 个测试文件、`30` 个用例。
- `npm run typecheck`
  - 结果：通过。
- `npm run build`
  - 结果：通过。

## CLI 与运行时

- `node dist/cli/bin/lsm.js doctor`
  - 结果：通过，能返回 `node`、`npm`、`data-dir`、`nmap` 的实时环境状态。
- `npm run verify:package-install -- --report .agent-handoff/tasks/202605170415-phase1-followups/evidence/package-install-report.json`
  - 结果：通过，包含 `npm pack`、隔离式全局安装、安装后的 `lsm doctor`、`lsm serve`、`lsm-mcp` smoke。

## MCP

- `lsm-mcp` 的 `initialize`
  - 结果：通过。
- `lsm-mcp` 的 `tools/list`
  - 结果：通过，当前工具列表返回 `11` 个工具。

## Web / REST

- `lsm serve --host 127.0.0.1 --port 4311`
  - 结果：服务能启动。
- `curl http://127.0.0.1:4311/api/config`
  - 结果：有返回。
- `curl -X POST http://127.0.0.1:4311/api/groups`
  - 结果：能创建分组。
- `curl http://127.0.0.1:4311/api/groups`
  - 结果：能读到刚创建的分组。

## 扫描识别

- `tests/integration/service-detection-regression.test.ts`
  - 结果：通过。
- 半真实探测 `createServerApp + probeServiceEndpoint`
  - 结果：本项目面板识别为 `unknown-web-service`，不再误判成 `spring-boot`。

## 前端视觉验收

- `src/web/visual-qa/hosts/visual-qa-report.json`
  - 结果：`passed=true`。

## 已知限制

- `Groups` 和 `Agent Services` 还没有 visual QA。
- 自动 favicon 仍然只记录远程地址，没有本地缓存与去重。
- `postinstall` 仍是“写 JSON，运行时再导入 SQLite”的旧思路。

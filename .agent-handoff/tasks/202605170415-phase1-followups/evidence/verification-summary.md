# 当前已验证基线

以下内容已经在 `main` 上实际跑过，不是只看代码得出的判断。

## 构建与测试

- `npm test`
  - 结果：通过，当前为 `11` 个测试文件、`25` 个用例。
- `npm run build`
  - 结果：通过。

## CLI 与运行时

- `node dist/cli/bin/lsm.js doctor`
  - 结果：通过，能返回 `node`、`npm`、`data-dir`、`nmap` 的实时环境状态。
- `node dist/cli/bin/lsm.js scan --mode quick --target 127.0.0.1/32 --ports 4310`
  - 结果：通过，真实扫描可完成并写入 SQLite。

## MCP

- `lsm-mcp` 的 `initialize`
  - 结果：通过。
- `lsm-mcp` 的 `tools/list`
  - 结果：通过，当前工具列表可返回。

## Web / REST

- `lsm serve --host 127.0.0.1 --port 4310`
  - 结果：服务能启动。
- `curl http://127.0.0.1:4310/api/runtime/status`
  - 结果：有返回。
- `curl http://127.0.0.1:4310/api/agents`
  - 结果：有返回。
- `curl http://127.0.0.1:4310/api/groups`
  - 结果：有返回。
- `curl http://127.0.0.1:4310/api/services`
  - 结果：有返回，且能读到刚才扫描写入的本机服务。

## 前端视觉验收

- `src/web/visual-qa/hosts/visual-qa-report.json`
  - 结果：`passed=true`。

## 已知限制

- `Groups` 和 `Agent Services` 还没有 visual QA。
- 当前主机页虽然通过 visual QA，但仍使用了部分 mask。
- `serviceType` 存在误判，不影响扫描能否完成，但会影响分类精度。

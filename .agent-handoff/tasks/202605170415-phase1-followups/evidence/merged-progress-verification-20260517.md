# 合并后主线验证（2026-05-17）

## 覆盖范围

- REST 详情与写接口
- 前端真实 API 接入
- 服务识别误判修复
- npm 打包与隔离式全局安装验收

## 执行命令

```bash
npm test
npm run typecheck
npm run build
node dist/cli/bin/lsm.js doctor
node --input-type=module --eval '...LsmMcpServer initialize/tools-list...'
npm run verify:package-install -- --report .agent-handoff/tasks/202605170415-phase1-followups/evidence/package-install-report.json
node --input-type=module --eval '...createServerApp + probeServiceEndpoint 半真实探测...'
```

## 结果

- `npm test`
  - 通过，`12` 个测试文件、`30` 个用例。
- `npm run typecheck`
  - 通过。
- `npm run build`
  - 通过，Node 构建和 Web 构建都完成。
- `node dist/cli/bin/lsm.js doctor`
  - 通过，`dataDir`、`nmap`、`node`、`npm` 四项环境检查正常。
- `lsm-mcp initialize/tools/list`
  - 通过，服务名是 `lsm-mcp`，当前工具数 `11`。
- `npm run verify:package-install`
  - 通过，当前 tarball `199522` bytes。
  - 隔离式 `npm install -g --prefix <temp> <tgz>` 成功。
  - 安装后的 `lsm doctor`、`lsm serve`、`lsm-mcp` smoke 成功。
- 半真实探测
  - 通过，本项目面板识别结果为 `unknown-web-service`，没有再误判成 `spring-boot`。

## 说明

- `node:sqlite` experimental warning 仍然会出现，这是当前已知现象，不视为失败。
- 当前半真实探测仍会把 `iconUrl` 指向远程 `/favicon.ico`，说明 favicon 只做了 URL 记录，还没有本地缓存。

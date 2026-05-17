# npm 打包与安装验收记录

## 背景

- 目标：验证 npm 发布产物能完成 `npm pack`、隔离式全局安装、`lsm doctor`、`lsm serve` 和 `lsm-mcp` 基本握手。
- 时间：`2026-05-17`
- 执行位置：`/Users/loccen/Documents/local-service-monitor`

## 先发现的问题

- 原始 `package.json` 的 `files` 只写了 `dist`、`docs`、`src/db/migrations`，没有把 `scripts/postinstall.mjs` 打进包。
- 直接安装原始 tarball 时，`npm install -g --prefix "$TMP_PREFIX" ./local-service-monitor-0.1.0.tgz` 失败，报错 `Cannot find module .../scripts/postinstall.mjs`。
- 原始 tarball 还把 `docs/assets/` 中的大图一并发布，`npm pack --json` 显示包体约 `14.08 MB`，明显超出安装所需内容。

## 本轮改动

- `package.json`
  - 把 `scripts/postinstall.mjs` 加入发布清单。
  - 只保留 `docs/npm-installation.md`，不再把 `docs/assets/` 等大体积设计素材带进 npm 包。
  - 新增 `npm run verify:package-install`。
- `scripts/verify-package-install.mjs`
  - 自动执行 `npm run build`、`npm pack --json`、`npm install -g --prefix <temp>`。
  - 用安装后的 `lsm` 实测 `doctor` 和 `serve`。
  - 在安装后的 `run-root` 里预置“历史 remote icon + 已落库 IconAsset”样本。
  - 验证安装后的 `lsm serve` 启动即会把 `Service.iconUrl` 回写成 `/api/icon-assets/<id>/content`，并能读到本地图标内容。
  - 用安装后的 `lsm-mcp` 实测 `initialize` / `tools/list`。
  - 把结果写到 `package-install-report.json`。

## 复验命令

- `npm run verify:package-install -- --report .agent-handoff/tasks/202605170415-phase1-followups/evidence/package-install-report.json`

## 复验结果

- `npm pack --json`
  - 通过。
  - 新 tarball 大小：`229327` bytes。
  - 解包大小：`973023` bytes。
- `npm install -g --prefix <temp> <tgz>`
  - 通过。
  - 安装输出：`added 77 packages in 3s`
  - 说明：非交互环境下即使新增了 `nmap` 可交互提示逻辑，也不会阻断安装。
- `lsm doctor`
  - 通过。
  - 返回 `data-dir`、`nmap`、`node`、`npm` 四项环境检查，均为 `available=true`。
- `lsm serve --host 127.0.0.1 --port 65137`
  - 通过。
  - 启动日志包含“启动轻量检测完成”。
  - `GET /api/runtime/status` 返回正常。
  - `GET /api/groups` 返回 `{ "groups": [] }`。
  - 预置的历史 remote icon 服务已回写成 `/api/icon-assets/install-existing-auto-icon/content`。
  - 对应图标内容接口返回 `installed-icon-asset`。
- `lsm-mcp`
  - 通过。
  - `initialize` 返回 `serverInfo.name = "lsm-mcp"`、`version = "0.1.0"`。
  - `tools/list` 返回 `11` 个工具。

## 注意事项

- `node:sqlite` experimental warning 仍然存在，但这次 `doctor`、`serve`、`lsm-mcp` 都是在 warning 存在时成功完成的，不应把它视为失败。
- 这次验收默认使用临时 `--prefix`，目的是验证发布产物本身，同时避免污染开发机现有全局 npm 环境。
- 更完整的业务手工验收仍未覆盖，例如真实扫描结果、前端页面交互、受管服务流程和 agent 规则写入。

## 证据文件

- 机器可读报告：`package-install-report.json`

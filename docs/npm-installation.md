# npm 发布与安装设计

## 发布目标

最终交付为 npm 包，建议包名先使用 `local-service-monitor` 或发布前确定的 scoped 包名。安装后暴露 `lsm` 命令和 `lsm-mcp` 命令。

## package.json 要求

- `bin.lsm`：指向 CLI 入口。
- `bin.lsm-mcp`：指向 MCP 服务入口，便于 agent 配置调用。
- `postinstall`：运行安装期环境检测脚本。
- `engines.node`：声明最低 Node 版本，建议 `>=22`。
- `files`：只发布 `dist`、`scripts/postinstall.mjs`、迁移文件和必要文档，不把原型图等大体积设计素材带进 npm 包。

## 安装脚本策略

- 必须依赖尽量放在 npm 依赖中，由 npm 自身安装。
- 必要环境检测包括 Node 版本、平台、数据目录写入权限和可执行文件 PATH。
- 安装期环境检测结果直接写入 SQLite 统一数据入口；旧 `environment-checks.json` 只作为历史兼容迁移来源，不再作为新安装的主事实源。
- 应用启动时要顺带执行一次图标资产治理：把历史保存在 `Service.iconUrl` 里的 remote favicon / 自定义 URL 迁回正式 `IconAsset` 公共路径，优先复用已落库资产，不要求每次都重新拉远端。
- 如果出现未来确实必须的系统依赖，安装脚本可按平台调用 Homebrew、apt、dnf、pacman、winget 或 choco；无法自动安装时给出明确错误并退出。
- `nmap` 是可选增强依赖。安装脚本检测不到 `nmap` 时，在可交互 TTY 中提示用户是否安装；非交互环境只打印提示，不阻断 npm 安装。
- 用户拒绝安装 `nmap` 时，应用继续使用内置扫描器。
- 安装脚本不得收集或上传本机网络信息。
- 安装脚本可检测 Codex/Claude 规则文件位置，但修改 AGENTS.md 或 CLAUDE.md 必须得到用户确认；非交互安装不得修改这些文件。
- 自动写入规则前必须创建备份，并且只维护 LSM 标记块内的内容。

## 平台安装建议

- macOS：优先使用 Homebrew 安装 `nmap`。
- Linux：按发行版选择 `apt install nmap`、`dnf install nmap` 或 `pacman -S nmap`。
- Windows：优先检测 `winget`，其次检测 Chocolatey。

应用启动时也要执行一次轻量检测，不能只依赖 npm 安装期结果。

## 本地验收命令

- 构建：`npm run build`
- 打包：`npm pack --json`
- 隔离式全局安装：`npm install -g --prefix "$TMP_PREFIX" <tgz>`
- 安装后验收：`PATH="$TMP_PREFIX/bin:$PATH" lsm doctor`
- 面板 smoke：`PATH="$TMP_PREFIX/bin:$PATH" lsm serve --host 127.0.0.1 --port <port>`
- MCP smoke：`PATH="$TMP_PREFIX/bin:$PATH" lsm-mcp`
- 仓库内一键验收：`npm run verify:package-install`
- 安装后额外核对：
  - 已安装包目录下存在 `.data/lsm.sqlite`
  - 已安装包目录下不存在 `.data/install/environment-checks.json`
  - 历史 remote icon 服务在启动后会回写成 `/api/icon-assets/<id>/content`

这里推荐临时 `--prefix`，目的是复验发布产物本身，又不污染开发机原有全局 npm 环境。

## MCP 配置建议

- Codex：通过用户确认后的配置或规则说明，让 agent 调用 `lsm-mcp`。
- Claude：通过用户确认后的 MCP 配置和 `CLAUDE.md` 规则说明，让 agent 调用 `lsm-mcp`。
- 若无法自动定位配置文件，`lsm agents doctor` 给出当前平台的候选路径和手动配置片段。

## 默认配置

- 默认 CIDR：自动读取默认路由网卡。
- 常见 Web 端口：`80, 443, 3000, 3001, 5000, 5173, 5174, 8000, 8080, 8081, 8443, 9000, 9090, 18080, 18081`。
- TCP 连接超时：`800ms`。
- HTTP 请求超时：`1500ms`。
- 局域网并发：默认 `128`，允许配置。
- 定时扫描间隔：默认 `10` 分钟。
- 扫描后端：默认 `auto`，优先 `nmap`，失败时使用内置扫描器。
- MCP 服务：默认启用 stdio 模式，命令为 `lsm-mcp`；HTTP/SSE 模式后续按需增加。
- Agent 规则写入：默认需要用户确认，非交互环境只提示。
- 数据目录：默认使用项目内 `.data/`，加入 `.gitignore`。

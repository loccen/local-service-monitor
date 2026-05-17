# local-service-monitor

本机与局域网 Web 服务发现与管理工具，提供中文 Web 面板、CLI 和 MCP 服务。

它面向两类场景：

- 你想快速盘点本机和局域网里有哪些 HTTP / HTTPS 服务在跑，它们在哪台主机、用什么端口、最近是否在线。
- 你想让 Codex、Claude 之类的 agent 统一登记、启动、停止、重启和接管本地开发服务，而不是每个工具各自维护一套状态。

当前主干已经具备首版可用能力，核心功能、界面和安装验证链路都已落到代码与测试中。

![Hosts 页面预览](src/web/visual-qa/hosts/actual.png)

## 功能概览

- 自动发现本机监听端口，以及当前局域网中的常见 Web 服务。
- 扫描后端支持 `nmap` 和内置扫描器；默认自动选择，缺少 `nmap` 时会回退。
- 中文 Web 面板包含 `Hosts`、`Groups`、`Agent Services`、`Scans`、`Settings` 五个页面。
- 使用 SQLite 持久化服务、分组、扫描记录、图标资产、受管服务和 MCP 调用摘要。
- `lsm` CLI 支持服务启动、扫描、导出、环境检查、agent 规则写入和受管服务操作。
- `lsm-mcp` 通过 stdio 暴露 MCP 工具，供 agent 管理本地开发服务。
- 支持自动 favicon、本地图标上传、图标资产缓存和内容路由。
- 支持分组整理、服务改名、一键打开、认领现有进程、释放管理关系。

## 适用场景

- 本机开发机服务盘点：确认哪些项目已经在跑、占了哪些端口、最近何时在线。
- 局域网服务巡检：快速看出同网段里哪些 Web 服务可达。
- agent 工作台：让 AI 通过统一 MCP 工具管理本地项目服务，避免重复起服务或误占端口。
- 本地演示环境整理：把服务按分组归类，保留图标、名称和最近打开记录。

## 界面预览

- [Hosts 页面](src/web/visual-qa/hosts/actual.png)
- [Groups 页面](src/web/visual-qa/groups/actual.png)
- [Agent Services 页面](src/web/visual-qa/agent-services/actual.png)
- [Scans 页面](src/web/visual-qa/scans/actual.png)
- [Settings 页面](src/web/visual-qa/settings/actual.png)

## 运行要求

- Node.js `>= 22`
- npm
- `nmap` 可选
  - 已安装时会优先用于扫描
  - 未安装时仍可使用内置扫描器

## 快速开始

### 1. 从源码运行

```bash
npm install
npm run build
node dist/cli/bin/lsm.js doctor
node dist/cli/bin/lsm.js serve --host 127.0.0.1 --port 3210
```

启动后访问 [http://127.0.0.1:3210](http://127.0.0.1:3210)。

首次没有明确扫描网段时，程序会在扫描阶段结合本机路由信息推断当前 CIDR；也可以在 Settings 页面手动修改。

### 2. 直接跑一次扫描

```bash
node dist/cli/bin/lsm.js scan --mode quick
node dist/cli/bin/lsm.js hosts
node dist/cli/bin/lsm.js services
```

### 3. 作为 MCP 服务启动

```bash
node dist/mcp/bin/lsm-mcp.js
```

如果你已经把包安装到全局，也可以直接使用：

```bash
lsm serve
lsm scan --mode quick
lsm-mcp
```

## 常用命令

```bash
# 启动 Web 面板与 REST API
lsm serve --host 127.0.0.1 --port 3210

# 执行扫描
lsm scan --mode quick
lsm scan --mode full --target 192.168.31.0/24
lsm scan --mode quick --scanner builtin
lsm scan --mode quick --scanner nmap

# 查看与导出结果
lsm hosts
lsm services
lsm export --format json
lsm export --format csv

# 检查环境
lsm doctor

# 检测与写入 agent 规则
lsm agents detect
lsm agents doctor
lsm agents install-rules --yes

# 管理受管服务
lsm service start --name frontend --cwd . -- npm run dev
lsm service stop <managed-service-id>
lsm service restart <managed-service-id>
```

## MCP 能力

`lsm-mcp` 当前通过 stdio 提供以下工具：

- `register_service_intent`
- `start_service`
- `stop_service`
- `restart_service`
- `list_services`
- `get_service_status`
- `claim_existing_service`
- `release_service`
- `detect_agent_rules`
- `preview_agent_rule_write`
- `write_agent_rule_block`

适合让 agent 在启动本地项目时先查询已有服务，再决定复用、重启还是换端口。

## Web 面板与 API

启动 `lsm serve` 后，会同时提供 Web 面板和 REST API。

常用接口包括：

- `GET /api/health`
- `GET /api/runtime/status`
- `GET /api/hosts`
- `GET /api/services`
- `GET /api/groups`
- `GET /api/managed-services`
- `GET /api/scans`
- `GET /api/config`

更完整的接口说明见 [docs/api-cli-design.md](docs/api-cli-design.md)。

## 数据目录

运行期数据默认写入仓库根目录下的 `.data/`：

- `.data/lsm.sqlite`：SQLite 主库
- `.data/icons/`：图标资产
- `.data/logs/`：受管服务日志
- `.data/install/`：安装与环境检查相关数据

这些内容属于本地运行状态，不建议提交到版本库。

## 开发命令

```bash
npm test
npm run typecheck
npm run build
npm run verify:package-install
node dist/cli/bin/lsm.js doctor
```

如果你要验证 MCP 入口，可以额外检查：

```bash
node dist/mcp/bin/lsm-mcp.js
```

## 仓库结构

```text
src/
  cli/       lsm CLI 入口
  core/      共享类型、默认配置、路径、图标与日志能力
  db/        SQLite 数据层与迁移
  install/   安装期与运行期环境检查
  mcp/       lsm-mcp 服务与受管服务管理
  scanners/  内置扫描器、nmap 适配、HTTP 指纹与 mDNS 发现
  server/    REST API、静态资源服务、后台扫描调度
  web/       Vite + React 中文前端
tests/
docs/
```

## 文档索引

- [docs/implementation-plan.md](docs/implementation-plan.md)：产品目标与阶段安排
- [docs/data-model.md](docs/data-model.md)：数据模型
- [docs/scanning-design.md](docs/scanning-design.md)：扫描与识别设计
- [docs/agent-mcp-design.md](docs/agent-mcp-design.md)：MCP 与受管服务设计
- [docs/api-cli-design.md](docs/api-cli-design.md)：CLI 与 API 设计
- [docs/web-ui-design.md](docs/web-ui-design.md)：Web 交互与页面设计
- [docs/verification-plan.md](docs/verification-plan.md)：测试与验收计划
- [docs/prototype-data-coverage.md](docs/prototype-data-coverage.md)：原型与数据契约对照

## 当前说明

- `node:sqlite` 可能打印 experimental warning，这不是失败。
- 服务类型识别目前偏保守，目标是优先减少误判。
- 完全不带 HTTP / Web 语义的自定义 mDNS 类型，目前还没有全部纳入扫描结果。
- 仓库当前还没有补 `LICENSE` 文件；如果准备公开发布，建议补齐许可协议。

## 贡献

欢迎 issue 和 PR。提交前建议至少执行：

```bash
npm test
npm run build
node dist/cli/bin/lsm.js doctor
```

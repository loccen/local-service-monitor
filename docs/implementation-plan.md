# 本机与局域网 Web 服务自动发现工具实施计划

## 目标

构建一个可在本机运行的服务发现工具，用于自动检测本机和当前局域网内的 Web 服务，按主机和用户分组展示，识别服务类型，并提供中文 Web 面板、CLI 与 `lsm-mcp`。

第一版以 Node.js + TypeScript 实现，最终以 npm 包交付。`nmap` 是可选增强依赖：已安装时优先使用，未安装或执行失败时自动使用内置扫描器。

## 文档索引

后续给子代理派任务时，优先只提供本文件和对应领域文档，避免把全部细节一次性丢给同一个 agent。

| 文档 | 适合交给的子任务 | 内容范围 |
| --- | --- | --- |
| [scanning-design.md](scanning-design.md) | 扫描与识别实现 | 网卡/CIDR、端口扫描、`nmap` 适配、HTTP 指纹、favicon |
| [agent-mcp-design.md](agent-mcp-design.md) | MCP 与 agent 服务管理 | `lsm-mcp` 工具、受管进程、端口冲突返回、Codex/Claude 规则写入 |
| [data-model.md](data-model.md) | SQLite schema 与仓储 | Host、Service、分组、图标、扫描任务、受管服务、agent 集成 |
| [api-cli-design.md](api-cli-design.md) | REST API 与 CLI | `lsm` 命令、REST 接口、配置接口、扫描任务接口 |
| [web-ui-design.md](web-ui-design.md) | Web 前端实现 | 主机页、分组页、Agent 服务页、详情抽屉、原型图引用 |
| [npm-installation.md](npm-installation.md) | npm 发布与安装体验 | `package.json`、`postinstall`、可选依赖、平台检测、默认配置 |
| [verification-plan.md](verification-plan.md) | 测试与验收 | 单元测试、集成测试、手动验收、注意事项 |
| [prototype-data-coverage.md](prototype-data-coverage.md) | 原型与数据契约核对 | 原型功能覆盖矩阵、已补字段、删减功能 |

## 已确认决策

- 技术栈：Node.js + TypeScript。
- 产品形态：中文 Web 面板 + CLI + MCP 服务。
- 发布形态：npm 包，安装后暴露 `lsm` 与 `lsm-mcp`。
- 默认扫描范围：当前主机所在子网，例如 `192.168.31.0/24`，后续允许配置其它 CIDR。
- 扫描后端：默认 `auto`，有 `nmap` 时优先使用；失败或不可用时回退内置扫描器。
- 本机进程信息：使用 `lsof` 获取监听端口、PID、进程名和绑定地址。
- 数据保存：使用本地 SQLite。
- 服务整理：服务可设置名称、分组、自定义图标，并支持一键打开。
- Agent 服务管理：通过 `lsm-mcp` 管理 agent 启动的本地开发服务。
- 端口冲突处理：冲突信息通过 MCP 结构化返回给 agent，Web UI 不提供运行时人工确认按钮。
- 安装体验：必要依赖自动检测；`nmap` 等可选依赖在可交互终端提示用户决定。

## 建议项目结构

```text
src/
  cli/        # lsm 命令行入口
  core/       # 网卡识别、CIDR、配置、扫描调度、共享类型
  db/         # SQLite schema、迁移、仓储
  install/    # npm 安装期检测、平台依赖提示和安装辅助
  mcp/        # lsm-mcp 工具定义、agent 服务管理和规则写入
  scanners/   # 内置扫描器与 nmap 扫描器适配层
  server/     # REST API、静态资源服务、扫描任务接口
  web/        # Vite + React 中文面板
tests/
  unit/
  integration/
docs/
```

首版可以使用单包项目，不需要一开始拆成多包。若后续实现中模块边界变复杂，再考虑 npm workspace。

## 实施安排

### 0. 项目基础

目标：建立可构建、可测试、可发布的基础工程。

主要任务：

- 初始化 `package.json`、TypeScript、测试框架、构建脚本、lint/format 脚本。
- 建立 `src/`、`tests/`、`.gitignore` 和 npm bin 入口。
- 定义共享配置加载、日志接口和基础错误类型。

参考文档：

- [npm-installation.md](npm-installation.md)
- [verification-plan.md](verification-plan.md)

### 1. 数据与配置

目标：先准备稳定的数据结构，减少后续模块互相等待。

主要任务：

- 建立 SQLite schema、迁移和仓储接口。
- 实现默认配置、数据目录、扫描参数和安装检测状态保存。
- 覆盖服务名称、分组、自定义图标、扫描历史和受管服务。

参考文档：

- [data-model.md](data-model.md)
- [npm-installation.md](npm-installation.md)

### 2. 扫描与服务识别

目标：实现本机与局域网 Web 服务发现。

主要任务：

- 实现网卡识别、CIDR 解析和默认子网选择。
- 实现本机监听端口读取。
- 实现 `BuiltinScanner` 和 `NmapScanner`。
- 实现 HTTP/HTTPS 指纹识别、favicon 自动获取和服务状态刷新。

参考文档：

- [scanning-design.md](scanning-design.md)
- [data-model.md](data-model.md)

### 3. MCP 与受管服务

目标：让 Codex、Claude 等 agent 通过 `lsm-mcp` 管理本地开发服务。

主要任务：

- 实现 MCP 工具定义和 stdio 入口。
- 实现服务注册、启动、停止、重启、状态查询。
- 实现端口冲突结构化返回，包括占用服务、PID、URL、stdout/stderr 摘要和日志路径。
- 实现 Codex/Claude 规则检测、预览、备份和标记块写入。

参考文档：

- [agent-mcp-design.md](agent-mcp-design.md)
- [data-model.md](data-model.md)
- [api-cli-design.md](api-cli-design.md)

### 4. CLI 与 REST API

目标：提供 Web 和自动化调用所需的服务端接口。

主要任务：

- 实现 `lsm serve`、`lsm scan`、`lsm doctor`、`lsm agents`、`lsm service`。
- 实现主机、服务、分组、扫描任务、受管服务和配置 REST API。
- 保证 CLI、REST API 和 MCP 复用同一套核心能力，不重复写业务逻辑。

参考文档：

- [api-cli-design.md](api-cli-design.md)
- [scanning-design.md](scanning-design.md)
- [agent-mcp-design.md](agent-mcp-design.md)

### 5. Web 面板

目标：实现可日常使用的中文 Web UI。

主要任务：

- 实现主机页、分组页、Agent 服务页和扫描任务状态。
- 实现服务详情抽屉、服务名称编辑、分组设置、图标设置和一键打开。
- 分组页只展示当前分组内服务；完整受管服务管理只放在 Agent 服务页。
- 对齐 `docs/assets` 下三张 2K 原型图。

参考文档：

- [web-ui-design.md](web-ui-design.md)
- [api-cli-design.md](api-cli-design.md)
- [data-model.md](data-model.md)

### 6. 安装、打包与体验检查

目标：让用户通过 npm 安装后即可运行，并能清楚看到环境状态。

主要任务：

- 实现 `postinstall` 环境检测。
- 实现 `lsm doctor`。
- 支持可选安装 `nmap`，用户拒绝后仍可使用内置扫描器。
- 验证 `npm pack` 和 `npm install -g <tgz>`。

参考文档：

- [npm-installation.md](npm-installation.md)
- [verification-plan.md](verification-plan.md)

### 7. 验收与修正

目标：把功能、安装和本机使用链路检查完整。

主要任务：

- 跑单元测试、集成测试、构建和本机扫描验收。
- 验证有 `nmap` 和无 `nmap` 两种扫描后端。
- 验证 `lsm-mcp` 可被本地 MCP 客户端启动并返回工具列表。
- 验证 agent 重复启动、端口冲突、复用已有服务等场景。

参考文档：

- [verification-plan.md](verification-plan.md)

## 子代理派发建议

派发子代理时建议使用以下输入组合：

- 扫描子代理：本文件 + [scanning-design.md](scanning-design.md) + [data-model.md](data-model.md) 中 Host/Service/ScanRun。
- 数据子代理：本文件 + [data-model.md](data-model.md)。
- MCP 子代理：本文件 + [agent-mcp-design.md](agent-mcp-design.md) + [data-model.md](data-model.md) 中 ManagedService/AgentIntegration。
- API/CLI 子代理：本文件 + [api-cli-design.md](api-cli-design.md) + 相关领域文档。
- Web 子代理：本文件 + [web-ui-design.md](web-ui-design.md) + 三张原型图 + [api-cli-design.md](api-cli-design.md)。
- 安装子代理：本文件 + [npm-installation.md](npm-installation.md)。
- QA 子代理：本文件 + [verification-plan.md](verification-plan.md)。
- 契约核对子代理：本文件 + [prototype-data-coverage.md](prototype-data-coverage.md) + 相关领域文档。

主代理整合时需要核对跨模块契约，尤其是：

- Service、ManagedService、ScanRun 的字段是否一致。
- REST API、Web UI、MCP 返回结构是否一致。
- `nmap` 不可用时是否能回退内置扫描器。
- 端口冲突是否只通过 MCP 结构化返回给 agent，不在 Web UI 中要求用户实时决策。
- 用户设置的服务名称、分组和自定义图标是否不会被扫描刷新覆盖。

## 当前原型图

- 分组页：[assets/prototype-group-page-2k.png](assets/prototype-group-page-2k.png)
- 主机页：[assets/prototype-hosts-page-2k.png](assets/prototype-hosts-page-2k.png)
- Agent 服务页：[assets/prototype-agent-services-page-2k.png](assets/prototype-agent-services-page-2k.png)

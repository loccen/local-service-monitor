# 本机与局域网 Web 服务自动发现工具实施计划

## 目标

构建一个可在本机运行的服务发现工具，用于自动检测本机和当前局域网内的 Web 服务，并按主机归类展示。工具需要识别服务类型、保存历史结果，并提供中文 Web 面板与 CLI。

第一版不把 `nmap` 作为硬性依赖，不要求 root 权限。扫描能力保留 Node.js 自带 TCP 连接、HTTP/HTTPS 请求，以及 macOS 可用的 `lsof`、`arp`、`dns-sd` 作为基础来源。

如果运行环境已安装 `nmap`，扫描层应优先使用 `nmap` 完成局域网主机发现、端口扫描和服务版本识别；未安装时自动回退到内置扫描器。

## 已确认决策

- 技术栈：Node.js + TypeScript。
- 产品形态：Web 面板 + CLI，最终以 npm 包发布。
- 默认扫描范围：当前主机所在子网，例如 `192.168.31.0/24`，后续允许配置其它 CIDR。
- 端口策略：本机读取全部监听端口；局域网定时扫描使用常见 Web 端口、历史已发现端口和辅助发现端口；全端口扫描通过手动触发。有 `nmap` 时优先交给 `nmap` 执行局域网端口扫描。
- 服务识别：使用 HTTP 指纹，根据状态码、页面标题、响应头、重定向、少量常见路径和页面特征识别服务类型。
- 数据保存：使用本地 SQLite 保存主机、服务、扫描任务和历史状态。
- 手动整理：Web UI 支持给服务设置名称、分组和自定义图标；分组支持命名，适合把同一个本地项目的前端、后端等多个 Web 服务放在一起。
- 服务跳转：每个服务在 Web UI 中提供一键打开入口。
- Agent 服务管理：提供 `lsm-mcp`，让 Codex、Claude 等 agent 通过 MCP 注册、启动、停止、重启本地开发服务。端口冲突和重复服务信息通过 MCP 返回给 agent，由 agent 自行决定换端口、复用或停止已登记服务，Web UI 不要求用户在 agent 工作过程中介入选择。
- 自动扫描：启动后执行一次轻量扫描，之后按配置间隔定时扫描；默认间隔 10 分钟。
- 安装体验：用户通过 npm 安装；安装脚本检测必要环境依赖并处理可自动安装项，可选依赖在可交互终端提示用户决定。
- 语言：界面、文档、错误信息默认中文。

## 项目结构

建议创建以下结构：

```text
src/
  cli/       # 命令行入口
  core/      # 网卡识别、CIDR、端口探测、HTTP 指纹、扫描调度
  db/        # SQLite schema、读写仓储、迁移
  install/   # npm 安装期环境检测、平台依赖提示和安装辅助
  mcp/       # lsm-mcp 工具定义、agent 服务管理和规则注入
  scanners/  # 内置扫描器与 nmap 扫描器适配层
  server/    # REST API、静态资源服务、扫描任务接口
  web/       # Vite + React 中文面板
tests/
  unit/
  integration/
docs/
```

可先用一个 npm workspace 或单包项目实现，不需要一开始拆成多包。

## 核心能力

### 主机发现

- 读取本机网卡，识别当前默认路由对应的 IPv4 地址和 CIDR。
- 使用 `lsof -nP -iTCP -sTCP:LISTEN` 获取本机全部监听端口、进程名、PID 和绑定地址。
- 使用 TCP 连接探测局域网目标主机的端口开放情况。
- 使用 `arp -a` 补充局域网主机和 MAC 地址。
- 使用 `dns-sd` 作为 mDNS 辅助来源，必须设置超时或子进程生命周期管理，避免扫描任务被持续监听阻塞。

### 扫描模式

- `quick`：轻量扫描。本机全部监听端口；局域网扫描常见 Web 端口、历史已发现端口和辅助发现端口。
- `full`：手动全端口扫描。对指定 CIDR 扫描 `1-65535`，必须有进度、并发限制、超时和取消能力。
- `refresh`：复查已发现服务，更新在线状态、标题、服务类型和最近发现时间。

默认定时任务只运行 `quick` 或 `refresh`，不要高频运行 `full`。

### nmap 适配

扫描层需要定义统一接口，至少包含：

- `discoverHosts(targetCidrs)`：发现在线主机。
- `scanPorts(targets, ports, mode)`：扫描开放端口。
- `detectServices(openPorts)`：识别协议、服务名和版本信息。

实现两个适配器：

- `NmapScanner`：当 `nmap` 可用时优先使用，解析 XML 输出，不解析人类可读文本。
- `BuiltinScanner`：未安装 `nmap`、`nmap` 执行失败或用户禁用时使用 Node TCP/HTTP 探测。

`nmap` 建议命令形态：

```bash
nmap -oX - -Pn -T3 --version-light -p <ports> <targets>
```

主机发现可按场景使用：

```bash
nmap -sn -oX - <cidr>
```

实现要求：

- 不依赖 root 权限，不默认使用需要特权的扫描方式。
- `nmap` 超时、退出码异常或 XML 解析失败时记录原因，并回退内置扫描器。
- 面板和 CLI 中显示当前使用的扫描后端：`nmap` 或 `builtin`。
- 本机进程名、PID、绑定地址仍使用 `lsof`，因为 `nmap` 不能提供本机进程信息。

### 服务识别

对每个开放端口按以下顺序探测：

1. 尝试 HTTP。
2. HTTP 失败或出现 TLS 特征时尝试 HTTPS。
3. 读取状态码、标题、响应头、重定向地址和正文前部片段。
4. 对少量常见路径做补充探测，例如 `/`, `/favicon.ico`, `/actuator/health`, `/api/health`, `/metrics`, `/login`。
5. 根据规则计算服务类型、置信度和证据。

图标识别作为服务探测的一部分：

- 优先读取 HTML 中的 `link rel="icon"`、`apple-touch-icon` 等图标声明。
- 未发现声明时尝试请求同源 `/favicon.ico`。
- 自动图标只从服务自身同源地址获取，不跨站抓取第三方资源。
- 图标文件保存到本地数据目录，数据库只记录引用路径、来源和哈希。
- 自定义图标优先级高于自动图标，用户清除自定义图标后恢复自动图标。

首版内置识别规则：

- Vite / Vue / React 本地开发服务。
- Next.js。
- Spring Boot / Actuator。
- Grafana。
- Jenkins。
- Nginx。
- Apache。
- Docker Registry。
- Prometheus。
- Uptime Kuma。
- OpenWebUI。
- 常见 NAS、路由器和管理后台登录页。

无法识别时显示为“未知 Web 服务”，但仍保留 URL、标题、响应头和状态码。

### Agent 服务管理与 MCP

提供独立的 MCP 服务 `lsm-mcp`，安装后可被 Codex、Claude 等 agent 调用。目标不是替代扫描能力，而是把 agent 启动的开发服务纳入 LSM 管理。

核心流程：

- agent 在启动服务前调用 `register_service_intent`，声明项目目录、服务名、启动命令、期望端口和健康检查 URL。
- LSM 检查端口占用、历史服务、同项目重复服务和可复用进程，并在注册响应中直接返回冲突端口、占用服务、PID、URL、最近 stdout/stderr 摘要和日志路径。
- 如果期望端口已经冲突，agent 可以带新端口重新注册，也可以根据返回的同项目服务信息直接复用已有服务。
- 需要启动时，agent 调用 `start_service`，由 LSM 统一创建进程、记录 PID、端口、日志路径和启动命令。
- `start_service` 启动前仍会重新检查端口占用；若发现冲突，不弹出 UI 确认，而是返回结构化冲突结果和可用日志摘要。
- 停止或重启时，agent 调用 `stop_service` 或 `restart_service`，LSM 按已登记的进程信息操作。
- agent 需要当前状态时，调用 `list_services` 或 `get_service_status`，避免盲目再次启动同一服务。

MCP 工具建议：

- `register_service_intent`：登记服务意图，不启动进程。
- `start_service`：启动服务，参数包含项目目录、命令、环境变量、期望端口、健康检查配置。
- `stop_service`：停止指定服务。
- `restart_service`：重启指定服务。
- `list_services`：列出由 LSM 管理或扫描发现的服务。
- `get_service_status`：返回服务在线状态、PID、端口、URL、日志摘要和最近错误。
- `claim_existing_service`：把已经在运行的进程登记为 LSM 管理对象。
- `release_service`：解除管理关系，不停止进程。

MCP 返回结构需要明确区分 `ok`、`already_running`、`port_conflict`、`started`、`stopped`、`failed` 等状态。端口冲突返回值至少包含：

- `requestedPort`：agent 期望使用的端口。
- `occupiedBy`：占用端口的服务信息，包含服务 ID、名称、URL、PID、项目目录、服务类型和管理来源。
- `sameProject`：是否与本次注册的项目目录匹配。
- `sameService`：是否与本次注册的服务名匹配。
- `stdoutTail`：最近 stdout 摘要，限制行数和字节数。
- `stderrTail`：最近 stderr 摘要，限制行数和字节数。
- `logPath`：本机日志路径，仅返回路径，不在响应里塞入完整日志。
- `nextActions`：机器可读建议，例如 `reuse_existing`、`retry_with_new_port`、`claim_existing`。

约束：

- LSM 只默认停止自己启动或用户明确登记的进程。
- 对扫描发现但未登记的进程，只能展示和提示，除非用户或 agent 通过 `claim_existing_service` 明确纳入管理。
- 相同 `projectPath + serviceName` 已在线时，默认返回现有服务信息，不重复启动。
- 期望端口被占用时，优先识别是否为同一服务；不是同一服务时返回冲突信息、占用服务摘要和 stdout/stderr 摘要，由 agent 决定换端口、复用或请求用户授权。
- Web UI 不提供“复用现有服务”这类端口冲突确认按钮；这类决策发生在 agent 与 MCP 的调用链路中。
- 所有由 MCP 启动的服务必须记录启动命令、工作目录、环境变量键名、PID、日志路径、健康检查和操作者来源。环境变量值不得写入数据库或日志。
- MCP 调用结果使用结构化 JSON，便于 agent 判断下一步，不依赖自然语言解析。

安装期可在用户确认后写入 agent 规则：

- 检测 Codex 配置位置，例如用户级 `~/.codex/AGENTS.md` 和项目级 `AGENTS.md`。
- 检测 Claude 配置位置，例如项目级 `CLAUDE.md`，以及用户确认的 Claude 全局规则文件。
- 自动修改前必须展示目标文件、将写入的规则摘要和备份路径。
- 写入使用带标记的幂等块，例如 `<!-- lsm-mcp:start -->` 到 `<!-- lsm-mcp:end -->`，重复安装只更新该块。
- 如果目标文件不存在，询问用户是否创建；非交互安装只打印建议命令，不修改文件。
- 提供 `lsm agents doctor` 检查 agent 规则是否已配置。

建议写入 AGENTS.md / CLAUDE.md 的规则内容：

```markdown
## 本地服务管理

所有由 agent 启动的本地 Web 服务，必须先通过 `lsm-mcp` 注册，再通过 `lsm-mcp` 启动、停止或重启。

- 启动前调用 `register_service_intent` 或 `list_services` 检查是否已有同项目同服务在运行。
- 启动服务使用 `start_service`，不要直接在后台执行长期运行的 dev server。
- 停止和重启服务使用 `stop_service` / `restart_service`。
- 遇到端口占用时，根据 `register_service_intent` 或 `start_service` 返回的冲突信息、占用服务和 stdout/stderr 摘要，选择换端口重新注册或复用已有服务。
- 只有确认进程由 LSM 管理或用户授权后，才允许停止进程。
```

## 数据模型

### Host

- `address`：IP 地址。
- `hostname`：主机名或 mDNS 名称，可为空。
- `mac`：MAC 地址，可为空。
- `sources`：发现来源，例如 `local-listen`、`tcp-scan`、`arp`、`mdns`。
- `firstSeen`：首次发现时间。
- `lastSeen`：最近发现时间。

### Service

- `id`：稳定服务 ID，建议由 `hostAddress`、`port`、`protocol` 生成。
- `hostAddress`：主机 IP。
- `port`：端口。
- `protocol`：`http` 或 `https`。
- `url`：可访问地址。
- `displayName`：用户可编辑服务名称，可为空；为空时使用识别到的标题、agent 登记服务名或 URL 生成默认名称。
- `statusCode`：HTTP 状态码。
- `title`：页面标题。
- `serverHeader`：`Server` 响应头。
- `serviceType`：识别出的服务类型。
- `confidence`：识别置信度，建议 `0-100`。
- `evidence`：识别证据摘要。
- `iconUrl`：当前展示图标地址，优先自定义图标，其次自动图标。
- `iconSource`：`auto`、`custom`、`none`。
- `firstSeen`：首次发现时间。
- `lastSeen`：最近发现时间。
- `lastStatus`：`online`、`offline`、`unknown`。
- `managedBy`：`scan`、`lsm-mcp`、`manual`，表示服务来源或管理方式。
- `projectPath`：关联项目目录，可为空。
- `serviceName`：agent 或用户登记的服务名称，可为空。
- `processId`：由 LSM 管理时记录 PID，可为空。
- `desiredPort`：登记时期望端口，可为空。
- `healthCheckUrl`：健康检查地址，可为空。

### ServiceGroup

- `id`：分组 ID。
- `name`：分组名称，例如“商城本地开发环境”。
- `description`：分组说明，可为空。
- `createdAt`：创建时间。
- `updatedAt`：更新时间。

### ServiceGroupMember

- `groupId`：分组 ID。
- `serviceId`：服务 ID。
- `sortOrder`：组内排序。
- `createdAt`：加入时间。

### IconAsset

- `id`：图标资源 ID。
- `serviceId`：关联服务 ID，可为空。分组或全局图标可不绑定服务。
- `source`：`auto-favicon` 或 `custom-upload`。
- `sourceUrl`：自动发现时的来源 URL，可为空。
- `localPath`：本地数据目录中的文件路径。
- `mimeType`：图标 MIME 类型。
- `hash`：文件哈希，用于去重和缓存刷新。
- `createdAt`：保存时间。

### ScanRun

- `id`：扫描任务 ID。
- `mode`：`quick`、`full`、`refresh`。
- `targets`：目标 CIDR 或主机列表。
- `status`：`pending`、`running`、`completed`、`failed`、`cancelled`。
- `startedAt`：开始时间。
- `finishedAt`：结束时间。
- `progress`：进度信息。
- `counts`：发现主机数、服务数、失败数。

### ManagedService

- `id`：受管服务 ID。
- `serviceId`：关联发现服务 ID，可为空。服务启动前可先存在管理记录。
- `projectPath`：项目目录。
- `serviceName`：服务名称，例如 `frontend`、`api`、`admin-web`。
- `command`：启动命令。
- `cwd`：启动工作目录。
- `envKeys`：环境变量键名列表，不保存值。
- `desiredPort`：期望端口。
- `actualPort`：实际监听端口，可为空。
- `pid`：进程 ID，可为空。
- `status`：`registered`、`starting`、`running`、`stopped`、`failed`、`orphaned`。
- `url`：服务 URL，可为空。
- `healthCheckUrl`：健康检查地址，可为空。
- `logPath`：本地日志路径。
- `stdoutTail`：最近 stdout 摘要，不保存完整日志到数据库。
- `stderrTail`：最近 stderr 摘要，不保存完整日志到数据库。
- `startedBy`：来源，例如 `codex`、`claude`、`user`。
- `startedAt`：启动时间。
- `stoppedAt`：停止时间，可为空。
- `lastHeartbeatAt`：最近一次状态确认时间。

### AgentIntegration

- `id`：集成 ID。
- `agentName`：`codex`、`claude` 或其它名称。
- `configPath`：写入规则的文件路径。
- `status`：`detected`、`configured`、`skipped`、`failed`。
- `managedBlockHash`：LSM 管理块哈希，用于判断是否需要更新。
- `lastCheckedAt`：最近检查时间。

## CLI 接口

建议提供以下命令：

```bash
lsm serve
lsm scan --mode quick
lsm scan --mode full --target 192.168.31.0/24
lsm hosts
lsm services
lsm export --format json
lsm export --format csv
lsm doctor
lsm mcp
lsm agents detect
lsm agents install-rules
lsm agents doctor
lsm service start --name frontend --cwd . -- npm run dev
lsm service stop <service-id>
lsm service restart <service-id>
```

`serve` 启动后台扫描服务和 Web 面板。`scan` 可在不启动面板时直接运行扫描并输出摘要。

`doctor` 用于检查 Node 版本、npm 安装状态、数据目录写入权限、`nmap` 可用性和平台依赖状态。

`mcp` 启动 `lsm-mcp`。`agents detect` 检测 Codex、Claude 规则文件位置；`agents install-rules` 在用户确认后写入 LSM 管理块；`agents doctor` 检查规则是否存在、是否过期。

扫描命令支持显式指定后端：

```bash
lsm scan --mode quick --scanner auto
lsm scan --mode quick --scanner nmap
lsm scan --mode quick --scanner builtin
```

## REST API

首版提供以下接口：

- `GET /api/hosts`：按主机返回服务列表。
- `GET /api/services`：平铺返回服务列表。
- `PATCH /api/services/:id`：更新服务名称、自定义图标和用户偏好。
- `POST /api/services/:id/open`：返回可打开 URL，并记录最近打开时间。Web UI 也可以直接使用服务 URL 打开新标签页。
- `GET /api/managed-services`：返回 LSM 管理的服务和状态。
- `POST /api/managed-services`：登记服务意图。
- `POST /api/managed-services/:id/start`：启动服务。
- `POST /api/managed-services/:id/stop`：停止服务。
- `POST /api/managed-services/:id/restart`：重启服务。
- `POST /api/managed-services/:id/claim`：把已运行进程纳入 LSM 管理。
- `POST /api/managed-services/:id/release`：解除管理关系，不停止进程。
- `GET /api/agents`：返回检测到的 agent 配置位置和规则状态。
- `POST /api/agents/install-rules`：在用户确认后写入 Codex/Claude 规则。
- `GET /api/groups`：返回用户创建的服务分组和组内服务。
- `POST /api/groups`：创建服务分组。
- `PATCH /api/groups/:id`：修改分组名称和说明。
- `DELETE /api/groups/:id`：删除分组，只删除分组关系，不删除服务发现记录。
- `POST /api/groups/:id/services`：把服务加入分组。
- `DELETE /api/groups/:id/services/:serviceId`：把服务移出分组。
- `POST /api/scans`：创建扫描任务，参数包含 `mode`、`targetCidrs`、`ports`。
- `GET /api/scans/:id`：查看扫描任务状态、进度和统计。
- `POST /api/scans/:id/cancel`：取消扫描任务。
- `GET /api/config`：读取配置。
- `PATCH /api/config`：修改子网、端口、扫描间隔、并发和超时。

## Web 面板

首屏直接展示工具主体，不做营销页。推荐布局：

- 顶部工具栏：当前子网、最近扫描时间、手动扫描按钮、全端口扫描按钮、配置入口。
- 左侧导航：主机、分组、Agent 服务、扫描任务等一级页面。主机页按 IP 展示；分组页按用户设置的组名展示服务集合；Agent 服务页单独展示由 `lsm-mcp` 管理的服务运行状态。
- 右侧服务表格：图标、服务名称、URL、端口、协议、标题、服务类型、置信度、状态、最近在线时间和打开按钮。
- 详情抽屉：响应头、识别证据、历史变化、进程信息、服务名称编辑、分组设置、图标设置。
- 扫描任务面板：当前任务进度、队列、取消按钮、失败原因。
- Agent 服务页：显示通过 MCP 登记的服务、项目目录、启动命令摘要、PID、端口、日志路径、健康状态、最近 stdout/stderr、MCP 调用记录和最近错误。

服务整理交互：

- 分组页只展示当前选中分组内的服务，例如“商城本地开发环境”只有前端和 API 两个服务时，列表只能显示这两个服务。
- 分组页不展示完整 Agent 服务列表；如果某个服务由 MCP 管理，只在服务行或详情中显示“由 MCP 管理”状态标记和基础进程信息。
- 服务行提供一键打开按钮，用浏览器新标签页打开当前 `url`。
- 服务详情中可编辑服务名称。
- 服务可加入一个或多个分组，也可从分组移除。
- 分组可创建、重命名、编辑说明和删除。
- 自动图标来自服务 favicon；用户可上传或选择自定义图标。
- 图标加载失败时显示服务类型或端口生成的默认图标。
- Agent 服务页中的受管服务提供启动、停止、重启按钮；未登记的扫描服务可以手动纳入管理。
- 端口冲突不作为 Web UI 人工确认流程展示；相关信息通过 MCP 响应返回给 agent。Web UI 可以在受管服务详情里展示最近 stdout/stderr、日志路径和运行状态，方便用户事后查看。

全端口扫描按钮需要明确显示这是耗时任务，并展示进度；但不要在文案里夸大风险或制造恐吓。

设置页需要显示扫描后端状态：

- 当前后端：自动、nmap、内置扫描器。
- `nmap` 是否可用、版本号、检测时间。
- 可选依赖安装提示和重新检测按钮。

## npm 发布与安装

最终交付为 npm 包，建议包名先使用 `local-service-monitor` 或发布前确定的 scoped 包名。安装后暴露 `lsm` 命令。

`package.json` 需要提供：

- `bin.lsm`：指向 CLI 入口。
- `bin.lsm-mcp`：指向 MCP 服务入口，便于 agent 配置调用。
- `postinstall`：运行安装期环境检测脚本。
- `engines.node`：声明最低 Node 版本，建议 `>=22`。
- `files`：只发布 `dist`、迁移文件、Web 构建产物和必要文档。

安装脚本策略：

- 必须依赖尽量放在 npm 依赖中，由 npm 自身安装。
- 必要环境检测包括 Node 版本、平台、数据目录权限和可执行文件 PATH。
- 如果出现未来确实必须的系统依赖，安装脚本可按平台调用 Homebrew、apt、dnf、pacman、winget 或 choco；无法自动安装时给出明确错误并退出。
- `nmap` 是可选增强依赖。安装脚本检测不到 `nmap` 时，在可交互 TTY 中提示用户是否安装；非交互环境只打印提示，不阻断 npm 安装。
- 用户拒绝安装 `nmap` 时，应用继续使用内置扫描器。
- 安装脚本不得收集或上传本机网络信息。
- 安装脚本可检测 Codex/Claude 规则文件位置，但修改 AGENTS.md 或 CLAUDE.md 必须得到用户确认；非交互安装不得修改这些文件。
- 自动写入规则前必须创建备份，并且只维护 LSM 标记块内的内容。

平台安装建议：

- macOS：优先使用 Homebrew 安装 `nmap`。
- Linux：按发行版选择 `apt install nmap`、`dnf install nmap` 或 `pacman -S nmap`。
- Windows：优先检测 `winget`，其次检测 Chocolatey。

应用启动时也要执行一次轻量检测，不能只依赖 npm 安装期结果。

MCP 配置建议：

- Codex：通过用户确认后的配置或规则说明，让 agent 调用 `lsm-mcp`。
- Claude：通过用户确认后的 MCP 配置和 `CLAUDE.md` 规则说明，让 agent 调用 `lsm-mcp`。
- 若无法自动定位配置文件，`lsm agents doctor` 给出当前平台的候选路径和手动配置片段。

## 配置默认值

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

## 验收标准

- `npm test` 通过。
- `npm run build` 通过。
- 能启动 `lsm serve` 并打开中文 Web 面板。
- 能扫描 `127.0.0.1` 上的本地 Web 服务，显示标题、协议、端口和服务类型。
- 能对当前子网执行轻量扫描，结果按主机分组。
- 能手动启动全端口扫描，并在面板或 CLI 中看到进度、完成状态和结果。
- 能为服务设置名称和自定义图标，刷新页面后仍保留。
- 能创建分组、设置组名，并把多个服务加入同一分组。
- 能在服务列表中一键打开服务 URL。
- 能自动获取 favicon 并作为服务图标展示，无法获取时显示默认图标。
- 已安装 `nmap` 时，扫描后端默认显示为 `nmap`，并能解析 `nmap` XML 输出。
- 未安装或禁用 `nmap` 时，扫描可自动回退内置扫描器。
- `lsm doctor` 能显示环境检测结果和可选依赖状态。
- `lsm-mcp` 能被本地 MCP 客户端启动，并返回工具列表。
- agent 通过 `start_service` 启动服务后，Web 面板能显示 PID、端口、URL、项目目录和健康状态。
- 同一 `projectPath + serviceName` 已运行时，再次启动不会创建重复服务，而是返回现有服务。
- 端口被其它进程占用时，LSM 向 agent 返回冲突详情、占用服务信息、stdout/stderr 摘要和日志路径，不直接停止未知进程，也不要求 Web UI 弹出确认。
- `stop_service` 只能默认停止 LSM 启动或已登记的服务。
- `lsm agents install-rules` 能在用户确认后向 AGENTS.md / CLAUDE.md 写入幂等规则块，并创建备份。
- npm 包本地打包后可通过 `npm install -g <tgz>` 安装并运行 `lsm`。
- SQLite 中能保留历史记录，服务下线后能显示最近在线时间。

## 测试计划

- 单元测试：
  - CIDR 解析和网卡选择。
  - 端口范围解析和并发限制。
  - HTTP 标题提取、响应头读取、HTTPS 探测。
  - favicon 地址解析、图标缓存、图标优先级。
  - 指纹规则匹配和置信度计算。
  - `nmap` XML 输出解析和错误回退。
  - 安装期环境检测逻辑。
  - 服务名称、分组关系和自定义图标持久化。
  - MCP 工具参数校验、结构化响应和错误码。
  - 端口冲突识别、重复服务识别、stdout/stderr 摘要返回和受管进程状态转换。
  - AGENTS.md / CLAUDE.md 标记块写入、更新、备份和非交互跳过逻辑。
  - SQLite 插入、更新和状态变化。
- 集成测试：
  - 启动多个本地 mock HTTP/HTTPS 服务，验证扫描结果。
  - 使用 `127.0.0.1/32` 和指定端口测试 CLI，不扫描真实局域网。
  - 验证 `quick`、`full`、`refresh` 三种模式的任务状态。
  - 在有 `nmap` 的环境中验证 `NmapScanner`；在 PATH 中隐藏 `nmap` 后验证内置扫描器。
  - 通过 REST API 创建分组、修改服务名称、设置自定义图标，并验证刷新后数据仍在。
  - 通过 `lsm-mcp` 启动一个 mock dev server，验证状态展示、重复启动处理、停止和重启。
  - 模拟端口占用，验证 `register_service_intent` 和 `start_service` 返回冲突详情、占用服务信息和 stdout/stderr 摘要，且不停止未知进程。
- 手动测试：
  - 启动面板后确认主机列表、服务表格和详情抽屉显示正常。
  - 对本机当前监听端口跑一次扫描，确认能识别常见 Node、Vite、Java/Spring 服务。
  - 把同一项目的前端和后端服务加入一个分组，修改组名后确认展示正确。
  - 点击服务打开按钮，确认进入对应服务页面。
  - 配置 Codex 或 Claude 调用 `lsm-mcp`，让 agent 启动一个本地开发服务，确认 LSM 面板同步状态。
  - 执行 `lsm agents install-rules`，确认写入前有提示、写入后有备份、重复执行不会重复追加规则。
  - 使用 `npm pack` 生成 tgz，再用 `npm install -g` 验证安装体验和 `lsm doctor`。

## 实施顺序

1. 初始化 Node + TypeScript 项目、测试框架、构建脚本、npm bin 入口和 `.gitignore`。
2. 实现安装期检测脚本和 `lsm doctor`。
3. 实现 MCP 工具定义、受管服务模型和 `lsm-mcp` stdio 入口。
4. 实现配置读取、网卡识别、CIDR 与端口范围工具。
5. 实现扫描器统一接口、内置扫描器和 `nmap` 扫描器。
6. 实现 HTTP/HTTPS 指纹识别。
7. 实现 favicon 自动获取、图标缓存和自定义图标存储。
8. 实现 SQLite schema、迁移和读写仓储，包含服务名称、分组、图标资源和受管服务。
9. 实现扫描任务调度、进度、取消和历史更新。
10. 实现 CLI，包括 `lsm agents` 与 `lsm service` 命令。
11. 实现 REST API。
12. 实现中文 Web 面板，包含主机页、分组页、服务详情、图标设置和 Agent 服务页。
13. 实现 Codex/Claude 规则检测、提示、备份和标记块写入。
14. 补齐测试、构建验证、本机扫描验收、MCP 验收和 npm 打包安装验收。

## 注意事项

- 全端口扫描不作为高频自动任务，避免长时间占用网络和 CPU。
- 不保存响应正文全文，只保存标题、头信息和短证据摘要。
- 不保存密钥、cookie、完整日志或其它敏感内容。
- 不主动尝试登录，不提交表单，不爬取业务数据。
- 对 HTTPS 自签证书允许探测，但不要把证书错误当成服务不可用。
- 对超时和拒绝连接要记录为扫描结果，不应让单个主机影响整个任务。
- 用户设置的服务名称、分组和自定义图标属于用户数据，扫描刷新不得覆盖。
- 自动 favicon 更新只影响自动图标，不得覆盖用户自定义图标。
- LSM 不得默认结束未知进程；停止、重启只作用于 LSM 启动或用户明确登记的服务。
- 自动修改 AGENTS.md / CLAUDE.md 必须可预览、可备份、可重复执行且不破坏用户原有内容。
- 规则写入只能使用标记块，不能重写整份文件。
- MCP 记录环境变量时只保存键名，不保存值。
- npm 安装脚本必须支持非交互环境，不能因为可选依赖缺失导致安装失败。
- 可选依赖安装前必须提示用户；用户拒绝后不得重复打扰，可在配置中保留选择。

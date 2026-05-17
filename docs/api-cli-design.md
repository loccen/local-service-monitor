# CLI 与 REST API 设计

## CLI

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

命令说明：

- `serve`：启动后台扫描服务和 Web 面板。
- `scan`：可在不启动面板时直接运行扫描并输出摘要。
- `doctor`：检查 Node 版本、npm 安装状态、数据目录写入权限、`nmap` 可用性和平台依赖状态。
- `mcp`：启动 `lsm-mcp`。
- `agents detect`：检测 Codex、Claude 规则文件位置。
- `agents install-rules`：在用户确认后写入 LSM 管理块。
- `agents doctor`：检查规则是否存在、是否过期。

扫描命令支持显式指定后端：

```bash
lsm scan --mode quick --scanner auto
lsm scan --mode quick --scanner nmap
lsm scan --mode quick --scanner builtin
```

## REST API

首版提供以下接口：

- `GET /api/hosts`：按主机返回服务列表。
- `GET /api/hosts/:address`：返回主机详情、开放端口、服务列表和本机进程摘要。
- `GET /api/services`：平铺返回服务列表。
- `PATCH /api/services/:id`：更新服务名称、自定义图标和用户偏好。
- `POST /api/services/:id/open`：返回可打开 URL，并记录最近打开时间。Web UI 也可以直接使用服务 URL 打开新标签页。
- `GET /api/groups`：返回用户创建的服务分组和组内服务。
- `POST /api/groups`：创建服务分组。
- `PATCH /api/groups/:id`：修改分组名称和说明。
- `DELETE /api/groups/:id`：删除分组，只删除分组关系，不删除服务发现记录。
- `POST /api/groups/:id/services`：把服务加入分组。
- `DELETE /api/groups/:id/services/:serviceId`：把服务移出分组。
- `GET /api/managed-services`：返回 LSM 管理的服务和状态。
- `GET /api/managed-services/:id`：返回受管服务详情、健康检查、日志摘要和最近 MCP 调用。
- `GET /api/managed-services/:id/logs`：返回 stdout/stderr 摘要，支持限制行数和字节数。
- `POST /api/managed-services`：登记服务意图。
- `POST /api/managed-services/:id/start`：启动服务。
- `POST /api/managed-services/:id/stop`：停止服务。
- `POST /api/managed-services/:id/restart`：重启服务。
- `POST /api/managed-services/:id/claim`：把已运行进程纳入 LSM 管理。
- `POST /api/managed-services/:id/release`：解除管理关系，不停止进程。
- `GET /api/mcp-calls`：返回最近 MCP 调用记录，支持按服务、agent、状态过滤。
- `GET /api/agents`：返回检测到的 agent 配置位置和规则状态。
- `POST /api/agents/install-rules`：在用户确认后写入 Codex/Claude 规则。
- `POST /api/scans`：创建扫描任务，参数包含 `mode`、`targetCidrs`、`ports`。
- `GET /api/scans`：返回当前任务、排队任务和最近任务记录，支持 `limit`。
- `GET /api/scans/:id`：查看扫描任务状态、进度和统计。
- `POST /api/scans/:id/cancel`：取消扫描任务。
- `GET /api/config`：读取配置。
- `PATCH /api/config`：修改子网、端口、扫描间隔、并发和超时。
- `GET /api/runtime/status`：返回顶部工具栏需要的当前子网、扫描后端、最近扫描时间、环境检测状态和当前扫描任务摘要。

## 接口实现要求

- CLI、REST API 和 MCP 复用同一套核心服务，不重复实现扫描、进程管理或数据写入逻辑。
- API 返回结构保持稳定，便于 Web UI 和后续自动化调用。
- 对长时间扫描任务使用任务 ID 和状态查询，不阻塞 HTTP 请求。
- 对停止、重启等进程操作返回明确状态和错误原因。
- 对未知进程不默认执行停止操作。
- 日志和 MCP 调用记录接口只返回裁剪摘要，不返回完整日志、环境变量值或敏感信息。

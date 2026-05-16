# Agent 服务管理与 MCP 设计

## 目标

提供独立的 MCP 服务 `lsm-mcp`，让 Codex、Claude 等 agent 注册、启动、停止、重启本地开发服务。它不替代扫描能力，而是把 agent 启动的开发服务纳入 LSM 管理。

## 核心流程

- agent 在启动服务前调用 `register_service_intent`，声明项目目录、服务名、启动命令、期望端口和健康检查 URL。
- LSM 检查端口占用、历史服务、同项目重复服务和可复用进程，并在注册响应中直接返回冲突端口、占用服务、PID、URL、最近 stdout/stderr 摘要和日志路径。
- 如果期望端口已经冲突，agent 可以带新端口重新注册，也可以根据返回的同项目服务信息直接复用已有服务。
- 需要启动时，agent 调用 `start_service`，由 LSM 统一创建进程、记录 PID、端口、日志路径和启动命令。
- `start_service` 启动前仍会重新检查端口占用；若发现冲突，不弹出 UI 确认，而是返回结构化冲突结果和可用日志摘要。
- 停止或重启时，agent 调用 `stop_service` 或 `restart_service`，LSM 按已登记的进程信息操作。
- agent 需要当前状态时，调用 `list_services` 或 `get_service_status`，避免盲目再次启动同一服务。

## MCP 工具

- `register_service_intent`：登记服务意图，不启动进程。
- `start_service`：启动服务，参数包含项目目录、命令、环境变量、期望端口、健康检查配置。
- `stop_service`：停止指定服务。
- `restart_service`：重启指定服务。
- `list_services`：列出由 LSM 管理或扫描发现的服务。
- `get_service_status`：返回服务在线状态、PID、端口、URL、日志摘要和最近错误。
- `claim_existing_service`：把已经在运行的进程登记为 LSM 管理对象。
- `release_service`：解除管理关系，不停止进程。

MCP 调用结果使用结构化 JSON，便于 agent 判断下一步，不依赖自然语言解析。

## 端口冲突返回

MCP 返回结构需要明确区分 `ok`、`already_running`、`port_conflict`、`started`、`stopped`、`failed` 等状态。

端口冲突返回值至少包含：

- `requestedPort`：agent 期望使用的端口。
- `occupiedBy`：占用端口的服务信息，包含服务 ID、名称、URL、PID、项目目录、服务类型和管理来源。
- `sameProject`：是否与本次注册的项目目录匹配。
- `sameService`：是否与本次注册的服务名匹配。
- `stdoutTail`：最近 stdout 摘要，限制行数和字节数。
- `stderrTail`：最近 stderr 摘要，限制行数和字节数。
- `logPath`：本机日志路径，仅返回路径，不在响应里塞入完整日志。
- `nextActions`：机器可读建议，例如 `reuse_existing`、`retry_with_new_port`、`claim_existing`。

Web UI 不提供“复用现有服务”这类端口冲突确认按钮；这类决策发生在 agent 与 MCP 的调用链路中。

## 进程管理约束

- LSM 只默认停止自己启动或用户明确登记的进程。
- 对扫描发现但未登记的进程，只能展示和提示，除非用户或 agent 通过 `claim_existing_service` 明确纳入管理。
- 相同 `projectPath + serviceName` 已在线时，默认返回现有服务信息，不重复启动。
- 期望端口被占用时，优先识别是否为同一服务；不是同一服务时返回冲突信息、占用服务摘要和 stdout/stderr 摘要，由 agent 决定换端口、复用或请求用户授权。
- 所有由 MCP 启动的服务必须记录启动命令、工作目录、环境变量键名、PID、日志路径、健康检查和操作者来源。
- 环境变量值不得写入数据库或日志。

## Agent 规则写入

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

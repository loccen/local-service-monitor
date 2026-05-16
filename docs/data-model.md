# 数据模型设计

## 存储选择

首版使用本地 SQLite 保存主机、服务、扫描任务、分组、图标资源、受管服务和 agent 集成状态。

数据目录默认使用项目内 `.data/`，并加入 `.gitignore`。npm 全局安装后的真实数据目录可按平台配置，但字段设计保持一致。

## Host

- `address`：IP 地址。
- `hostname`：主机名或 mDNS 名称，可为空。
- `mac`：MAC 地址，可为空。
- `sources`：发现来源，例如 `local-listen`、`tcp-scan`、`arp`、`mdns`。
- `firstSeen`：首次发现时间。
- `lastSeen`：最近发现时间。

## Service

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

## ServiceGroup

- `id`：分组 ID。
- `name`：分组名称，例如“商城本地开发环境”。
- `description`：分组说明，可为空。
- `createdAt`：创建时间。
- `updatedAt`：更新时间。

## ServiceGroupMember

- `groupId`：分组 ID。
- `serviceId`：服务 ID。
- `sortOrder`：组内排序。
- `createdAt`：加入时间。

## IconAsset

- `id`：图标资源 ID。
- `serviceId`：关联服务 ID，可为空。分组或全局图标可不绑定服务。
- `source`：`auto-favicon` 或 `custom-upload`。
- `sourceUrl`：自动发现时的来源 URL，可为空。
- `localPath`：本地数据目录中的文件路径。
- `mimeType`：图标 MIME 类型。
- `hash`：文件哈希，用于去重和缓存刷新。
- `createdAt`：保存时间。

## ScanRun

- `id`：扫描任务 ID。
- `mode`：`quick`、`full`、`refresh`。
- `targets`：目标 CIDR 或主机列表。
- `status`：`pending`、`running`、`completed`、`failed`、`cancelled`。
- `startedAt`：开始时间。
- `finishedAt`：结束时间。
- `progress`：进度信息。
- `counts`：发现主机数、服务数、失败数。

## ManagedService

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

## AgentIntegration

- `id`：集成 ID。
- `agentName`：`codex`、`claude` 或其它名称。
- `configPath`：写入规则的文件路径。
- `status`：`detected`、`configured`、`skipped`、`failed`。
- `managedBlockHash`：LSM 管理块哈希，用于判断是否需要更新。
- `lastCheckedAt`：最近检查时间。

## 数据保护要求

- 用户设置的服务名称、分组和自定义图标属于用户数据，扫描刷新不得覆盖。
- 自动 favicon 更新只影响自动图标，不得覆盖用户自定义图标。
- 不保存密钥、cookie、完整日志或环境变量值。
- 日志表或摘要字段只保存有限行数和有限字节数。
